#!/usr/bin/env node
/**
 * unit-brief.mjs — checks that `src/brief.js` renders only where the Team runtime is.
 *
 * The one behavior worth a test is the gate: the section must be empty when
 * `agentTeams` is absent and equal to `SECTION_TEXT` when it is present. A gate that
 * reads the wrong service is invisible in a Team-mounted profile — it renders either
 * way — and shows up only as a profile without the runtime being told to use a
 * teammate API it does not have.
 *
 * The plugin is driven through a stand-in context rather than a real Cordis app: the
 * subject is one `apply` call's use of `inject` and `text()`, and a real app would add
 * load order and a session without changing what is being checked.
 */

import assert from 'node:assert/strict'

import { SECTION_NAME, SECTION_ORDER, SECTION_TEXT, apply } from '../src/brief.js'

/**
 * Collect what `apply` registers by standing in for the two context members it uses.
 * @param hasTeam - whether the scope must report an `agentTeams` service.
 * @returns the captured section definition, with `text` still unresolved.
 */
function captureSection(hasTeam) {
  const services = new Map(hasTeam ? [['agentTeams', {}]] : [])
  const captured = {}
  const scope = {
    effect: (register) => register(),
    get: (name) => services.get(name),
    systemPrompt: {
      section: (definition) => {
        captured.section = definition
        return () => {}
      },
    },
  }
  apply({
    inject: (names, run) => {
      assert.deepEqual(names, ['systemPrompt'], 'brief.js must inject only systemPrompt')
      run(scope)
    },
  })
  return captured.section
}

const withTeam = captureSection(true)
const withoutTeam = captureSection(false)

assert.equal(withTeam.name, SECTION_NAME)
assert.equal(withTeam.order, SECTION_ORDER)
assert.equal(withTeam.interpolate, false, 'the section is literal text, not a template')
assert.equal(withTeam.text(), SECTION_TEXT, 'a Team-mounted scope renders the brief guidance')
assert.equal(withoutTeam.text(), '', 'a scope without agentTeams renders nothing')

// The section owns exactly one subject: what a teammate's `prompt` carries and how the
// channel runs. Formation belongs to `team:policy` / the runtime's identity section, so
// naming `spawn_teammate`'s arguments here would be a second copy of another owner.
assert.match(SECTION_TEXT, /prompt\b/, 'must say what a teammate prompt carries')
assert.ok(SECTION_TEXT.includes('spawn_teammate') === false, 'formation stays out of this section')

// The reporting cadence is the reason this section exists beyond the brief fields.
// Each assertion below was added because the corresponding wording is what makes the
// rule actionable rather than advice:
//   - it is item 4 of the brief, so it reaches the teammate at creation;
//   - it says not to hold findings for the summary, which is the observed default;
//   - it runs both ways, because a Lead that only demands reports gets a monologue.
assert.match(SECTION_TEXT, /^4\. The reporting cadence\./m,
  'the cadence is one of the four brief parts, not an aside')
assert.match(SECTION_TEXT, /not to hold it for the final summary/,
  'must say not to defer findings to the final summary')
assert.match(SECTION_TEXT, /both directions/, 'must apply to the Lead as well as the teammate')
assert.match(SECTION_TEXT, /does not end the sender's turn/,
  'must say a mid-task message is not a result, or the two-way rule reads as an interruption')
assert.match(SECTION_TEXT, /must not be is a progress report/,
  'must exclude bare progress chatter, which is what an unqualified cadence rule produces')

// `team:policy` already states each of these. Repeating one here would be a second
// copy to keep true, and the copies would drift the first time upstream rewords it.
for (const owned of ['blocked_by', 'inactive', 'write-scope', 'maxMembers', 'TEAM_MEMBER_LIMIT']) {
  assert.ok(SECTION_TEXT.includes(owned) === false,
    `\`${owned}\` is team:policy's subject and must not be restated here`)
}

process.stdout.write('unit-brief: ok\n')
