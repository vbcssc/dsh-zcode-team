#!/usr/bin/env node
/**
 * verify-mount.mjs — does a real dsh boot ACCEPT this bundle, ACTIVATE the preset,
 * and actually offer the Agent Team tools instead of the subagent ones?
 *
 * The brief section moved to `dsh-agent-team-tools`, so this bundle mounts no prompt
 * row of its own; what it contributes is the composition. Checking the composition is
 * necessary and not sufficient: the gate can be right while the composition is wrong.
 * Five failure modes are invisible to it —
 *
 *   1. the six gated rows are still mounted, because `disabled: true` landed at the
 *      wrong indent or on a row id the preset does not have;
 *   2. the gates took the provider rows with them, so `spawn_teammate` resolves but
 *      has no `spawn` driver behind it;
 *   3. `tool-agent-team` never mounted, because the Team bundle was not selected by
 *      the profile this preset is installed into;
 *   4. the persona still describes the four removed tools;
 *   5. `zcode-subagent-return-guidance` is still mounted and steers the model to end
 *      its turn, which contradicts `team:policy`'s wait requirement.
 *
 * The home is BUILT HERE, not borrowed: it starts empty, gets this package and the
 * Team profile laid into its own `node_modules`, and lives under `scripts/.verify-home`.
 * Nothing is read from an installed profile and nothing is written outside this
 * directory, so a run cannot mutate the user's `desktop` profile.
 *
 * Unlike the PTC bundle there is no PTC layer to check: the model sees the full native
 * tool list, so the absent-tool assertions read the live tool registry rather than a
 * collapsed declaration block.
 *
 * ## Host limitation
 *
 * This script needs a dsh installation resolvable on disk (`discoverInstallAnchor`).
 * Where dsh ships inside `app.asar` it throws `cannot locate the dsh installation`;
 * that is an environment limit, not a defect in this bundle. `npm run check` and
 * `npm run unit` need no installation and cover the static properties.
 */

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  assertDetached,
  bootProfile,
  copyTree,
  discoverInstallAnchor,
  loadLauncher,
  presetList,
  readPresetLive,
} from '../../dsh-zcode/scripts/lib/real-channel.mjs'

import { DELEGATION_FILE, DISABLED_ROWS, PRESET, PRESET_PATH, REMOVED_TOOL_NAMES, TEAM_TOOL_NAMES } from './make-preset.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const HOME = join(ROOT, 'scripts', '.verify-home')

/** The Team bundle, which supplies `agentTeams` and the tool row behind it. */
const TEAM_BUNDLE = '@deepseek-ai/dsh-experimental-agent-team-profile'

const passed = []
const failures = []

/**
 * Record one check.
 * @param {string} label what was asserted
 * @param {boolean} ok whether it held
 * @param {string} [detail] evidence shown on failure
 */
function check(label, ok, detail) {
  if (ok) {
    passed.push(label)
    process.stdout.write(`PASS ${label}\n`)
  } else {
    const line = `FAIL ${label}${detail === undefined ? '' : ` — ${detail}`}`
    failures.push(line)
    process.stdout.write(`${line}\n`)
  }
}

/**
 * Lay this package into a profile directory's own `node_modules`.
 *
 * `node_modules` is excluded on purpose: it is a junction to a dependency store, and
 * recursing into it would copy the whole installation.
 * @param dir - the profile directory.
 * @returns the installed package directory.
 */
function installInto(dir) {
  const target = join(dir, 'node_modules', 'dsh-zcode-team')
  rmSync(target, { recursive: true, force: true })
  // `cordis.patch.yml` is part of the installed package: `package.json`'s
  // `dsh.bundle.patch` points at it, so a copy without it is not the package a real
  // install would produce.
  for (const entry of ['package.json', 'src', 'text', 'cordis.patch.yml']) {
    copyTree(join(ROOT, entry), join(target, entry))
  }
  return target
}

