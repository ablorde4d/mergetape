# Reference

Full CLI options, outputs, deck rules, ticket import, musician archetypes and API-price spend calculations for [mergetape](../README.md). For privacy guarantees, data sources, commit-counting rules and caveats, see [How it works](how-it-works.md).

## Requirements

Node 20 or newer and `git`. Optional: a GitHub token (or the `gh` CLI, logged in), local logs from Claude Code, Codex, Gemini CLI, Antigravity or agentsview, and `ffmpeg` for the MP4.

Some logs need a newer Node. Reading agentsview's archive directly and reading Antigravity need Node 22.5 or newer (for its built-in SQLite reader); compressed Codex logs (`.jsonl.zst`, which the Codex app writes) need Node 22.15 or newer. On older Node, mergetape falls back to agentsview's slower `export` command, skips Antigravity without a caveat, and counts the Codex files it couldn't read in a caveat.

## CLI options

```
npx github:ablorde4d/mergetape#v0.1.0 [options]
```

| Flag | What it does | Default |
|---|---|---|
| `--year <n>` | Calendar year | this year |
| `--repo <path>` | Repository to read; repeat for several | the current folder, unless `--repos` is given |
| `--repos <dir>` | Also read every repository under this folder, four levels down, that has a commit of yours this year; one checkout per repository; repeatable | |
| `--name <display name>` | Name on your cards | `git config user.name` |
| `--email <addr>` | Another email that is you; repeatable | `git config user.email` |
| `--github-login <login>` | Your GitHub login; repeatable | the login of your GitHub token |
| `--share minimal\|standard\|full` | How much the outputs may show ([Sharing levels](how-it-works.md#sharing-levels)). Several, comma-separated, write one folder each ([below](#several-levels-in-one-run)) | `minimal` |
| `--cards default\|all\|<id,id>` | Which cards: the eleven marked ★ below, every card, or the ids you list | `default` |
| `--drop <id,id>` | Leave cards out of that set | none |
| `--opus-title "<text>"` | Your own name for the magnum-opus card, shown at `minimal` and `standard`; at `full` the ticket's real name from `--tickets` leads when there is one | |
| `--no-artists` | Name the musician card by archetype ("The Night Shift") instead of artist | |
| `--genre <name>` | The artwork, and the artists you can match: `hiphop` (or `hip-hop`, `rap`), `rnb` (or `r&b`, `soul`), `jazz`, `classical`, `rock` (or `punk`), `electronic` (or `edm`, `house`, `techno`), `metal` (or `heavy-metal`, `heavy`, `black-metal`, `death-metal`, `thrash`, `doom`), or `mixed` (or `pop`, `any` — black-label promo, artists from every genre) | `hiphop` |
| `--show-spend` | Add the studio-bill card: your agents' tokens at API list prices. Off unless you ask, at every level | |
| `--no-video` | Don't make the MP4. It is made whenever `ffmpeg` is installed; set `MERGETAPE_FFMPEG` to use a specific `ffmpeg` | |
| `--out <dir>` | Output folder | `./mergetape-<year>` |
| `--no-github` | Don't call the GitHub API | |
| `--no-agents` | Count no agent sessions at all: no local logs, agentsview, `--sessions-file`, `--codex-logs` or commit-link sessions, and no studio bill | |
| `--no-agentsview` | Don't read agentsview at all. The agents' own logs are read either way | |
| `--sessions-file <file>` | Also count the sessions in a JSON-lines file: a `mergetape export` file from another machine, or your own list; repeatable | |
| `--codex-logs <dir>` | Also read Codex logs copied from another machine; repeatable | |
| `--agent <Name=regex>` | Recognise another agent or model by co-author name or email; repeatable | |
| `--auto-prompt <regex>` | Count a session whose first prompt matches (case-insensitive, leading spaces ignored) as automatic: a script's, not yours, so it is left out of your own sessions, prompts and concurrency and counts on the factory card as automatic; repeatable | |
| `--tickets <file>` | Add the ticket cards from a Linear or Jira CSV export or a JSON-lines tickets file ([Tickets](#tickets---tickets)); repeatable | |
| `--tracker-name <name>` | Your name as your tracker shows it in the assignee column, when it isn't your `--name` or an `--email`; repeatable | |

## What you get

**The page.** Open `index.html` to play the deck. Like a Wrapped story it plays on its own: each card runs about five seconds (the cover and side breaks half that) while its segment in the top bar fills, big numbers count up and charts draw in. The artwork then keeps moving at that genre's tempo: records spin, speakers thump, neon glows. Charts keep their true height; light passes over them. Tap the middle of the screen or press space to pause, tap the left or right third to go back or skip, or use the arrow keys, Home and End. If your system asks for reduced motion, nothing moves or advances by itself and taps step through. Without JavaScript the cards stack into one long page.

**The PNGs.** Every card comes in two sizes in `cards/`: `<id>-square.png` (1080×1080) and `<id>-story.png` (1080×1920). Drop any card you don't want (`--drop <id>`) and run again. A run into the same folder removes card PNGs from earlier runs that it didn't produce.

**The MP4.** With `ffmpeg` installed (`brew install ffmpeg` or `apt install ffmpeg`), each run also writes `mergetape-<year>.mp4`: 1080×1920 H.264 at 30 fps, which phones, Instagram and TikTok play as is. It opens on the cover, then plays each card (and a divider before each side) the way the page does: about a second of counting up and drawing in, then a hold with the artwork still moving, roughly 3.5 seconds a card. The frames are drawn by the same renderer as the PNG cards, from the same cards, so the video shows nothing the cards don't. It is the slow part of a run: a few seconds a card, so a minute or two for the default eleven. Without `ffmpeg`, the summary says how to install it and everything else is written as usual; `--no-video` skips it. A run that makes no video removes the one an earlier run left in the folder.

**Fingerprints.** Every number on a card is computed by code and can be reproduced. Each card carries a fingerprint (`#3f9a1c2`): the first 7 hex characters of SHA-256 over the card's id and the values it shows, so a shared card can be checked against a rerun. It is not a commit id.

## Many repos (`--repos`)

Point mergetape at the folder your checkouts live in and it finds the repositories itself:

```bash
npx github:ablorde4d/mergetape#v0.1.0 --repos ~/code
```

It looks four folders down for git repositories, worktrees included, skipping `node_modules`, `vendor`, `dist`, `build` and hidden folders. It keeps those with a commit by one of your names, emails or GitHub logins this year (on any branch) and reads each repository once: checkouts with the same `origin` remote, or worktrees of one repository, count as one. Of several clones of one remote, the one whose default branch is furthest along is read, so a clone you never fetched again doesn't stand in for the repository. You are the same person in every repository: your git identity where you run mergetape, plus any `--email`, plus the name and email git is configured with in each repository read (a personal email set in one repo only, say). `--repo` paths are always read and can be mixed in. A commit found in two repositories still counts once. The summary prints one line, such as `repos: 12 with your commits in 1 folder (40 scanned)`, naming the folder only at `full`; the hero card adds "across 12 repos" at every level, while private repository names wait for `standard`.

## Sessions from another machine (`mergetape export`)

Agent sessions live on the machine that ran them. To count a laptop's sessions on the machine where you run mergetape, run `export` on the laptop and carry the file over:

```bash
# on the laptop
npx github:ablorde4d/mergetape#v0.1.0 export --out ~/mergetape-sessions-laptop.jsonl
# on the machine you run mergetape on
npx github:ablorde4d/mergetape#v0.1.0 --repo ~/code/example-app --sessions-file ~/mergetape-sessions-laptop.jsonl
```

`export` reads the same sources as a run (agentsview, Claude Code, Codex, Gemini CLI, Antigravity) and writes one JSON line per session. It needs no git repo. The file holds no prompt text, branch names, folder paths, hostnames or commit messages. Each line has:

- the session's times, agent, model and prompt count;
- each model it used, with the day it first did and how many messages or turns used it (for the model debuts);
- the last part of its project folder, and whether it was top-level;
- who started it (`launchedBy`: `you`, `agent` or `auto`), when the source says;
- the plan, build, fix, review or test classes of its first prompt, and the ticket keys found in its branch name;
- the first 16 hex characters of a SHA-256 hash of each commit message it ran, and the short commit IDs your agents' git commands printed (the `1a2b3c4` in git's `[main 1a2b3c4]` line).

Commits are credited by comparing those hashes and IDs, so an exported session credits a commit just as the local logs would. Sessions in two files with the same agent and id count once, as the more complete copy (the later end, then more prompts).

Three things to know before you send the file anywhere. Each session's project folder name is in it, and that is usually the repo name. Ticket keys are found in branch names in any case, so a branch like `fix-login-2` puts `LOGIN-2` in the file; a run only uses a key that some commit subject also names. And a hash of a short, common commit message (`fix tests`) can be guessed. Read the file first. Scanning the agentsview archive for every session's commit commands can take a minute or two on a big archive.

| Flag | What it does | Default |
|---|---|---|
| `--year <n>` | Calendar year | this year |
| `--out <file>` | File to write | `./mergetape-sessions-<year>.jsonl` |
| `--no-agentsview` | Don't read agentsview at all. The agents' own logs are read either way | |
| `--codex-logs <dir>` | Also read Codex logs copied from yet another machine; repeatable | |
| `--auto-prompt <regex>` | Mark a session whose first prompt matches as automatic in the file; repeatable | |

Copying `~/.codex/sessions` over and passing it with `--codex-logs` still works too, but those logs hold your prompts in full.

## Several levels in one run

`--share minimal,standard` (any two or three of `minimal`, `standard` and `full`, in any order) reads every source and works out the numbers once, then filters, builds and renders each level on its own: its own page, PNG cards and MP4 in `<out>/<level>/`, nothing at the top of `--out`. The reading (git, GitHub, agent logs) is what it saves; rendering, the MP4 above all, still happens once per level. Each folder holds exactly what a one-level run at that level would write, and the flags that pick and name cards (`--cards`, `--drop`, `--opus-title`, `--genre`, `--show-spend`) apply to every level. The terminal prints one summary at the strictest level listed, then the folder written for each level.

```
$ npx github:ablorde4d/mergetape#v0.1.0 --share minimal,standard --out ~/mergetape-2026
…
Sharing levels: minimal, standard (this summary follows minimal)
Wrote one folder per level, each with index.html and PNG cards in cards/: minimal /home/ada/mergetape-2026/minimal · standard /home/ada/mergetape-2026/standard
```

Each level folder removes card PNGs and an MP4 that it didn't make this time, as a one-level folder does. A run with several levels also removes the page, card PNGs and MP4 an earlier one-level run left at the top of `--out`, so the folder never holds a deck at a level you didn't ask for; level folders it doesn't write, and every other file, stay. A one-level run into a folder with level folders leaves them alone.

## The deck

Side A is you, side B is the band (your agents), then the bonus tracks. ★ = shown by default. "Level" is the lowest sharing level at which the card can appear; a card with no data is left out.

| id | Card | From | Rule | Level |
|---|---|---|---|---|
| `hero` ★ | The single | git | your counted commits, "one every N minutes" over the year so far, and the share made with agents | minimal |
| `credits` ★ | The credits | git | agents credited on your commits, each with its share | minimal (your `--agent` names from standard) |
| `biggest-day` ★ | Your hit single | git | the local date with the most commits; ties go to the earliest | minimal |
| `golden-hour` | When you peak | git | the local hour with the most commits you wrote yourself (an agent's own commits are left out) | minimal |
| `night-owl` ★ | After hours | git | commits you wrote yourself (not an agent's own) between midnight and 5 AM local time, and their share of all your counted commits | minimal |
| `streak` | Longest streak | git | longest run of days with a commit, plus a week-by-week grid (53 columns) in five shades | minimal |
| `genre` | Your genre | git | share of commits per conventional-commit prefix (`feat`, `fix`, `test` …; see below); left out when over half have none. Footer: top language | minimal |
| `areas` | Where you lived | git | top-level folders by commits | standard |
| `projects` | Your albums | git (+ GitHub, `--tickets`) | where your year went: your top 5 repos, ticket projects or folders by your commits, each with its months, lead agent and share of commits (see below) | minimal, private names hidden |
| `lines` | Lines on the record | git or GitHub | lines written and deleted (see below) | minimal |
| `opening-closing` | Opening & closing track | git | your first and last commits: date and time; commit subjects only at full | minimal (subjects: full) |
| `remixes` | Remixes | git | commits whose subject starts `Revert ` or `revert:` | minimal |
| `b-sides` | B-sides | GitHub | your pull requests in the repos read, created in the year and closed without merging | minimal |
| `tickets` | Tickets shipped | `--tickets` | your tickets completed in the year (not canceled, won't-do or duplicate), and the share named by an agent-assisted commit of yours or an agent session's branch | minimal (project names: standard) |
| `cycle` | From ticket to done | `--tickets` | median days from started to completed, or from created when a ticket has no start date | minimal |
| `bug-feature` | Bugs vs. features | `--tickets` | completed tickets labeled or typed bug, defect or incident, against feature, story or enhancement | minimal |
| `reviews` | Reviews | GitHub | pull requests created in the year that you reviewed and didn't open, and how many of yours each agent reviewer reviewed, across every repo your token can see (see below) | minimal |
| `orchestra` ★ | Most agents at once | sessions | most top-level sessions open at once, and the same counting subagents and automated sessions | minimal |
| `hours-with` | Hours with your agents | sessions | hours with at least one top-level session open (overlaps counted once) | minimal |
| `studio-time` ★ | Total agent hours | sessions | every top-level session's duration added up, as years of round-the-clock work (hours ÷ 8,766), plus the total with subagents | minimal |
| `factory` | The factory | sessions | the share of your agent hours, subagents included, in sessions you didn't start, and the prompts you typed against those your agents sent ([below](#who-started-each-session-factory)) | minimal |
| `discography` | Models released on your record | git, agent sessions | every model's first commit or session of the year, coloured by maker, with the newest listed (see below) | minimal |
| `prompts` | Prompts sent | agentsview / logs | prompts you sent in top-level sessions, and per day | minimal |
| `band-roles` ★ | How you use each agent | agentsview / logs | per agent with 10+ sessions whose first prompt is known: typical session length and prompts, and the share of first prompts that read as plan, build, fix, review or test (see below) | minimal (agents outside the built-in list: standard) |
| `spend` | Studio bill at API prices | token usage × price list | see below. Only with `--show-spend` | any, opt-in |
| `magnum-opus` ★ | Your magnum opus | git + sessions | the ticket key with the most commits + 10 × sessions: its commits, sessions and weeks (see below) | minimal, untitled; key and project from standard; ticket title at full |
| `musician` ★ | The musician you're most like | your stats | the artist and archetype you match, and two runners-up (see below) | minimal |
| `liner-sheet` ★ | The liner sheet | your stats | the year's main numbers on one image | minimal |
| `back-cover` ★ | The tracklist | the cards shown | up to 8 highlights, as numbered tracks | minimal |

Every session counts for at most 12 hours, on every card, so a session resumed days later doesn't count as days.

<details>
<summary>How the longer card rules work</summary>

- **Your albums (`projects`)** takes one source: your repos when you read two or more and none holds 90% of your commits; else the projects of tickets your commits name (`--tickets`; two or more when they'd replace a by-repo view); else your repos; else the repo's top-level folders. The headline is how many albums. Each row shows the name (cut short with … when long), its first and last month, the agent credited most and (for repos and ticket projects) its share of your commits. At `minimal`, see [Repo names on the albums card](how-it-works.md#sharing-levels).
- **Your genre** knows eleven prefixes: `feat`, `fix`, `test`, `docs`, `refactor`, `perf`, `chore`, `ci`, `build`, `style` and `revert`. Any other subject counts as "other".
- **Reviews** are GitHub search counts, exact past 1,000, so they include repos you didn't pass to mergetape. The agent reviewers are listed under [Agents and models](how-it-works.md#agents-and-models). Skipped with `--no-github`.
- **The factory** counts every session, subagents included. See [Who started each session](#who-started-each-session-factory).
- **Models released on your record (`discography`)** colours and counts models by maker (Claude, OpenAI, Google, open models, other). A model only sessions used needs 5 uses (messages or turns) if it is a named public model (Claude, OpenAI, Gemini, open models), 20 for any other name; one that signed a commit always counts. With agentsview, it takes one extra read of its messages, made only when this card is shown.
- **How you use each agent (`band-roles`)** leaves out sessions with no first prompt. Agents with fewer than 10 such sessions are named in small print ("Antigravity (8 sessions)") on the story card. Antigravity's first prompt is its conversation title and preview. Only percentages and labels leave the stats; prompt text never does.
- **Your magnum opus** leaves out one-prompt sessions. Ticket keys come from commit subjects (uppercase keys such as `EX-123`) and session branches (any case). At `minimal` without a title, the commit count is the headline; your `--opus-title` takes its place below `full`; at `full`, the ticket's title from `--tickets` leads.

</details>

### Who started each session (`factory`)

Each session is one of four kinds, taken only from what its source records; nothing is guessed:

- **by you**: a top-level session whose source has the first prompt you typed, and no sign below. Antigravity's conversation title and preview stand in for its first prompt.
- **spawned by your agents**: Claude Code sidechains (subagents); agentsview sessions with a parent session or marked as a subagent; Codex sessions handed off by another (`<codex_delegation>`), with a parent thread, or that the Codex app marks as a subagent (its reviewer included).
- **automatic (schedules and hooks)**: agentsview sessions marked automated (such as code reviews a git hook starts after each commit); one-prompt Claude Code sessions started programmatically (`claude -p` or the Agent SDK, which Claude Code and agentsview record as the `sdk-cli` entrypoint), from either source; sessions whose first prompt matches an `--auto-prompt` pattern; Codex sessions whose first prompt starts `Automation:`, `codex exec` runs with no parent, and sessions with only app-written messages (an automation's heartbeats).
- **unknown**: the source doesn't say. That covers sessions found from commit links; Gemini CLI and Antigravity subagents (those readers mark a session as a subagent but record nothing about who launched it); top-level sessions with no typed first prompt; Codex sessions whose messages agentsview didn't let mergetape recount; and sessions-file lines without `launchedBy`.

Codex sessions in agentsview's archive are recounted from its stored messages with the same handoff, `Automation:` and app-written-message rules as Codex's own logs. The parent thread, the Codex app's subagent mark and `codex exec` are only in Codex's own logs; for archived sessions, agentsview's own parent, subagent and automated marks stand in for them.

A sessions file can say who started each session with `"launchedBy": "you"`, `"agent"` or `"auto"`; any other value counts as unknown. `mergetape export` writes this field whenever the source says. When copies of one session from different sources are merged, a known kind beats unknown, and spawned or automatic beats "by you". (A Claude Code or Codex log's copy of a session agentsview already holds is dropped before that, so agentsview's kind stands.) The card is hidden when every session is unknown.

### Tickets (`--tickets`)

Export your issues from Linear or Jira as CSV and pass the file; nothing talks to the tracker, and no token is needed. Columns are found by header name, ignoring case:

| Field | Headers it looks for |
|---|---|
| key (required) | `Issue key`, `Key`, `Identifier`, `ID` |
| completed (required) | `Completed`, `Completed At`, `Resolved`, `Resolution Date`, `Done` |
| title | `Title`, `Summary` |
| status, resolution | `Status`; `Resolution` |
| labels and type | every `Labels`, `Label`, `Issue Type` or `Type` column (Jira repeats `Labels` once per label) |
| assignee | `Assignee` |
| created, started | `Created`, `Created At`; `Started`, `Started At` |
| project | `Project`, `Project name`, `Team` |

These header names are not yet checked against real Linear or Jira exports: Linear documents its CSV only inside the app, and Jira's columns vary by site. If a file has no key or completion column, mergetape stops and lists the headers it found. Dates may be ISO 8601 (`2026-11-03`, `2026-11-03T14:05:00Z`, `2026-11-03 14:05`) or Jira's `03/Nov/26 2:05 PM`. A date in any other form is counted in a caveat and left out, never guessed; a ticket counts in the year its completion date names.

**JSON lines.** Any tracker works through a neutral file with one ticket per line, read when the name ends in `.jsonl` or `.ndjson` or the first line starts with `{`:

```json
{"key": "EX-12", "title": "Settings page", "status": "Done", "type": "Story", "labels": ["ui"], "assignee": "ada@example.com", "createdAt": "2026-11-01", "startedAt": "2026-11-02T09:00:00Z", "completedAt": "2026-11-05T17:30:00Z", "project": "Web"}
```

`key` is required; everything else is optional. A ticket with no `completedAt` is still open: it can name your magnum opus (which then says "still in progress") but never counts as shipped. Dates are ISO 8601, and `labels` is a list or a comma-separated string. A coding agent can write this file from whatever tracker it can reach (an MCP server, the `jira` or `linear` CLI, or a tracker's API), so mergetape needs no tracker code.

**Yours** means the assignee is your `--name`, any `--email`, or a `--tracker-name`, ignoring case. A file with no assignee column (or a JSON line with no `assignee`) is taken to hold only your tickets, and the summary says how many were counted that way. A ticket whose status or resolution says canceled, won't do, duplicate, declined, invalid, obsolete or rejected isn't counted as shipped.

### The musician you're most like

An ordered rule table of 31 archetypes in [`src/musicians.ts`](../src/musicians.ts) (with 31 distinct artists per genre in [`src/genres.ts`](../src/genres.ts), plus genre-fitting archetype names where needed). Each rule scores how far past its threshold you are on a smooth log₂ curve (`1 + log₂(value ÷ threshold)`, capped at 4 for 8× threshold, plus a small +0.25 bonus for two-condition rules); the highest wins, an exact tie goes to the earlier (rarer) rule, and the next two styles your year also matched appear as **runners-up** with their relative `% match`. Every input is a count, share or duration, and none depends on which cards you show: the same year gives the same match.

| Order | Artist in `mixed` | Archetype | When |
|---|---|---|---|
| 1 | Beyoncé | The Surprise Drop | biggest day ≥ 10 × your average commits per active day |
| 2 | Brian Eno | The Ambient Producer | median top-level session ≥ 180 min and median prompts ≤ 6 |
| 3 | The Notorious B.I.G. | The One-Take | ≥ 50 sessions, median ≤ 15 min and ≤ 3 prompts |
| 4 | Max Martin | The Hit Factory | ≥ 20 known-launcher agent hours, ≥ 30% spawned or automated |
| 5 | Paganini | The Virtuoso | `perf` is ≥ 8% of your prefixed commits (≥ 20 prefixed) |
| 6 | Pink Floyd | The Concept Album | magnum opus spans ≥ 12 weeks, ≥ 50 commits and ≥ 10% of your commits |
| 7 | Gucci Mane | The Mixtape Machine *(genre-tuned)* | ≥ 50 tickets shipped with median ≤ 1 day to done |
| 8 | David Bowie | The Chameleon | ≥ 8 distinct recognised models in co-author lines, or ≥ 3 agents with ≥ 10 sessions each |
| 9 | Hans Zimmer | The Arranger | `plan` is ≥ 30% of classified first prompts (≥ 20 classified sessions) |
| 10 | Stevie Wonder | The Multi-Instrumentalist | ≥ 50 commits and ≥ 5 languages each holding ≥ 5% share |
| 11 | Grateful Dead | The Touring Act | ≥ 8 repos and no single repo holds half your commits |
| 12 | Steely Dan | The Perfectionist | `test` is ≥ 25% of your prefixed commits |
| 13 | Ramones | The Three-Chord Punk *(genre-tuned)* | ≥ 40 commits per active day on average |
| 14 | B.B. King | The Marathon Runner | longest unbroken streak ≥ 90 days |
| 15 | Queen | The Encore | ≥ 50 commits, at least Q4, and ≥ 55% of commits in Oct–Dec |
| 16 | Ed Sheeran | The Loop Pedal | median prompts per top-level session ≥ 15 |
| 17 | Bob Dylan | The Songwriter | `docs` is ≥ 15% of your prefixed commits |
| 18 | Radiohead | The Vault Keeper | ≥ 30 unmerged closed pull requests |
| 19 | Questlove | The Mastering Engineer | ≥ 100 pull requests reviewed |
| 20 | DJ Premier | The Remixer | ≥ 15 reverts, or ≥ 2% revert rate over ≥ 200 commits |
| 21 | The Roots | The House Band | `chore` + `ci` + `build` ≥ 30% of prefixed commits (≥ 20 prefixed) |
| 22 | The Beatles | The Hit Machine | `feat` ≥ 55% of prefixed commits (≥ 20 prefixed) |
| 23 | Outkast | The Loyal Collaborator | ≥ 100 commits, ≥ 70% with agents, ≥ 90% with one agent |
| 24 | Bill Withers | The Early Bird | ≥ 25% of own commits between 5 AM and 9 AM |
| 25 | Bruce Springsteen | The Weekend Warrior | ≥ 35% of your commits on a Saturday or Sunday |
| 26 | Daft Punk | The Human-Robot Duo | ≥ 60% of your commits made with or by your agents |
| 27 | Quincy Jones | The Conductor | ≥ 10 agents at once |
| 28 | Prince | The One-Person Band | ≥ 2,000 commits, ≥ 70% of them solo |
| 29 | Taylor Swift | The Re-recorder | `fix` + `refactor` + `revert` are half your commits or more |
| 30 | The Weeknd | The Night Shift | a quarter of your commits between midnight and 5 AM |
| 31 | Dolly Parton | The Steady Hand | commits on ≥ 80% of the days so far |
| — | — | The Session Musician | everyone else |

New rules and better lines are welcome.

### Lines of code

Repositories with file history: `git log --numstat` over your counted commits. Blob-less clones (a partial clone made with `git clone --filter=blob:none`, which leaves old file contents on the server; mergetape spots one by its `remote.origin.promisor` setting): the files of your pull requests merged in the year, from GitHub (searched a month at a time, 4 queries at once; files past the first 100 of a very large pull request are left out, with a caveat). Without either, the card is skipped. Lock files, `vendor/`, `node_modules/`, `dist/`, `build/`, minified files, snapshots, SVGs, source maps and generated files don't count; the list is `EXCLUDED_PATHS` in [`src/lines.ts`](../src/lines.ts). Line counts run alongside everything else and are timed on their own in the summary.

### Spend at API list prices (`--show-spend`)

"At API list prices, your band's studio time would have cost $X. Caching saved $Y." Tokens per model come from agentsview's usage cache (`~/.agentsview/usage-cache-v*.db`, read-only), or else from Claude Code's per-message usage and Codex's token totals, which only cover what the logs still hold (a caveat says from when). Prices are in [`src/pricing.json`](../src/pricing.json), per million tokens: input, output, 5-minute and 1-hour cache writes, and cache reads.

- Sources, all as of 2026-12-04: Anthropic <https://platform.claude.com/docs/en/about-claude/pricing>, OpenAI <https://developers.openai.com/api/docs/pricing> and Google <https://aistudio.google.com/docs/pricing>.
- Models with a long-prompt rate are priced per request at the long rate once the prompt passes the model's own threshold.
- Codex sessions are read from the same rollout files as the session cards, `.zst` included. A session spread over several files (resumed or copied) counts once: repeated token counters are not added twice. Each turn is priced at the model in force for that turn, at the long-prompt rate only when that turn's prompt passes the threshold.
- OpenAI and Google list no cache-write price, so cache writes for their models are priced at the input rate. Models not in the list count as unpriced: the card says "excludes N unpriced models". Prices are never guessed.
- "Caching saved" is what your cache reads would have cost at the input price, minus what they cost at the cache-read price.

This is a what-if at list prices, not your bill: subscriptions, discounts and batch pricing aren't modelled.
