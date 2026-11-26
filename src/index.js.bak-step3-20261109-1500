/**
 * dsh-zcode-team — `dsh-zcode` with the Agent Team as its only delegation path.
 *
 * This module is intentionally empty. The bundle is a pure patch bundle, in the same
 * way `@deepseek-ai/dsh-experimental-agent-team-profile` is: every row it contributes
 * lives in `cordis.patch.yml`, and the profile loader reads that file because
 * `package.json` declares `dsh.bundle.patch`. Nothing is mounted from here, so a
 * profile that loads this package gets no plugin named `dsh-zcode-team`.
 *
 * The one plugin this bundle does mount is its prompt section, exported as
 * `dsh-zcode-team/brief` and referenced by a row in the generated patch. It is a
 * subpath export rather than the package root because the patch resolves a row's
 * `name` through profile package resolution, and a row naming the root would run this
 * file instead.
 *
 * ## What differs from `dsh-zcode`
 *
 * Three changes, all in the generated patch: six subagent rows are gated off,
 * `zcode-subagent-return-guidance` is removed, and the persona's `# Delegation` body
 * is replaced. `scripts/make-preset.mjs` owns the reasoning for each.
 *
 * ## What this bundle does not mount
 *
 * The Team runtime. `agent-team` / `tool-agent-team` / `ui-agent-team` come from
 * `@deepseek-ai/dsh-experimental-agent-team-profile`, selected as a bundle by the
 * profile. Restating them here would register a second `agentTeams` service in any
 * profile that already selects that bundle, and duplicate service registration fails
 * at load.
 *
 * @module dsh-zcode-team
 */

export {}
