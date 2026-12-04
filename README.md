# mergetape

Your year in code, feat. your agents.

A "Wrapped"-style year in review for engineers, built from your git history, your pull requests and your
AI coding-agent sessions. It writes a click-through story page and PNG cards sized for sharing.

Runs locally. Nothing is uploaded. The only network call is to the GitHub API, and only when it's needed
(see below).

```
$ npx mergetape --repo ~/code/example-app

mergetape 2026 · Ada Example

1,284 commits: 402 by you, 812 with your agents, 70 by your agents
Sources: git: 3,910 commits in 1 repo · github: 41 · agentsview: 0 · claude-code: 96 · codex: 12
Sharing level: minimal
Cards (8): hero, feat, models, agent-hours, streak, busiest-month, late-night, languages
Wrote ./mergetape-2026/index.html and 16 PNG cards in ./mergetape-2026/cards
```

The hero card is your commit count. Agents are credited like guest artists: **Ada Example (feat. Claude, Codex)**.

## Requirements

Node 20 or newer and `git`. Optional: a GitHub token (or the `gh` CLI, logged in), and local logs from
Claude Code, Codex or agentsview.

## Usage

```
npx mergetape [options]
```

| Flag | What it does | Default |
|---|---|---|
| `--year <n>` | Calendar year | this year |
| `--repo <path>` | Repository to read; repeat for several | current folder |
| `--name <display name>` | Name on your cards | `git config user.name` |
| `--email <addr>` | Another email that is you; repeatable | `git config user.email` |
| `--github-login <login>` | Your GitHub login; repeatable | the login of your GitHub token |
| `--share minimal\|standard\|full` | How much the outputs may show (below) | `minimal` |
| `--drop <id,id>` | Leave cards out | none |
| `--out <dir>` | Output folder | `./mergetape-<year>` |
| `--no-github` | Don't call the GitHub API | |
| `--no-agents` | Don't read local agent session logs | |
| `--agent <Name=regex>` | Recognise another agent or model by co-author name or email; repeatable | |

Card ids for `--drop`: `hero`, `feat`, `models`, `agent-hours`, `streak`, `busiest-month`, `late-night`,
`languages`, `areas`.

Open `index.html` to preview every card (arrow keys or tap to move), then drop any you don't want and run
again. The PNGs come in two sizes: `<id>-square.png` (1080×1080) and `<id>-story.png` (1080×1920).

## Sharing levels

Every output (the page and every PNG) is built from one filtered copy of your stats. Renderers never see
anything else, so no card can show a field its level doesn't allow.

| Level | Shows |
|---|---|
| `minimal` (default) | commit counts, agent credits, top models, active days, streak, busiest month, the *time* of your latest night, languages, agent session counts and hours |
| `standard` | minimal, plus repository names, top folders, and which repo your latest night was in |
| `full` | everything, including caveats; for private viewing |

`minimal` never includes repository names, folder names, commit hashes, project paths, pull request or
ticket titles, teammates, or token counts.

The terminal summary is for you only and may name repositories in its caveats.

## What it reads

| Source | Read from | Gives |
|---|---|---|
| git (required) | `git log` on each repo's default branch | commits, co-author lines, files touched, time of day |
| GitHub (optional) | GitHub GraphQL API, merged pull requests | who opened the PR each agent-authored commit landed in |
| Claude Code (optional) | `~/.claude/projects/*/*.jsonl` | sessions, hours, models, output tokens |
| Codex (optional) | `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` | sessions, hours, models, output tokens |
| agentsview (optional) | `agentsview export sessions` | a full year of sessions from many agents |

Nothing is written anywhere except the output folder. There is no telemetry.

## How commits are counted

1. The default branch only (`origin/HEAD`, else your current branch). Merge commits and bots
   (`dependabot[bot]`, `renovate[bot]`, `github-actions` …) are left out.
2. You are matched by email (your git email, plus any `--email`), and by name only when the commit email is
   a GitHub noreply address. `.mailmap` is applied.
3. A commit you wrote with an agent co-author (`Co-authored-by: Claude <noreply@anthropic.com>`) counts as
   **with your agents**.
4. A commit written by an agent itself counts as **by your agents** when it landed in a pull request you
   opened. GitHub decides that, so it needs a token (`GITHUB_TOKEN`, `GH_TOKEN` or `gh auth login`). Without
   one, or when no pull request contains the commit, it's reported as an *unattributed agent commit* and
   left out of your total. mergetape only calls GitHub when it found agent-authored commits.
5. The year is cut on each commit's own date and time zone: a commit at 23:30 on 31 December in New York
   belongs to that year. "Latest night" uses the commit's own clock, not yours.

### Caveats

- **Squash or rebase merges.** If your team squash-merges, each pull request becomes one commit, so your
  count will be much lower than the commits you actually made. Agent-authored commits that were squashed
  away can't be matched to their pull request either and show as unattributed.
- **Shallow clones** (CI checkouts, `--depth`) have partial history; mergetape warns when it sees one.
  Run `git fetch --unshallow` first.
- **Claude Code deletes its logs after 30 days by default**, so most people's Claude Code sessions won't
  cover the year. mergetape warns when your logs start late. To keep more from now on, set
  `cleanupPeriodDays` in `~/.claude/settings.json`, for example `{ "cleanupPeriodDays": 400 }`.
  agentsview keeps its own archive, so if you use it you'll have the full year. The commit cards come from
  git co-author lines, which never expire.
- Session hours count each session from its first to its last message, capped at 12 hours per session.

## Agents and models

Any agent or model gets credit; recognition lives in one table, [`src/agents.ts`](src/agents.ts).

| Agent | Recognised by | Verified on a real repo |
|---|---|---|
| Claude | `@anthropic.com` email, or a name starting "Claude" | yes |
| Copilot | `Copilot@users.noreply.github.com`, name "Copilot" | yes |
| Codex | name starting "Codex", or `codex…@openai.com` | not yet |
| Gemini | name starting "Gemini", `gemini-code-assist[bot]` | not yet |
| Jules | `google-labs-jules[bot]` | not yet |
| Cursor | `cursoragent@cursor.com` | not yet |
| Aider | name ending "(aider)" or starting "aider", `@aider.chat` | not yet |
| Devin | `devin-ai-integration[bot]` | not yet |
| Amp | `@ampcode.com` | not yet |
| OpenCode | name "opencode" | not yet |

Model names come from the co-author line: `Claude Opus 5.5 (1M context)` counts as `Claude Opus 5.5`, and
Aider's `aider (ollama/llama3.3)` counts as `llama3.3`, so open-source and self-hosted models show up too.

For an agent the table doesn't know, pass a rule:

```
npx mergetape --agent 'Llama=^local-llama' --agent 'HouseBot=@agents\.example\.com$'
```

**Please send samples.** If your agent's commits look different from the table, open an issue or PR with a
real `Co-authored-by` line or author (name and email), so the rule can be added or marked verified.

## Contributing a connector

Each source is a connector in `src/connectors/` that returns events in one shared format
([`src/events.ts`](src/events.ts)):

```ts
export type Connector = { id: string; collect(ctx: ConnectorContext): Promise<MergetapeEvent[]> };
```

A connector is optional and independent: it returns `[]` when its source isn't there, and reports anything
odd through `ctx.caveat(...)` rather than throwing. Tests use fixture files and temporary git repos; see
`test/`.

```
npm install
npx vitest run
npx tsc --noEmit
```

## Licence

MIT. The bundled Inter font is © The Inter Project Authors, under the SIL Open Font License
([`assets/OFL.txt`](assets/OFL.txt)).
