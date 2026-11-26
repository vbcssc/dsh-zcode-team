/**
 * zcode-team-brief — what a teammate's `prompt` must carry, and how the channel runs
 * in both directions.
 *
 * The persona's `# Delegation` body is replaced by a short paragraph that points here,
 * because the shipped body describes a `subagent_explore` / `subagent_general` pair
 * this composition does not mount. Everything the model needs in order to delegate is
 * therefore in this section.
 *
 * ## What this section owns, and what it does not
 *
 * `team:policy` (from `tool-agent-team`) already states the shared-filesystem rule,
 * the write-scope rule, task dependencies, what `inactive` means, that a peer message
 * starts with its sender's name, and that the Lead must wait for required teammates
 * before answering. None of that is repeated here — a second copy would be a second
 * thing to keep true, and the copies would drift the first time upstream rewords one.
 *
 * What is left is the part `team:policy` does not cover: what a task looks like once
 * it leaves the Lead's hands. A teammate cannot see the Lead's conversation, so its
 * `prompt` is the whole specification, and the failure that follows from a thin brief
 * is not refusal — it is a member that fills the gap with a plausible guess and
 * reports success.
 *
 * ## Why the reporting cadence gets its own paragraph
 *
 * "Report as you go" degrades into progress chatter when the reason is left out. The
 * reason is timing, not politeness: a fact that arrives late cannot change a plan
 * already built on it, and that applies in both directions at once. Both sides read
 * this section — a child of this preset composes from the parent's preset
 * (`applyChildComposition` → `composeFrom`), so a teammate runs with the same prompt
 * text the Lead does. Any wording that adresses only the Lead ("tell it to report to
 * you") reads as nonsense from inside the teammate's own session, which is why the
 * cadence is stated symmetrically.
 *
 * @module dsh-zcode-team/brief
 */

/** Cordis plugin name. Distinct from `zcode-ptc-team-brief` so both may be installed. */
export const name = 'zcode-team-brief'

/** System-prompt section name; prefixed by this bundle so it cannot collide. */
export const SECTION_NAME = 'zcode-team:brief'

/**
 * Section order. `zcode-ptc:team` uses -400 and its brief -390; this bundle has no
 * formation section of its own, so it sits at -390 too and stays below the persona.
 */
export const SECTION_ORDER = -390

/** The model-facing text. Rendered only when a Team runtime is mounted. */
export const SECTION_TEXT = `Briefing a teammate: a \`fresh\` teammate starts with no history from this conversation, so its \`prompt\` is the entire specification. Four parts are not optional.

1. The goal and the exact paths, stated concretely enough that the teammate never has to guess which file or which behavior you mean.
2. The acceptance condition — what has to be true for the result to be usable, stated so the teammate can check it itself rather than waiting for you to.
3. The constraints. A teammate inherits your tool set, so it can write, run commands, and take network actions unless you say otherwise. Name anything it must not touch or must not do; a constraint you leave out does not exist for the teammate.
4. The reporting cadence. Tell it explicitly to message you the moment it finds something that changes what you should do next, and not to hold it for the final summary. Left unsaid, the default is a single report at the end.

Reporting as it goes is what the channel is for, in both directions. A member that hits a stale path, an assumption in its brief that does not hold, or a constraint nobody mentioned can only change the other side's plan while that side still has work left to change; saved for the end, the same fact arrives after it has been built on, and after every remaining file has repeated the same mistake. So report early yourself and ask for the same: what was found, how it changes the plan, what happens next. This holds in both directions — the Lead steers a teammate the moment a premise moves, and a teammate tells the Lead the moment it learns something that makes the remaining work different, rather than waiting for its result to be finished. A mid-task message is not a result and does not end the sender's turn, so neither direction costs a run. What it must not be is a progress report: a message that says work is continuing, without saying what was found or what changes, spends a step boundary to say nothing.

Route by what a teammate already knows, not by task label. A teammate keeps its whole session, and \`send_message\` resumes that session after it goes idle, so a follow-up to the one that already read the code beats a fresh member that has to read it again.`

/**
 * Register the section, gated on a mounted Team runtime.
 *
 * Gated on the `agentTeams` service rather than on tool visibility: `ctx.tools.get()`
 * is the wrong probe under this composition, because the preset can be selected
 * without the runtime and the tools would then be absent for an unrelated reason.
 * A missing service is the only condition that actually means "no delegation here".
 * @param ctx - the plugin's scope.
 */
export function apply(ctx) {
  ctx.inject(['systemPrompt'], (scope) => {
    scope.effect(() => scope.systemPrompt.section({
      name: SECTION_NAME,
      order: SECTION_ORDER,
      interpolate: false,
      text: () => (scope.get('agentTeams') === undefined ? '' : SECTION_TEXT),
    }))
  })
}
