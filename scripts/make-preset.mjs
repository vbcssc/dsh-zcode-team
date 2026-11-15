#!/usr/bin/env node
/**
 * make-preset.mjs — the ONLY writer of `dsh-zcode-team/cordis.patch.yml`.
 *
 * This bundle is `dsh-zcode` with three changes:
 *
 *   1. The four delegation tool rows and the two named subagent rows are gated off,
 *      so `spawn_teammate` is the only way to hand work to another agent.
 *   2. `zcode-subagent-return-guidance` is dropped. It is not a delegation tool —
 *      it is a `tools/post-execute` listener that appends guidance to a successful
 *      `subagent` activation result, and its guidance says to stop the turn and not
 *      wait. In this composition those four tool names no longer exist, so it could
 *      never fire; and if a later revision widened its name set it would fire against
 *      `spawn_teammate` and contradict `team:policy`, which requires the Lead to wait
 *      for required teammates before answering. Dropped rather than gated because a
 *      disabled row would imply this bundle might switch it on.
 *   3. The persona's `# Delegation` body is replaced with `text/persona-delegation.md`,
 *      because the shipped body describes a `subagent_explore` / `subagent_general`
 *      pair this composition does not mount.
 *
 * Everything else is inherited by REUSING `dsh-zcode`'s render: its assertions (the
 * persona substitution confined to `prefix:`, the shell gates confined to the two
 * `disabled:` lines, the loader-tag count, the top-level id set) still run against
 * this bundle's input instead of being restated.
 *
 * ## Why the rows are gated rather than deleted
 *
 * `disabled: true` is the gate form `dsh-zcode` already uses for `tool-schedule`, and
 * it keeps the row present. Deleting rows instead would make this child list diverge
 * from standard's in a way the id-set assertion cannot distinguish from upstream
 * drift, so a dsh release that renames or adds a delegation row would leave a stale
 * list behind while the generator kept reporting success.
 *
 * ## Why the gates are applied after rendering
 *
 * The two named subagent rows do not exist in standard's child list: `dsh-zcode`
 * inserts them while rendering. A pre-render gate would have to reproduce that
 * insertion order and then hand the result back to the render that inserts them
 * again. Gating the rendered text instead is safe because it is proven confined —
 * every row is located by its `id:`/`name:` pair at indent 14, and removing the
 * added lines must reproduce the ungated render byte for byte.
 *
 * ## What the gates must not touch
 *
 * The provider rows (`subagent-spawn-in-process`, `subagent-fork-in-process`) stay.
 * They register the `spawn` / `fork` drivers, and `tool-agent-team` is configured
 * with `freshProvider: spawn` / `forkProvider: fork`, so `spawn_teammate` would fail
 * at call time if the drivers went with the tools. In the base bundle the tools and
 * the drivers are separate rows; only tools are gated here.
 *
 * ## What this bundle does not mount
 *
 * The Team runtime itself. `agent-team` / `tool-agent-team` / `ui-agent-team` come
 * from `@deepseek-ai/dsh-experimental-agent-team-profile`, which the profile selects
 * as a bundle. Restating them here would register a second `agentTeams` service in
 * any profile that already selects that bundle. `src/index.js` gates its prompt
 * section on the service, so a profile without the runtime states that no delegation
 * mechanism is mounted rather than promising one.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  PERSONA_FILE as ZCODE_PERSONA_FILE,
  PRESET as ZCODE_PRESET,
  render as renderZcode,
  standardPlugins,
  standardSource,
} from '../../dsh-zcode/scripts/make-preset.mjs'
import { delegationRows as layerDelegationRows, topRows as layerTopRows } from '../../dsh-zcode/scripts/layers.mjs'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const PRESET_PATH = join(ROOT, 'cordis.patch.yml')
/** The Team delegation body that replaces the persona's shipped one. */
export const DELEGATION_FILE = join(ROOT, 'text', 'persona-delegation.md')

