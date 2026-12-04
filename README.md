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
| `--no-agentsview` | Don't use agentsview; read Claude Code and Codex logs directly | |
| `--agent <Name=regex>` | Recognise another agent or model by co-author name or email; repeatable | |

Card ids for `--drop`: `hero`, `feat`, `models`, `agent-hours`, `streak`, `busiest-month`, `late-night`,
`languages`, `areas`.

Open `index.html` to preview every card (arrow keys or tap to move), then drop any you don't want and run
again. A run into the same folder removes card PNGs from earlier runs that it didn't produce. The PNGs come in two sizes: `<id>-square.png` (1080×1080) and `<id>-story.png` (1080×1920).

## Sharing levels

Every output (the page and every PNG) is built from one filtered copy of your stats. Renderers never see
anything else, so no card can show a field its level doesn't allow.

| Level | Shows |
|---|---|
| `minimal` (default) | commit counts, credits for built-in agents, model labels from built-in agents, active days, streak, busiest month, the *time* of your latest night, languages, agent session counts and hours (agents outside the built-in list count as "Other") |
| `standard` | minimal, plus repository names, top folders, which repo your latest night was in, and agent names and model labels from your own `--agent` rules |
| `full` | everything, including caveats; for private viewing |

`minimal` never includes repository names, folder names, commit hashes, project paths, pull request or
ticket titles, teammates, or token counts.

The terminal summary obeys the sharing level too, since terminal output tends to get pasted into chats
and issues. At `minimal` and `standard` it prints counts, the card list, the sharing level and the
output folder, and caveats as generic text (for example "GitHub could not be reached; some
agent-authored commits will show as unattributed") without repository names, paths, emails or error text. `full`
prints the details.

## What it reads

| Source | Read from | Gives |
|---|---|---|
| git (required) | `git log` on each repo's default branch | commits, co-author lines, files touched, time of day |
| GitHub (optional) | GitHub GraphQL API: the pull requests of agent-authored commits | who opened the PR each agent-authored commit landed in |
| Claude Code (optional) | `~/.claude/projects/*/*.jsonl` | sessions, hours, models, output tokens |
| Codex (optional) | `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` | sessions, hours, models, output tokens |
| agentsview (optional) | its archive at `~/.agentsview/sessions.db`, read-only (Node 22.5+); otherwise `agentsview export sessions`, which can take minutes | a full year of sessions from many agents; when it has sessions for the year, the Claude Code and Codex logs aren't read separately |

Nothing is written anywhere except the output folder. There is no telemetry.

## How commits are counted

1. The default branch only: `origin/HEAD`, else `origin/main`, `origin/master`, a local `main` or
   `master`, else your current branch (with a caveat). A commit found in two repos counts once. Merge
   commits and bots
   (`dependabot[bot]`, `renovate[bot]`, `github-actions` …) are left out.
2. You are matched by email (your git email, plus any `--email`), and by name only when the commit email is
   a GitHub noreply address. `.mailmap` is applied.
3. A commit you wrote with an agent co-author (`Co-authored-by: Claude <noreply@anthropic.com>`) counts as
   **with your agents**.
4. A commit written by an agent itself counts as **by your agents** when it landed in a pull request you
   opened. GitHub decides that, so it needs a token (`GITHUB_TOKEN`, `GH_TOKEN` or `gh auth login`). Without
   one, or when no pull request contains the commit, it's reported as an *unattributed agent commit* and
   left out of your total. mergetape only calls GitHub when it found agent-authored commits. It first
   reads the pull request number from local "Merge pull request #N" merge commits, then asks GitHub for
   the pull request of each remaining commit (which covers squash and rebase merges), 50 commits per
   query, and fetches authors only for the pull requests it needs.
5. The year is cut on each commit's own date and time zone: a commit at 23:30 on 31 December in New York
   belongs to that year. "Latest night" uses the commit's own clock, and only commits you wrote yourself
   (alone or with an agent co-author): an agent's own commits carry its clock, usually UTC.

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
- Session hours count the time at least one session was open (from first to last message, capped at 12
  hours per session); parallel sessions are not added up. Subagent and automated sessions are left out.
  Log files last changed before the year are not read.

## Agents and models

Any agent or model gets credit; recognition lives in one table, [`src/agents.ts`](src/agents.ts).

| Agent | Recognised by | Verified on a real repo |
|---|---|---|
| Claude | `noreply@anthropic.com`, or a name starting "Claude"* | yes |
| Copilot | `Copilot@users.noreply.github.com`, or the name "Copilot"* | yes |
| Codex | `codex@openai.com`, or a name starting "Codex"* | not yet |
| Gemini | `gemini@google.com`, `gemini-code-assist[bot]`, or a name starting "Gemini"* | not yet |
| Jules | `google-labs-jules[bot]` | not yet |
| Cursor | `cursoragent@cursor.com`, or the name "Cursor Agent"* | not yet |
| Aider | `noreply@aider.chat`, a name ending "(aider)", or a name starting "aider"* | not yet |
| Devin | `devin-ai-integration[bot]` | not yet |
| Amp | `amp@ampcode.com`, or the name "Amp"* | not yet |
| OpenCode | an `opencode@` address, or the name "opencode"* | not yet |

\* A name alone only counts when the email is empty or a GitHub noreply address, so a person named
"Claude Martin" with their own email is not an agent. Rules you add with `--agent` match name or email
without that guard.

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
odd through `ctx.caveat(text, detail)` rather than throwing. `text` is shown at every sharing level, so
keep it generic; repository names, paths and error text go in `detail`, which only `full` shows. Tests use fixture files and temporary git repos; see
`test/`.

```
npm install
npx vitest run
npx tsc --noEmit
```

## Licence

MIT. The bundled Inter font is © The Inter Project Authors, under the SIL Open Font License
([`assets/OFL.txt`](assets/OFL.txt)).
