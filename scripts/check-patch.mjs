#!/usr/bin/env node
/**
 * check-patch.mjs — static gate over `cordis.patch.yml` and the persona it carries.
 *
 * Runs without a dsh installation: everything here is a property of files in this
 * repository plus the sibling `dsh-zcode` it derives from. The properties asserted are
 * the ones that fail silently — a gate that stops being applied, a row that is gated
 * twice, an identity that did not get restamped, a persona section that quietly lost
 * the policy paragraph it shares a heading with.
 *
 * The live check is `verify-mount.mjs`, which needs a resolvable dsh install.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import {
  DELEGATION_FILE,
  DISABLED_ROWS,
  DROPPED_TOP_ROWS,
  PRESET,
  REMOVED_TOOL_NAMES,
  TEAM_TOOL_NAMES,
  composePersona,
  render,
} from './make-preset.mjs'
import {
  PRESET as ZCODE_PRESET,
  standardPlugins,
  standardSource,
} from '../../dsh-zcode/scripts/make-preset.mjs'
import { delegationRows as layerDelegationRows, topRows as layerTopRows } from '../../dsh-zcode/scripts/layers.mjs'

const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8')

let passed = 0
const failures = []
/** Record one assertion, keeping every failure rather than stopping at the first. */
function check(label, condition) {
  if (condition) {
    passed += 1
    process.stdout.write(`PASS ${label}\n`)
  } else {
    failures.push(label)
    process.stdout.write(`FAIL ${label}\n`)
  }
}

/** The args this bundle's generator receives, recomputed so the check sees the same input. */
function renderArgs() {
  const { repo, file } = standardSource()
  const sourceText = readFileSync(file, 'utf8')
  return {
    plugins: standardPlugins(sourceText),
    persona: composePersona(),
    delegationRows: layerDelegationRows(),
    topRows: layerTopRows(),
    sourceText,
    sourceFile: file,
    repo,
  }
}

// --- identity ---------------------------------------------------------------

check('the preset carries this bundle\'s id',
  patch.includes(`        id: ${PRESET.id}\n`))
check('the preset carries this bundle\'s name',
  patch.includes(`        name: '${PRESET.name}'\n`))
check('the preset carries this bundle\'s description',
  patch.includes(`        description: '${PRESET.description}'\n`))
// The nine Team tools belong to this preset. Without this row the preset is a Team
// preset with a Team persona and no way to build a roster.
check('the Team tool row is mounted by this preset',
  patch.split('\n').filter(line => line === '          - id: agent-team-tools').length === 1
  && patch.includes("            name: 'dsh-agent-team-tools'\n"))
check('the preset row uses this bundle\'s row id',
  patch.includes(`    - id: ${PRESET.rowId}\n`))
// The single most expensive failure mode: two presets sharing one `id` makes one of
// them unselectable, and the menu shows only one row with no error.
check('no identity of the bundle this derives from survives',
  !patch.includes(`        id: ${ZCODE_PRESET.id}\n`)
  && !patch.includes(`        name: '${ZCODE_PRESET.name}'\n`)
  && !patch.includes(`    - id: ${ZCODE_PRESET.rowId}\n`))

// --- gates ------------------------------------------------------------------

for (const id of DISABLED_ROWS) {
  // Both lines must still be present: `disabled: true` follows the row's `name:`.
  const pattern = new RegExp(`^ {14}- id: ${id}\\n {16}name: [^\\n]*\\n {16}disabled: true\\n`, 'm')
  check(`row \`${id}\` is gated in place`, pattern.test(patch))
}
// Counted against a literal, not against `DISABLED_ROWS.length`: that expression
// shrinks with the list, so deleting an entry would quietly reduce the number of
// checks that run and still pass. Five is the count this bundle's design calls for —
// three shipped delegation tools plus this repo's two named subagents. The separate
// `tool-subagent-list-agents` row this list used to name does not exist as of dsh
// 0.2.2-rc.1; `tool-subagent-control` registers all three Team-shared names itself.
check('DISABLED_ROWS still names the five rows this design requires', DISABLED_ROWS.length === 5)
check('the patch carries exactly five new delegation gates',
  (patch.match(/^ {16}disabled: true$/gm) ?? []).length === 5)