/**
 * Preset identity this bundle contributes. Same row id and order as `zcode`'s so a
 * profile selecting both sees exactly one ZCode-family row for this id; the profile
 * picks which bundle it wants.
 */
export const PRESET = {
  rowId: 'preset-zcode-team',
  id: 'zcode-team',
  order: 6,
  name: 'ZCode Team 模式',
  description: '标准工具集之上的 Team 形状：身份与行为约束 persona、处境注入、Agent Team 作为唯一委派通道；不改动 Harness 源码。',
}

/**
 * Delegation-group rows gated after render, in the order they appear.
 *
 * These are the three shipped delegation tools plus this repo's two named subagents.
 * `tool-subagent-control` must go because Team re-registers `send_message` /
 * `interrupt_agent` / `list_agents` itself, and a duplicate registration throws at
 * load. Since 0.2.2-rc.1 that one row registers all three; the separate
 * `tool-subagent-list-agents` row no longer exists upstream.
 */
export const DISABLED_ROWS = [
  'tool-subagent-control',
  'tool-subagent',
  'tool-subagent-fork',
  'tool-subagent-zcode-explore',
  'tool-subagent-zcode-general',
]

/** Tool names that must be absent from the composed tool set. */
export const REMOVED_TOOL_NAMES = ['subagent', 'subagent_fork', 'subagent_explore', 'subagent_general']

/**
 * Top-level rows this bundle removes from `dsh-zcode`'s appended set.
 *
 * `zcode-subagent-return-guidance` is a `tools/post-execute` listener keyed on the
 * four delegation tool names. Those tools are gone here, so it cannot fire; its text
 * tells the caller to end the turn instead of waiting, which `team:policy` forbids
 * for a required teammate. Removed rather than gated so the row cannot read as a
 * feature this bundle might enable.
 */
export const DROPPED_TOP_ROWS = ['zcode-subagent-return-guidance']

/**
 * Team tools that must be present, so the gate list cannot grow to cover them.
 *
 * `send_message` / `list_agents` / `interrupt_agent` are registered by both
 * `tool-subagent-control` and `tool-agent-team`; gating the former is what leaves
 * one registration. These read as "still reachable" in the generated patch.
 */
export const TEAM_TOOL_NAMES = ['spawn_teammate', 'send_message', 'list_agents', 'wait_agent', 'interrupt_agent']

/** The persona heading whose body {@link DELEGATION_FILE} replaces, and its successor. */
export const DELEGATION_HEADING = '# Delegation'
const NEXT_HEADING = '# Git'

/**
 * Start of the policy paragraph that closes the shipped `# Delegation` section.
 *
 * It is not about delegation — it is the global rule for hard-to-reverse and
 * outward-facing actions — but upstream places it under that heading. Replacing the
 * whole body would delete it, and nothing else in the prompt re-states it: the
 * `# Git` section that follows covers only commit/push authorization. So the
 * replacement body owns the text *before* this anchor and this paragraph survives
 * verbatim.
 */
const APPROVAL_ANCHOR = 'For actions that are hard to reverse'

/**
 * Column the delegation group's rows start at, and the column their `disabled:` line
 * must start at — one level deeper, as siblings of `id:`/`name:` inside the row map.
 */
const ROW_INDENT = 14
const GATE_INDENT = 16

/**
 * Replace the persona's `# Delegation` body, keeping the policy paragraph that closes it.
 *
 * The section is delimited by its own heading and the next one rather than by line
 * count, so a change to the shipped section surfaces as a failed match instead of a
 * silently truncated persona. The heading stays and the replacement owns only the
 * text before {@link APPROVAL_ANCHOR}; everything from that anchor to the next
 * heading is carried through untouched.
 * @param persona - the complete persona text.
 * @param body - the replacement body, without the heading.
 * @returns the persona with the delegation prose replaced and the policy paragraph kept.
 * @throws when either heading is missing or out of order, {@link APPROVAL_ANCHOR} is
 *   missing, the body is empty, or the body repeats the heading.
 */
