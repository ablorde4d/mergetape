# How it works

Privacy guarantees, sharing levels, local and GitHub data sources, commit-counting rules, caveats, agent/model recognition and connector contracts for [mergetape](../README.md). For CLI flags and card definitions, see [Reference](reference.md).

## Network calls

mergetape runs locally, uploads nothing, has no account or telemetry, and writes nothing outside the output folder. Ticket cards come from a file you export from your tracker; mergetape never talks to a tracker.

The only network calls are read-only GitHub queries. Each one sends repository owners and names, commit IDs, pull request numbers or your GitHub login; never your code, commit messages, session logs or prompts. Pass `--no-github` for none at all. With a GitHub token, mergetape may:

- **look up your login** when something below needs it and you didn't pass `--github-login`;
- **expand your squash-merged pull requests:** your own commits on the default branch whose subject ends in `(#N)` are looked up as pull request #N and replaced by the commits inside it ([How commits are counted](#how-commits-are-counted));
- **find the pull request each agent-authored commit landed in**, and who opened it, when some commit was written by an agent and has no owner yet;
- **count your unmerged closed pull requests** in the repos read and **your reviews** across all of GitHub, for the musician match and for their own cards (B-sides, reviews);
- for cards outside the default ones, only when shown: **read merged pull requests' files** for the lines card on blob-less clones ([Lines of code](reference.md#lines-of-code)), and **ask whether each repo is public** (albums).

## Sharing levels

Every output (the page, every PNG and the MP4) is built from one filtered copy of your stats. Renderers never see anything else, so no card can show a field its level doesn't allow.

| Level | Shows |
|---|---|
| `minimal` (default) | your display name and any `--opus-title`; counts, dates, shares, hours and peaks; built-in agents and named public models; languages; the musician; public GitHub repo names on the albums card |
| `standard` | minimal, plus private repo names, top folders, ticket keys, ticket project or team names, every model name, and agent names from your `--agent` rules and from session logs |
| `full` | everything, for private viewing: adds the magnum opus ticket's title, opening and closing commit subjects, and in the terminal, caveat details and the top 5 folders and file extensions behind "lines written" |

**What `minimal` hides.** Model names outside the public list show as "another model". Agents outside the built-in list show as "Other" or are left out. The magnum opus shows no ticket key.

**Repo names on the albums card.** At `minimal` the albums card names a repository only when GitHub says it is public: one small query per repo, made only when that card is shown over two or more repos. Every other repo is "a private repo" (or "private repo 1", "private repo 2" …), including repos not on GitHub, any GitHub error, and every repo under `--no-github`. Folders and ticket projects are "project 1", "project 2" … From `standard` up, every name shows.

At every level, the outputs never include prompt text, pull request titles or teammates. Below `full`, they also leave out commit subjects, ticket titles, branch names, repository paths, commit hashes and token counts. `minimal` also leaves out private repository names, folders and ticket keys. Spend has its own gate: it appears only with `--show-spend`, at any level.

The terminal summary obeys the sharing level too, since terminal output tends to get pasted into chats and issues. At `minimal` and `standard` it prints counts, the card list, the sharing level, caveats as generic text (for example "GitHub could not be reached; some agent-authored commits will show as unattributed") and where it wrote the output. It prints no repository names, emails or error text. The output folder is the only path: relative to the folder you ran in, or in full when `--out` points outside it, which can show your home folder's name. `full` prints the details. A run with several levels prints one summary, at the strictest level it writes.

## What it reads