async function main() {
  rmSync(HOME, { recursive: true, force: true })
  const dir = join(HOME, 'profiles', 'web')
  mkdirSync(dir, { recursive: true })

  const anchor = discoverInstallAnchor()
  const launcher = await loadLauncher(anchor)

  writeFileSync(join(dir, 'package.json'), `${JSON.stringify({
    name: 'dsh-profile-web',
    private: true,
    dependencies: { 'dsh-zcode-team': `file:${ROOT}` },
    dsh: {
      profile: {
        // `dsh-zcode` is selected too: it supplies the rows this preset derives from,
        // and its generator produced this patch.
        bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-zcode-mode', 'dsh-zcode', 'dsh-zcode-team', TEAM_BUNDLE],
      },
    },
  }, null, 2)}\n`)
  writeFileSync(join(dir, 'cordis.yml'), '[]\n')
  writeFileSync(join(dir, 'cordis.patch.yml'), '[]\n')
  writeFileSync(join(dir, 'pnpm-workspace.yaml'), 'packages:\n  - .\n\nnodeLinker: hoisted\nautoInstallPeers: false\n')

  // The sibling bundle must be laid in as a PACKAGE: this preset names its rows by
  // package specifier (`dsh-zcode-mode/situation`), and ESM resolution ignores
  // `NODE_PATH`, so a link anywhere else does not help — the row stays pending and
  // the only symptom is `never started`.
  //
  // Copied, not symlinked: a Windows symlink needs a privilege this runner does not
  // have (EPERM), while a copy needs none. Only the entries a package needs are
  // copied — `node_modules` is a junction to the shared dependency store, and
  // recursing into it would clone the whole install.
  for (const name of ['dsh-zcode-mode', 'dsh-zcode']) {
    const link = join(dir, 'node_modules', name)
    rmSync(link, { recursive: true, force: true })
    for (const entry of ['package.json', 'src', 'text', 'cordis.patch.yml']) {
      const source = join(resolve(ROOT, '..', 'dsh-zcode'), entry)
      if (existsSync(source)) copyTree(source, join(link, entry))
    }
  }

  // The gates are only in the patch; a row whose `disabled:` landed at the wrong
  // indent parses as a sibling of the row instead of a member of it, and the boot
  // then mounts the tool anyway.
  const patch = readFileSync(PRESET_PATH, 'utf8')
  const ungated = DISABLED_ROWS.filter((id) => {
    const row = patch.match(new RegExp(`^ {14}- id: ${id}\n {16}name: [^\n]*\n( {16}disabled: true\n)`, 'm'))
    return row === null
  })
  check(`all ${DISABLED_ROWS.length} delegation rows carry a disabled gate`, ungated.length === 0,
    `ungated: ${ungated.join(', ')}`)

  const target = installInto(dir)
  check('the bundle is laid into the profile as an installed package',
    existsSync(join(target, 'cordis.patch.yml')), join(target, 'cordis.patch.yml'))
  // The generated patch is replayed as the profile layer, which is the composition
  // the boot reads — the same layer a `dsh plugin` install would apply.
  writeFileSync(join(dir, 'cordis.patch.yml'), readFileSync(PRESET_PATH, 'utf8'))
  // The install above is a COPY; a future change that restored a hard link would
  // otherwise silently write into this checkout.
  assertDetached(join(target, 'cordis.patch.yml'), join(ROOT, 'cordis.patch.yml'))

  const { ctx } = await bootProfile({ launcher, dir, home: HOME, anchor, cwd: ROOT })

  const presets = await presetList(ctx)
  const row = presets.find(entry => entry.id === PRESET.id)
  check(`the preset "${PRESET.id}" is in the live roster`, row !== undefined,
    `roster: ${presets.map(entry => entry.id).join(', ')}`)
  check('the preset activated without diagnostics', row?.broken === undefined, row?.broken)

  const live = await readPresetLive(ctx, PRESET.id)
  // No PTC collapse here: the model sees the native tool list, so the registry is
  // what it is offered and there is no declaration block to parse.
  const missing = TEAM_TOOL_NAMES.filter(name => !live.tools.includes(name))
  check('the composition offers every Team tool', missing.length === 0,
    `missing: ${missing.join(', ')} — offered: ${live.tools.join(', ')}`)
  const leaked = REMOVED_TOOL_NAMES.filter(name => live.tools.includes(name))
  check('none of the gated tools is offered', leaked.length === 0,
    `still offered: ${leaked.join(', ')}`)
  check('the removed guidance row is not mounted',
    !live.assembly.text.includes('The child runs independently of this turn'),
    'zcode-subagent-return-guidance text is still in the prompt')

  const sectionNames = live.assembly.sections.map(section => section.name)
  // The brief section now arrives with `dsh-agent-team-tools`, which this verify
  // profile does not install; what this bundle must not do is bring its own copy.
  check('no Team prompt section is mounted by this bundle',
    !sectionNames.some(name => name.endsWith(':brief')), `sections: ${sectionNames.join(', ')}`)

  const body = readFileSync(DELEGATION_FILE, 'utf8').replace(/\s+$/, '')
  check('the persona carries the replacement delegation body',
    live.persona !== undefined && live.persona.includes(body.slice(0, 200)),
    'the first 200 characters of text/persona-delegation.md were not found in the assembled persona')
  check('the persona no longer describes the four removed tools',
    live.persona !== undefined && !live.persona.includes('Two named subagents are available'),
    'the shipped `# Delegation` body is still present')
  check('the persona keeps the approval paragraph',
    live.persona !== undefined && live.persona.includes('For actions that are hard to reverse'),
    'the global approval rule that upstream places under `# Delegation` was dropped')

  try { rmSync(HOME, { recursive: true, force: true }) } catch { /* best effort */ }
  process.stdout.write(`\n${passed.length} passed, ${failures.length} failed\n`)
  // The booted composition leaves a listening web server and its workers behind, so
  // the checks finishing is not the process finishing: without an explicit exit this
  // gate prints its verdict and then hangs, which every runner reports as a timeout.
  process.exit(failures.length === 0 ? 0 : 1)
}

await main()