export function replaceDelegationSection(persona, body) {
  const replacement = body.replace(/\s+$/, '')
  if (replacement.trim().length === 0) throw new Error('text/persona-delegation.md is empty')
  if (replacement.startsWith(`${DELEGATION_HEADING}\n`) || replacement === DELEGATION_HEADING) {
    throw new Error(`text/persona-delegation.md must not repeat the "${DELEGATION_HEADING}" heading`)
  }
  if (replacement.includes(APPROVAL_ANCHOR)) {
    throw new Error('text/persona-delegation.md must not restate the approval paragraph; it is carried through')
  }
  const start = persona.indexOf(`${DELEGATION_HEADING}\n`)
  if (start === -1) throw new Error(`persona has no "${DELEGATION_HEADING}" heading`)
  const end = persona.indexOf(`${NEXT_HEADING}\n`, start)
  if (end === -1) throw new Error(`persona has no "${NEXT_HEADING}" heading after "${DELEGATION_HEADING}"`)

  const original = persona.slice(start, end)
  const heading = original.slice(0, original.indexOf('\n\n') + 2)
  const tailAt = original.indexOf(APPROVAL_ANCHOR)
  if (tailAt === -1) {
    throw new Error(`"${APPROVAL_ANCHOR}" not found inside the "${DELEGATION_HEADING}" section; `
      + 'the shipped persona changed layout and the retained tail must be re-derived, not assumed')
  }
  const tail = original.slice(tailAt)
  const swapped = `${heading}${replacement}\n\n${tail}`
  const next = `${persona.slice(0, start)}${swapped}${persona.slice(end)}`
  // Fold back: restoring the original section must recover the input exactly.
  if (next.replace(swapped, original) !== persona) {
    throw new Error('delegation replacement touched bytes outside the section body')
  }
  return next
}

/**
 * Compose the persona this preset ships: zcode's persona with its `# Delegation`
 * body replaced by {@link DELEGATION_FILE}.
 *
 * Reads `dsh-zcode`'s persona source directly rather than through a compose helper,
 * because `dsh-zcode` has none — its persona IS that file.
 * @returns the persona text.
 * @throws when either source is empty or the delegation section cannot be located.
 */
export function composePersona() {
  const base = readFileSync(ZCODE_PERSONA_FILE, 'utf8')
  if (base.trim().length === 0) throw new Error('dsh-zcode text/persona.md is empty')
  return replaceDelegationSection(base, readFileSync(DELEGATION_FILE, 'utf8'))
}

/**
 * Re-stamp zcode's rendered patch with this bundle's preset identity.
 *
 * Line-anchored so a zcode layout change fails loudly instead of leaving two presets
 * sharing one `id`, which would make one of them unselectable.
 * @param text - zcode's rendered patch.
 * @returns the patch with this bundle's id, name, and description.
 * @throws when any of the three identity lines is not found exactly once.
 */
export function renamePreset(text) {
  // Carries each swap forward. Applying every pattern to the ORIGINAL text instead
  // would silently keep only the last substitution, which is the shape of bug that
  // leaves two presets sharing one `id`.
  let out = text
  const swap = (pattern, replacement, label) => {
    // `matchAll` rather than `match`: a non-global capture regex returns
    // `[full, ...groups]`, so its length is never the match count.
    if ([...out.matchAll(pattern)].length !== 1) {
      throw new Error(`preset identity line \`${label}\` not found exactly once`)
    }
    out = out.replace(pattern, replacement)
  }
  swap(new RegExp(`^( +)id: ${ZCODE_PRESET.id}$`, 'gm'), `$1id: ${PRESET.id}`, 'id')
  swap(new RegExp(`^( +)name: '${ZCODE_PRESET.name}'$`, 'gm'), `$1name: '${PRESET.name}'`, 'name')
  swap(
    new RegExp(`^( +)description: '${ZCODE_PRESET.description.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'$`, 'gm'),
    `$1description: '${PRESET.description}'`,
    'description',
  )
  // The preset row id is what the profile references; it must not collide with zcode's.
  swap(new RegExp(`^( +)- id: ${ZCODE_PRESET.rowId}$`, 'gm'), `$1- id: ${PRESET.rowId}`, 'rowId')
  return out
}