for (const id of DROPPED_TOP_ROWS) {
  check(`row \`${id}\` is removed, not merely disabled`,
    !patch.includes(`- id: ${id}\n`))
}

// The provider rows register the `spawn` / `fork` drivers that `tool-agent-team` is
// configured with, so they must NOT be gated — `spawn_teammate` would then fail at
// call time rather than at load. They never appear in a preset patch: both live in the
// base bundle's child list, not in standard's, so their absence here is expected. The
// property to assert is that this bundle's gate list does not name them.
check('the spawn/fork provider rows are not gated by this bundle',
  !DISABLED_ROWS.some(id => id.includes('spawn-in-process') || id.includes('fork-in-process')))

// --- the bundle's own row ---------------------------------------------------

// Team prompt text comes from `dsh-agent-team-tools`, which serves the presets it
// lists. This preset used to mount its own brief section; a second copy beside the
// tools that enforce it is how the rule drifts.
check('no Team prompt row is mounted by this preset',
  !patch.includes('zcode-team-brief') && !patch.includes("name: 'dsh-zcode-team/brief'"))

// --- persona ----------------------------------------------------------------

// Asserted against the composed persona, not the patch: the patch carries the persona
// as an indented block scalar, so a raw substring test would fail on indentation
// rather than on content.
const persona = composePersona()
const body = readFileSync(DELEGATION_FILE, 'utf8').replace(/\s+$/, '')
check('the persona carries the replacement delegation body', persona.includes(body))
// The replacement body must keep its own last rule: when no team runtime is mounted, the
// agent does the work itself. Dropping it leaves a preset that tells the model to delegate
// and gives it no move when it cannot — and the check above cannot see that, because it
// compares the persona against the same file it reads.
check('the replacement body tells the model to do the work itself when no team is mounted',
  /没有挂载团队运行时/.test(body)
    && /自己做这件事/.test(body)
    && /根本没有委派机制/.test(body))
check('the persona no longer describes the named subagent pair',
  !persona.includes('Two named subagents are available'))

// The shipped `# Delegation` section ends with a global approval rule that upstream
// happens to place under that heading. Replacing the whole body would delete it, and
// no other section restates it — `# Git` covers only commit/push authorization.
const approval = '对于难以撤回'
check('the approval paragraph survives the delegation replacement', persona.includes(approval))
check('the approval paragraph stays inside the Delegation section',
  persona.indexOf(approval) > persona.indexOf('# 委派')
  && persona.indexOf(approval) < persona.indexOf('\n# Git'))
// Also against the shipped file, because `persona` above is recomputed by the same
// generator that the idempotence check calls. A generator that dropped the paragraph
// would keep both sides agreeing, so the artifact needs its own look.
check('the generated patch still contains the approval paragraph', patch.includes(approval))

// --- tool names -------------------------------------------------------------

// Every removed name must still appear somewhere in the source composition, so a
// stale entry (a tool upstream renamed) fails here instead of silently shrinking.
for (const name of REMOVED_TOOL_NAMES) {
  check(`removed tool \`${name}\` still exists in the source composition to be removed from`,
    patch.includes(name))
}
for (const name of TEAM_TOOL_NAMES) {
  check(`Team tool \`${name}\` is not swallowed by a gate`,
    !DISABLED_ROWS.some(id => id.includes(name)))
}

// --- generator --------------------------------------------------------------

const rendered = render(renderArgs())
check('regenerating reproduces the file byte for byte', rendered === patch)

process.stdout.write(`\n${passed} passed, ${failures.length} failed\n`)
if (failures.length > 0) {
  for (const label of failures) process.stdout.write(`  failed: ${label}\n`)
  process.exitCode = 1
}