| Source | Read from | Gives |
|---|---|---|
| git (required) | `git log` on each repo's default branch: the `--repo` paths, the current folder, or the repositories found under `--repos` | commits, co-author lines, files touched, time of day |
| GitHub (optional) | GitHub GraphQL API, reads only | your login, your squash-merged pull requests' commits, and who opened each agent commit's pull request; more for some cards ([Network calls](#network-calls)) |
| Claude Code (optional) | `~/.claude/projects/*/*.jsonl` | sessions, hours, models, output tokens |
| Codex (optional) | `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` (plain, or `.zst` as the Codex app writes them, which needs Node 22.15+) | sessions, hours, models, output tokens, the `git commit` commands each session ran |
| Codex on another machine (optional) | `--codex-logs <dir>`: a copy of that machine's `~/.codex/sessions` (and `archived_sessions`) | the same, for the Codex app or CLI on a laptop you don't run mergetape on |
| Gemini CLI (optional) | `~/.gemini/tmp/<project>/chats/*.jsonl`, subagents included | sessions, hours, models, output tokens, prompts, `git commit` commands. Format from gemini-cli's source; not yet checked against a heavy user's files |
| Antigravity (optional) | `conversation_summaries.db` in `~/.gemini/antigravity-cli`, `~/.gemini/antigravity`, or the data folder an app hosting it (T3 Code) gives it; Node 22.5+ | sessions and hours, subagents apart, and each conversation's title and preview (for band roles, like a first prompt). Its transcripts are binary, so no commit matching yet |
| Another machine (optional) | `--sessions-file <file>` with a file `mergetape export` wrote there | that machine's sessions, hours, prompts, who started each, role classes, branch ticket keys, commit-message hashes and short commit IDs ([Sessions from another machine](reference.md#sessions-from-another-machine-mergetape-export)) |
| Your own list (optional) | `--sessions-file <file>`: one `{"agent","id","startedAt","endedAt"}` per line, optionally with `"launchedBy": "you"`, `"agent"` or `"auto"` (who started it, for the factory card) | sessions no local log holds: cloud sessions (Claude Code on the web, Codex cloud), other accounts |
| Commit links (with agent logs on) | the `claude.ai/code/session_<id>` links in your own commit messages (Claude Code on the web adds them as `Claude-Session:` lines); routine links are skipped | Claude cloud sessions no log holds, one per id, from its first linked commit to its last (see below) |
| Tickets (optional) | `--tickets <file>`: a Linear or Jira CSV export, or a JSON-lines tickets file | your completed tickets: count, cycle time, bugs vs. features, and the magnum opus ticket's title and project |
| agentsview (optional) | its archive at `~/.agentsview/sessions.db`, read-only (Node 22.5+); otherwise `agentsview export sessions`, which can take minutes | a full year of sessions from many agents, subagents included, with prompts, first prompts and branches (see below) |

**agentsview.** With `--show-spend`, mergetape also reads agentsview's usage cache; with the discography shown, each model's first message and message count for the year. Codex prompts are recounted from the archive's stored user messages, leaving out app-written ones. The Claude Code and Codex logs are still read: a session agentsview holds (the same id, or the same agent and start time to the minute) is counted once, and one it doesn't hold is counted too.

**Commit links.** Sessions found this way have prompts and model unknown. An id a sessions file or another source already has (`session_<id>` and `cse_<id>` are the same id) keeps that record. Ids are used only to count; no id or link reaches a card or the summary, at any level.

## How commits are counted

1. The default branch only: `origin/HEAD`, else `origin/main`, `origin/master`, a local `main` or `master`, else your current branch (with a caveat). `origin/HEAD` is set when you clone and never moves, so when `origin/main` or `origin/master` has left its branch behind (the remote renamed `master` to `main`), that newer branch is read, with a caveat. A commit found in two repos counts once, by its ID: the same change cherry-picked onto the branch a second time is a second commit. Merge commits and bots (`dependabot[bot]`, `renovate[bot]`, `github-actions` …) are left out.
2. You are matched by email (your git email, any `--email`, and the email git is configured with in each repository read). A GitHub noreply address (the private `…@users.noreply.github.com` email GitHub can put on your commits instead of your real one) is yours when it carries your login (`--github-login`, the login of your GitHub token, or the one in a noreply address of your own), and otherwise by name. `.mailmap` is applied.
3. A commit you wrote with an agent co-author (`Co-authored-by: Claude <noreply@anthropic.com>`) counts as **with your agents**. The line is read wherever it sits in the message, not only in the last paragraph, so a note after it or a squash-merge body that strings several messages together still counts.
4. A commit written by an agent itself counts as **by your agents** when it names you as co-author, or landed in a pull request you opened. GitHub decides the second, so it needs a token (`GITHUB_TOKEN`, `GH_TOKEN` or `gh auth login`). Without one, or when no pull request contains the commit, or when the pull request was opened by an agent's own account and the commit doesn't name you, it's reported as an *unattributed agent commit* and left out of your total. mergetape calls GitHub for this only when it found agent-authored commits with no owner yet (and for your login, when a commit under a GitHub noreply address isn't matched to you). It first reads the pull request number from local "Merge pull request #N" merge commits. Each commit goes to the innermost pull request that brought it: a feature pull request merged into `develop`, not the release that later carried `develop` into `main`. Then it asks GitHub for the pull request of each remaining commit, which covers squash and rebase merges (50 commits per query), and fetches authors only for the pull requests it needs.
5. Many agents don't sign their commits (Codex often doesn't; some copy another agent's signature). A commit of yours with no agent signature is credited on evidence only. Strongest first: exactly one agent's session printed its commit ID (git's `[main 1a2b3c4] subject` line, in Codex, Claude Code or agentsview tool output; two agents claiming one ID count as no evidence); its message links a Claude cloud session (`claude.ai/code/session_…`, as the `Claude-Session:` line Claude Code on the web adds), which counts as **with Claude**; it was merged from an agent's cloud branch (`codex/…`, `claude/…`, `copilot/…`; not a branch that starts with your own login or first name, such as `jules/fix-login` pushed by someone called Jules); or exactly one agent's session ran `git commit` with that subject within a day of the commit (the same words months apart prove nothing). With an agent session open but no such evidence, it counts as **with an agent** without a name: a session in the commit's repository, or, when none was open there, one in any other project. A signed commit whose ID another agent printed, or whose exact commit command another agent ran, credits that agent too. Who happened to be running at the time is never enough on its own.
6. Days, months and hours are your local time: the time zone of the machine running mergetape (set `TZ`, e.g. `TZ=America/Chicago`, to use another). Each commit's author date is read as an instant and converted, so an agent or cloud commit stamped in UTC (+00:00) lands on the same day as your own: in Chicago, a commit at 03:30 UTC on 3 March counts on 2 March. This applies to which year a commit belongs to, the biggest day, the monthly chart, the streak, golden hour, after hours, the opening and closing commits, model debut dates and session days alike. Agent sessions are still kept or left out of the year by their UTC start; a model that debuts in one from the first hours of 1 January UTC is placed on 1 January. A commit's year is its author date, never when it reached the branch: one written in December and merged in March counts in December. Golden hour and after hours count only commits you wrote yourself (alone or with an agent co-author), not an agent's own commits.
7. A squash-merged pull request is one commit on the default branch, but GitHub keeps the pull request's own commits, even after its branch is deleted. A commit of yours on the default branch's first-parent line with one parent and a subject ending in `(#N)` (GitHub's squash title, `Add login (#12)`) is looked up as pull request #N: 20 pull requests per query, 4 queries at once, each pull request's commits read 100 at a time. It is a squash merge when GitHub says the pull request's merge commit is that very commit, and none of the pull request's commits has its author time and subject (that is a rebase merge or a one-commit pull request, which counts as it is). The squash commit then stops counting as a commit and the commits inside take its place, each at its own author time and in the year of its own date: totals, days, hours, streaks, opening and closing, repos and projects. Yours count, and your agents' own commits count as yours through the pull request you opened; a teammate's are left out, and "merge main into the branch" commits are merges, left out like any other. Each is credited with the rules above: its own co-author lines, session links, commit IDs and subjects, and the pull request's branch (`claude/…`, `codex/…`). A commit already on the default branch is not counted twice. Files, languages, areas, the genre card and lines of code still come from the squash commit alone: the commits inside changed the same lines. The subject must end in `(#N)`, so a squash commit retitled by hand is missed; teammates' squash commits are not expanded; and only squash commits written in the year are read, so one merged in January holding December's commits adds nothing to December. With `--no-github`, no token, or a lookup GitHub refuses, those squash commits count as one each, with a caveat; the Sources line says how many pull requests were expanded into how many commits.

## Caveats

- **Squash or rebase merges.** Your own squash-merged pull requests are expanded into their commits from GitHub (see rule 7 above). Teammates' squash commits, squash commits retitled without `(#N)`, and every squash commit when GitHub isn't read still count as one commit each. Agent-authored commits that were squashed away into a teammate's commit can't be matched to their pull request either.
- **Shallow clones** hold only recent history (a clone made with `--depth`, common in CI checkouts), so counts come out low; mergetape warns when it sees one. Run `git fetch --unshallow` first.
- **Claude Code deletes its logs after 30 days by default**, so most people's Claude Code sessions won't cover the year. mergetape warns when your logs start late. To keep more from now on, set `cleanupPeriodDays` in `~/.claude/settings.json`, for example `{ "cleanupPeriodDays": 400 }`. agentsview keeps its own archive, so if you use it you'll have the full year. The commit cards come from git co-author lines, which never expire.
- **Commits with no agent on record.** The summary prints when each agent log source starts (dates only) and what share of your commits with no agent on record predate all of them. When 20% or more do, a caveat says so, with the earliest date, and adds the Claude Code note above when those logs were read directly. With `--no-agents`, or no agent logs found, a caveat says agent work without a co-author line could not be credited. Otherwise, when 30% or more of your commits have no agent on record, a caveat lists the usual reasons: hand-written code, agent edits you committed yourself, tools that leave no log, or another machine (run `mergetape export` there and add `--sessions-file`). These lines hold only dates and percentages, so they show at every sharing level.
- "Hours with your agents" counts the time at least one top-level session was open (from first to last message); parallel sessions are not added up. "Total agent hours" does add them up. Subagent and automated sessions count only toward the "counting subagents" figures and the factory card, which counts every session: agentsview's subagents (a parent session, or marked as a subagent), Claude Code's sidechains in the transcripts it reads (each read as a session of its own; the `subagents` folders newer Claude Code versions write are not read yet), the Codex app's subagents, and Gemini CLI and Antigravity subagents. Every source reports both figures; only a sessions file written by hand and sessions found from commit links, which say nothing about subagents, leave the "counting subagents" ones out when they are all there is. A session with a single prompt is one of yours, from every source, unless it was started programmatically: a one-prompt Claude Code session with the `sdk-cli` entrypoint (`claude -p` or the Agent SDK) is a script's run, counted as automatic. `--auto-prompt <regex>` marks any other automation by its first prompt. Log files last changed before the year are not read. A session still open at midnight on New Year's Eve (UTC) counts only up to then: its later hours, prompts and models belong to the next year.
- **Claude cloud sessions found only from commit links** are a lower bound. Their hours run from the first linked commit to the last, so the time before the first commit is missing and a session with one commit adds no hours. They count in sessions, the agent mix, concurrency and hours, but not in prompts, models or band roles, which they can't tell. A caveat gives how many there are, and the summary's Sources line prints `commit-links: N`. With `--no-agents`, none are counted (the links still credit the commits).
- A prompt is a message you typed. Text the Codex app writes into the conversation itself (instructions, skills, and messages made only of tag blocks such as `<heartbeat>` or `<recommended_plugins>`) is not counted; a voice-mode handoff (`<realtime_delegation>`) is your spoken request and counts as one prompt. A Codex session started by another session (a `<codex_delegation>` handoff), or one holding only app-written messages (an automation's heartbeats), is not one of your own sessions; it counts only toward the "counting subagents" figures and the factory card. This holds for Codex sessions read from agentsview's archive too: their prompts and first prompt are recounted from its stored messages (the Sources line says so), not taken from agentsview's own counts. An archive without readable messages keeps agentsview's counts, with a caveat.

## Agents and models

Any agent or model gets credit; recognition lives in one table, [`src/agents.ts`](../src/agents.ts).

| Agent | Recognised by | Verified on a real repo |
|---|---|---|
| Claude | `noreply@anthropic.com`, or the name "Claude", "claude[bot]", "Claude Code" or a model name such as "Claude Opus 5.5"* | yes |
| Copilot | `Copilot@users.noreply.github.com`, or the name "Copilot"* | yes |
| Codex | `codex@openai.com`, `noreply@openai.com`, the names "Codex", "OpenAI Codex" or "… (Codex)" with any email, or the name "Codex CLI" or "Codex" with a version* | yes |
| Gemini | `gemini@google.com`, `gemini-code-assist[bot]`, the names "Gemini", "Gemini CLI" or "… (Gemini)" with any email, or a model name such as "Gemini 4 Neon"* | not yet |
| Antigravity | the name "Antigravity" or "… (Antigravity)" with any email, or a name starting "Antigravity"* | not yet |
| Jules | `google-labs-jules[bot]` | not yet |
| Cursor | `cursoragent@cursor.com`, or the name "Cursor Agent"* | not yet |
| Aider | `noreply@aider.chat`, a name ending "(aider)", or a name starting "aider"* | not yet |
| Devin | `devin-ai-integration[bot]` | not yet |
| Amp | `amp@ampcode.com`, or the name "Amp"* | not yet |
| OpenCode | an `opencode@` address, or the name "opencode"* | not yet |

\* A name alone only counts when the email is empty or a GitHub noreply address. For Claude, Codex and Gemini it must also be the agent's own name, its bot account, a product or a model name with a version: a person named "Claude Martin" is not an agent, under their own email or GitHub's private one. Rules you add with `--agent` match name or email without those guards.

Model names come from the co-author line: `Claude Opus 5.5 (1M context)` counts as `Claude Opus 5.5`, and Aider's `aider (ollama/llama3.3)` counts as `llama3.3`, so open-source and self-hosted models show up too.

The discography also reads the models your agent sessions used (agentsview's archive, Claude Code, Codex and Gemini CLI logs, and the `model` of `--sessions-file` lines), so models that never sign commits, such as Codex's, get a debut too. One function, `canonicalModel` in [`src/models.ts`](../src/models.ts), gives every spelling one name, so a trailer and a session id merge:

| Seen as | Named |
|---|---|
| `claude-opus-4-6`, `claude-opus-4-6-20260101`, `Claude Opus 4.6` | Claude Opus 4.6 |
| `claude-haiku-4-5-20251001` | Claude Haiku 4.5 |
| `gpt-6.1-sol`, `GPT-6.1 Sol` | GPT-6.1 Sol |
| `gpt-5.3-codex-spark` | GPT-5.3 Codex Spark |
| `Gemini 4 Neon (High)`, `gemini-4-neon-high` | Gemini 4 Neon |
| `z-ai/glm-5.2` | GLM-5.2 |
| `deepseek/deepseek-v4-flash-0731` | DeepSeek V4 Flash |

Placeholders (`<synthetic>`) and ids without a version (`codex-auto-review`) are not models. A model only sessions saw needs 5 uses in the year if it is a named public model, 20 for any other name (uses are messages, turns, or sessions where a source records one model per session), so one-off test calls stay off the card.

Named public models from every maker count at `minimal`: Claude, OpenAI (GPT, o-series, Codex), Gemini, and open models (GLM, DeepSeek, Qwen, Llama, Mistral, Kimi, Gemma). Any other model name is your own free text (a proxy, a fine-tune) and shows as "another model" until `standard`.

For an agent the table doesn't know, pass a rule:

```
npx github:ablorde4d/mergetape#v0.1.0 --agent 'Llama=^local-llama' --agent 'HouseBot=@agents\.example\.com$'
```

**Please send samples.** If your agent's commits look different from the table, open an issue or PR with a real `Co-authored-by` line or author (name and email), so the rule can be added or marked verified.

**Agent reviewers.** The reviews card searches your pull requests for reviews by these GitHub logins: `copilot-pull-request-reviewer` (Copilot), `chatgpt-codex-connector` (Codex), `claude` (Claude), `gemini-code-assist` (Gemini) and `cursor` (Cursor), across every repo your token can see. None is checked against real reviews yet. A login GitHub won't search is left off the card with a caveat.

## Contributing a connector

Each source is a connector in `src/connectors/` that returns events in one shared format ([`src/events.ts`](../src/events.ts)):

```ts
export type Connector = { id: string; collect(ctx: ConnectorContext): Promise<MergetapeEvent[]> };
```

A connector is optional and independent: it returns `[]` when its source isn't there, and reports anything odd through `ctx.caveat(text, detail)` rather than throwing. `text` is shown at every sharing level, so keep it generic; repository names, paths and error text go in `detail`, which only `full` shows. Tests use fixture files and temporary git repos; see `test/`.

```bash
npm install
npx vitest run
npx tsc --noEmit
```