/**
 * Gate the delegation rows by inserting `disabled: true` under each row's `name:`.
 *
 * Each row is located by its `id:`/`name:` pair at indent 14, and the fold-back check
 * proves nothing outside those rows changed.
 * @param text - the rendered patch, already carrying the named subagent rows.
 * @param ids - row ids to gate; defaults to {@link DISABLED_ROWS}.
 * @returns the gated patch and the lines that were added.
 * @throws when a row is missing, ambiguous, or already carries a gate.
 */
export function disableDelegationRows(text, ids = DISABLED_ROWS) {
  let patched = text
  const added = []
  for (const id of ids) {
    const pattern = new RegExp(`^ {${ROW_INDENT}}- id: ${id}\\n {${GATE_INDENT}}name: [^\\n]*\\n`, 'gm')
    const matches = patched.match(pattern)
    if (matches === null) {
      throw new Error(`delegation row \`${id}\` not found at indent 14 in its id/name form`)
    }
    if (matches.length !== 1) {
      throw new Error(`delegation row \`${id}\` appears ${matches.length} times; expected one`)
    }
    const [row] = matches
    const after = patched.slice(patched.indexOf(row) + row.length)
    if (after.startsWith(`${' '.repeat(GATE_INDENT)}disabled:`)) {
      throw new Error(`delegation row \`${id}\` already carries a disabled gate; set it there instead`)
    }
    const line = `${' '.repeat(GATE_INDENT)}disabled: true\n`
    patched = patched.replace(row, `${row}${line}`)
    added.push(line)
  }
  let folded = patched
  for (const line of added) folded = folded.replace(line, '')
  if (folded !== text) throw new Error('delegation gates touched bytes outside the gated rows')
  if (added.length !== ids.length) throw new Error(`expected ${ids.length} gates, added ${added.length}`)
  return { patched, added }
}

/**
 * Remove the top-level rows this bundle does not want from `dsh-zcode`'s appended set.
 *
 * Each row is removed as its whole `- id:`/`name:` pair at indent 10, and the
 * fold-back check proves nothing outside those two-line pairs changed.
 * @param text - the rendered patch, already carrying `dsh-zcode`'s top rows.
 * @param ids - row ids to drop; defaults to {@link DROPPED_TOP_ROWS}.
 * @returns the patch without those rows, and the text that was removed.
 * @throws when a row is missing or appears more than once.
 */
export function dropTopRows(text, ids = DROPPED_TOP_ROWS) {
  const ranges = []
  for (const id of ids) {
    const pattern = new RegExp(`^ {10}- id: ${id}\\n {12}name: [^\\n]*\\n`, 'gm')
    const matches = [...text.matchAll(pattern)]
    if (matches.length === 0) throw new Error(`top-level row \`${id}\` not found at indent 10 in its id/name form`)
    if (matches.length !== 1) throw new Error(`top-level row \`${id}\` appears ${matches.length} times; expected one`)
    const [{ 0: row, index }] = matches
    ranges.push({ start: index, end: index + row.length, row })
  }
  // Ascending order, no overlap: each row is matched once by an id-anchored pattern.
  ranges.sort((a, b) => a.start - b.start)
  for (let i = 1; i < ranges.length; i += 1) {
    if (ranges[i].start < ranges[i - 1].end) throw new Error('top-row removal ranges overlap')
  }
  // Delete from the end so earlier offsets stay valid, then prove the result is
  // exactly the input minus those ranges by splicing them back at the same offsets.
  let patched = text
  for (const { start, end } of [...ranges].reverse()) patched = patched.slice(0, start) + patched.slice(end)
  let folded = patched
  for (const { start, row } of ranges) folded = folded.slice(0, start) + row + folded.slice(start)
  if (folded !== text) throw new Error('top-row removal touched bytes outside the removed rows')
  return { patched, removed: ranges.map(r => r.row) }
}

/**
 * Add the header lines that say what the gates are for.
 *
 * `dsh-zcode`'s header describes the named subagent rows as inserted and says nothing
 * about them being switched off, which would leave a reader of the generated file
 * believing this preset delegates through `subagent`.
 * @param text - the rendered patch.
 * @returns the patch with extra header lines.
 * @throws when the anchor sentence is not found verbatim.
 */
export function annotateHeader(text) {
  const anchor = "# the delegation group, and this bundle's own plugin rows are appended at the end.\n"
  if (!text.includes(anchor)) throw new Error('header anchor sentence not found in render output')
  const note = [
    `# The ${DISABLED_ROWS.length} listed rows are then disabled (see DISABLED_ROWS):`,
    '# `spawn_teammate` is the only delegation path this preset leaves open.',
    `# ${DROPPED_TOP_ROWS.map(id => `\`${id}\``).join(', ')} is removed (see DROPPED_TOP_ROWS):`,
    '# it appends stop-the-turn advice to a subagent activation result, which',
    '# contradicts team:policy here.',
  ].join('\n')
  return text.replace(`${anchor}#\n`, `${anchor}#\n${note}\n`)
}

/**
 * Render this bundle's patch from `dsh-zcode`'s render plus this bundle's changes.
 * @param args - the render arguments, forwarded to `dsh-zcode`.
 * @returns the generated patch text.
 */
export function render(args) {
  const rendered = renderZcode(args)
  const { patched: dropped } = dropTopRows(rendered)
  return annotateHeader(renamePreset(appendTeamToolsRow(disableDelegationRows(dropped).patched)))
}

/**
 * Append the Agent Team tool row after the last row this preset lists.
 *
 * The nine Team tools belong to this preset, not to the profile: the row is mounted
 * here, in the Agent's own scope, so no other mode can pick it up and this preset
 * keeps its delegation rows gated off instead of colliding with them. The prompt
 * text arrives with the same row.
 * @param text - the rendered patch.
 * @returns the patch with one more indent-10 row.
 * @throws when the anchor row is not found verbatim.
 */
export function appendTeamToolsRow(text) {
  const anchor = [
    '          - id: zcode-record-nudge',
    "            name: 'dsh-zcode-mode/record-nudge'",
  ].join('\n')
  if (!text.includes(anchor)) throw new Error('team tools row anchor not found in render output')
  const row = [
    '          - id: agent-team-tools',
    "            name: 'dsh-agent-team-tools'",
  ].join('\n')
  return text.replace(anchor, `${anchor}\n${row}`)
}
const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(import.meta.filename)
if (isMain) {
  const persona = composePersona()
  if (persona.trim().length === 0) throw new Error('composed persona is empty')
  const { repo, file } = standardSource()
  const sourceText = readFileSync(file, 'utf8')
  const args = {
    plugins: standardPlugins(sourceText),
    persona,
    // zcode's own rows, so this bundle keeps the named subagent rows DISABLED_ROWS
    // assumes exist, and the situational/hint rows appended after them.
    delegationRows: layerDelegationRows(),
    topRows: layerTopRows(),
    sourceText,
    sourceFile: file,
    repo,
  }
  const out = render(args)
  writeFileSync(PRESET_PATH, out)
  if (render(args) !== out) process.stdout.write('WARNING: generator is not byte-idempotent\n')
  process.stdout.write(`wrote cordis.patch.yml (${out.length} chars) from ${file}\n`)
}
