<div align="center">

# mergetape

### Your year in code, feat. your agents.

**A year-in-review for engineers who ship with AI: like Spotify Wrapped, where every card is an album cover.**
One command reads your local git history and AI coding sessions (Claude Code, Codex, Gemini CLI and more)
and makes an animated story you can tap through, shareable PNG stat cards and an MP4 for Stories and Reels. It runs locally, uploads nothing, and
by default leaves out private repo names, file paths, ticket IDs and prompts.

[![MIT license](https://img.shields.io/badge/license-MIT-c0502e)](LICENSE)
![Node 20+](https://img.shields.io/badge/node-%E2%89%A520-241c14)
![Runs locally](https://img.shields.io/badge/runs-locally-4f7a3a)

</div>

**Run it yourself:**

```bash
npx github:ablorde4d/mergetape
```

Run it inside any git repo (Node 20 or newer), or repeat `--repo <path>` to combine repos. The first run
downloads and builds mergetape from this repo in about 15 seconds; later runs start from npm's cache. Keep
the `github:` prefix: mergetape isn't on npm, so a package named `mergetape` there isn't this one.

Everything lands in `mergetape-2026/`. Open `index.html` for the animated deck, grab the PNGs from
`cards/`, or post `mergetape-2026.mp4` as a story (made when `ffmpeg` is installed). See
[What you get](#what-you-get).

**Or ask your coding agent.** Install the [agent skill](#use-it-from-your-coding-agent) (Claude Code, Codex,
Gemini CLI, Copilot CLI) and say "make my mergetape". It discovers your emails, repos and agent logs, asks
one short set of setup questions with smart defaults, runs the CLI, checks the cards for gaps and drafts a
post for you to review.

<div align="center">

<img src="docs/examples/hero-square.png" alt="The Single: 15,400 commits, one every 34 minutes, 75% of them feat. your agents" width="260">
<img src="docs/examples/golden-hour-square.png" alt="When You Peak: 10 PM, on a radio whose bars are your commits by hour" width="260">
<img src="docs/examples/musician-square.png" alt="Most Like: T-Pain, the Human-Robot Duo, with Dr. Dre and Kid Cudi as runners-up" width="260">
<br>
<img src="docs/examples/orchestra-square.png" alt="Most Agents at Once: 9, and a peak of 31 with subagents, as channels on a mixing desk" width="260">
<img src="docs/examples/streak-square.png" alt="Longest Streak: 42 days in a row, over a year of daily tiles" width="260">
<img src="docs/examples/liner-sheet-square.png" alt="Block Party: the whole year on one flyer, in eight numbers" width="260">

<sub>Sample cards from a made-up year, at the default `minimal` sharing level: no private repo names, paths, ticket IDs or prompts.</sub>

</div>

## Private by default

- **Runs locally; nothing is uploaded.** No account, no telemetry, and nothing written outside the output
  folder. Ticket cards come from a file you export from your tracker; mergetape never asks a tracker for
  anything.
- **The only network calls are read-only GitHub queries.** Each one sends repository owners and names,
  commit IDs, pull request numbers or your GitHub login; never your code, commit messages, session logs or
  prompts. Pass `--no-github` for none at all. With a GitHub token, mergetape may:
  - **look up your login** when something below needs it and you didn't pass `--github-login`;
  - **expand your squash-merged pull requests:** your own commits on the default branch whose subject
    ends in `(#N)` are looked up as pull request #N and replaced by the commits inside it
    (see [How commits are counted](#how-commits-are-counted));
  - **find the pull request each agent-authored commit landed in**, and who opened it, when some commit
    was written by an agent and has no owner yet;
  - **count your unmerged closed pull requests** in the repos read and **your reviews** across all of
    GitHub, for the musician match and for their own cards (B-sides, reviews);
  - for cards outside the default ones, only when shown: **read merged pull requests' files** for the
    lines card on blob-less clones (partial clones that leave old file contents on GitHub; see
    [Lines of code](#lines-of-code)), and **ask whether each repo is public** (albums).
- **Safe to share by default (`--share minimal`).** Cards show counts, dates, languages, your display name
  and recognized agent and model names. They never show private repo names, folder paths, commit subjects, branch
  names, ticket IDs, emails, pull request titles, teammates or prompts. Opt into more with
  `--share standard` or `--share full`.
- **Enforced before anything renders, terminal included.** The cards only ever receive the stats your
  sharing level allows. At `minimal` and `standard`, the terminal summary leaves out repo names, emails and
  raw error details, and the only path it prints is the output folder: relative to the folder you ran
  in, or in full when `--out` points outside it. Check that line before you paste the summary.
- **Spend is opt-in.** The studio-bill card stays off at every level unless you pass `--show-spend`.

## Your year, as an album

★ marks the eleven cards in the default deck. The others need `--cards all`, or name them with `--cards`.

**Side A: you**

- ★ **The single:** total commits, your average pace, and the share made with agents.
- ★ **The credits:** you, `feat.` every agent that co-wrote commits with you.
- ★ **Your hit single** and ★ **after hours:** your busiest day, and the commits you wrote between
  midnight and 5 AM.
- **Longest streak & genre:** your longest run of days with a commit, over a tile for every day of the year, plus your mix
  of commit types. Many teams start each commit subject with a conventional-commit prefix (`feat:`,
  `fix:`, `test:` and so on); the genre card counts those.
- **Plus:** your peak hour, lines added and deleted, your first and last commits of the year, where your
  year went (repos or projects), your top folders, **Remixes** (reverts), **B-sides** (pull requests closed
  without merging), reviews, and three ticket cards with `--tickets`.

**Side B: the band**

- ★ **Most agents at once:** peak concurrent sessions, with and without subagents.
- ★ **Total agent hours:** your sessions' lengths added up, parallel ones included.
- ★ **How you use each agent:** each agent's share of plan, build, fix, review and test work, worked out
  locally from your first prompts. Prompt text never leaves your machine.
- **The factory:** how much of your agent time ran in sessions you didn't start: ones your agents
  spawned, or ones schedules and hooks started.
- **Models released on your record:** every model that debuted on your record this year, one record
  each, coloured by maker. They come from agent sessions and from commit trailers: the `Key: value` lines
  at the end of a commit message, such as `Co-authored-by: Claude <noreply@anthropic.com>`.
- **Plus:** prompts sent, hours with at least one agent open, and an opt-in **studio bill**
  (`--show-spend`): your token usage at API list prices.

**Bonus tracks** (all four are in the default deck)

- ★ **Your magnum opus:** the ticket or initiative with the most commits and agent sessions. The ticket key
  is hidden at `minimal`; name it yourself with `--opus-title`. At `full`, the ticket's real name (from
  `--tickets`) leads instead.
- ★ **The musician you're most like:** matched on how you work, with two runners-up (see below).
- ★ **The liner sheet ("Block Party"):** your whole year on one flyer, in up to eight numbers, for when you post
  a single image. Cards you `--drop` are left off it.
- ★ **The tracklist:** a back cover with up to eight highlights.

There are 29 cards. You get up to 11 by default. `--cards all` gives up to 25, or 24 at `minimal`,
where the top-folders card is hidden. `--tickets` adds three ticket cards to that, and `--show-spend` adds
the studio bill (to the default eleven as well). Cards with no data are skipped. Each comes as a 1080×1080
square for feeds and a 1080×1920 vertical image for stories.

## Which musician are you?

Thirty-one archetypes, matched by a fixed rule table: no AI model, just your numbers. Run 10 or more agents
at once and you're **The Conductor**. Hold an unbroken 90-day streak? **The Marathon Runner**. Let agents
and schedules run 30% of your hours without you typing a word? **The Hit Factory**.

`--genre` picks the **artists** you can match and the **artwork**. In every genre, hip-hop by default, every card
is its own album cover, drawn from your numbers: speakers, cassettes and graffiti; roses, gold chains and a city at
night; flat color blocks and slab type, like a 1950s record sleeve; a photocopied gig flyer with cut-out letters; an
engraved concert program; a techno poster with its title up the side; a xeroxed black-metal demo flyer, with a
blackletter logo over a row of thorns; or, for `--genre mixed`, a black-label promo
pressing with red rubber stamps, typed labels and paint-marker notes (matching artists from every genre). Pass `--no-artists` for archetypes only. Artists are
named for fun, with no images or logos; nothing here implies that any artist knows of or endorses mergetape.

| `--genre` | Artwork | The Conductor | The Marathon Runner | The Hit Factory |
|---|---|---|---|---|
| `hiphop` (default) | An album cover for every card | Dr. Dre | Nipsey Hussle | Metro Boomin |
| `rnb` | An album cover for every card | Quincy Jones | James Brown | Berry Gordy |
| `jazz` | An album cover for every card | Duke Ellington | Keith Jarrett | Rudy Van Gelder |
| `classical` | An album cover for every card | Leonard Bernstein | Beethoven | Vivaldi |
| `rock` | An album cover for every card | George Martin | Tom Petty | Trent Reznor |
| `electronic` | An album cover for every card | Jean-Michel Jarre | Carl Cox | Skrillex |
| `metal` | An album cover for every card | Septicflesh | Motörhead | Meshuggah |
| `mixed` | An album cover for every card (black-label promo) | Quincy Jones | B.B. King | Max Martin |

<div align="center">

<img src="docs/examples/rnb-hero-square.png" alt="The Single in R&B: 15,400 commits, with a long-stemmed rose for each month" width="260">
<img src="docs/examples/rnb-streak-square.png" alt="Longest Streak in R&B: 42 days in a row, as a gold chain of 42 links" width="260">
<img src="docs/examples/rnb-hours-with-square.png" alt="Quality Time: hours with an agent open, on a gold watch filled for the average day" width="260">

<br>
<img src="docs/examples/jazz-hero-square.png" alt="The Single in jazz: 15,400 commits, with a note for each month on a stave" width="260">
<img src="docs/examples/jazz-golden-hour-square.png" alt="On the Hour: 10 PM on a record, with a ray for every hour of the day" width="260">
<img src="docs/examples/jazz-orchestra-square.png" alt="The Big Band: 9 agents at once as filled circles, and open ones up to the peak with subagents" width="260">

<br>
<img src="docs/examples/rock-hero-square.png" alt="The Single in rock: 15,400 commits in cut-out letters, over a peak for each month" width="260">
<img src="docs/examples/rock-hours-with-square.png" alt="This One Goes to 24: an amp dial turned to the hours of the average day" width="260">
<img src="docs/examples/rock-streak-square.png" alt="No Days Off: 42 days in a row, counted in marker pen in fives" width="260">
<br>
<img src="docs/examples/classical-hero-square.png" alt="Overture: 15,400 commits, over an organ with a pipe for each month" width="260">
<img src="docs/examples/classical-orchestra-square.png" alt="Tutti: 9 agents at once as gold chairs in an orchestra, and open ones up to the peak with subagents" width="260">
<img src="docs/examples/classical-hours-with-square.png" alt="The Palace Lights: 24 windows, lit for the hours of the average day" width="260">
<br>
<img src="docs/examples/electronic-hero-square.png" alt="The Signal: 15,400 commits, under a level meter for each month" width="260">
<img src="docs/examples/electronic-night-owl-square.png" alt="Afterhours: 900 commits after midnight, with a pulse for every hour of the day" width="260">
<img src="docs/examples/electronic-hours-with-square.png" alt="Uptime: 24 segments, lit for the hours of the average day" width="260">
<br>
<img src="docs/examples/metal-hero-square.png" alt="The Onslaught: 15,400 commits, under a spire for each month" width="260">
<img src="docs/examples/metal-biggest-day-square.png" alt="Blood Moon: the biggest day, with a fang for each day of its week" width="260">
<img src="docs/examples/metal-musician-square.png" alt="Most Like: the musician match, set as a blackletter band logo" width="260">
<br>
<img src="docs/examples/mixed-hero-square.png" alt="The Single in mixed: 15,400 commits on a black-label promo sleeve, with a bar for each month" width="260">
<img src="docs/examples/mixed-genre-square.png" alt="Commit mix: commit kinds across a mix stripe with a sliding crossfader" width="260">
<img src="docs/examples/mixed-orchestra-square.png" alt="Most agents at once: tally marks on a dark ruled session pad" width="260">

<sub>The same made-up year with `--genre rnb`, `jazz`, `rock`, `classical`, `electronic`, `metal` and `mixed`, one to a row.</sub>

</div>

## Every agent gets a credit

- **Commit credits:** Claude, Codex (CLI, app and cloud), Gemini, Antigravity, Copilot, Cursor, Aider,
  Jules, Devin, Amp and OpenCode, plus any agent or model you add with `--agent`.
- **Session logs** (hours, concurrency, roles): Claude Code, Codex, Gemini CLI and Antigravity directly, any
  agent archived in [agentsview](https://github.com/kenn-io/agentsview) (an open-source tool that keeps
  your agents' sessions in one local archive), another machine's sessions with
  `mergetape export`, or your own list with `--sessions-file`. Claude cloud sessions (Claude Code on the
  web) are also found from the `Claude-Session:` links in your own commits.

A named credit needs evidence: a `Co-authored-by` line, a Claude cloud session link, an agent's cloud
branch, an agent-authored commit in a pull request you opened, or the commit in one agent's session log (the commit ID git printed, or the
`git commit` command it ran). An open session on
its own never earns a named credit; it counts only as "an agent". So agents that don't sign their commits
still get credit when the logs prove it, and idle agents get none.

A commit with **no agent on record** has none of that evidence: no co-author line, no Claude cloud session
link, no agent branch, no
agent session that printed its commit ID, and no agent session open when it was made. It may be hand-written, or an agent's edit you committed yourself
with its co-author line turned off, or work from a tool that leaves no log (editor autocomplete) or from
another machine. The summary and caveats say which is likely (see [Caveats](#caveats)).

## Use it from your coding agent

The CLI does all the math; the bundled skill ([`skills/mergetape/SKILL.md`](skills/mergetape/SKILL.md))
handles setup, sanity checks and your sharing draft. Install it in `~/.claude/skills/` for Claude Code or
`~/.agents/skills/` for agents that read that folder (Codex, Gemini CLI, Copilot CLI):

```bash
git clone --depth 1 https://github.com/ablorde4d/mergetape /tmp/mergetape
cp -r /tmp/mergetape/skills/mergetape ~/.claude/skills/   # Claude Code
cp -r /tmp/mergetape/skills/mergetape ~/.agents/skills/   # agents that read ~/.agents/skills (Codex, Gemini CLI, Copilot CLI)
```

Open a session in your repo and say "make my mergetape" (or ask for your coding year in review). The skill:

1. **Discovers your setup:** inspects git config, GitHub login, whether the repo is a shallow clone (one with only recent history), local agent logs (including Antigravity), `ffmpeg`, any available Linear/Jira tracker CLI or MCP server, and
   `git log` for the emails you committed under (skipping agents and bots, which the CLI credits),
   finds the folder your checkouts live in and, with `gh`, the GitHub repos you committed to that aren't
   cloned there (it offers to clone them, and asks first).
2. **Asks once, with defaults:** sends one short setup intake (or structured choices when your agent supports
   them): confirm your emails and repo scope (and year in Jan–Feb), whether you also coded on another
   machine or in cloud sessions, who the cards are for (publicly, your team, or just you, which sets
   `--share minimal`, `standard` or `full`), highlight reel vs. full deck plus optional studio bill
   (`--cards all`, `--show-spend`), optional ticket stats (`--tickets`, pulled from your tracker or a CSV),
   and a music genre for the artwork and your musician card (hip-hop unless you pick another).
3. **Runs the CLI:** invokes `npx github:ablorde4d/mergetape` with your flags (unshallowing first if needed)
   and writes under `~/mergetape-<year>` outside your repo so nothing gets committed by accident. For your
   team or just you it runs once with two levels (`--share minimal,standard` or `minimal,full`): a
   `minimal/` copy it reads, and your copy in `standard/` or `full/`.
4. **Checks the result:** reads the summary's `Sources:` and `Caveats:` lines and inspects the square cards
   for common issues (missing emails, squash merges GitHub couldn't expand, missing GitHub login, 30-day Claude Code retention,
   off-machine or cloud logs, or thin cards to `--drop` or rename), then reports any fix before rerunning.
5. **Drafts your post:** picks 3 or 4 standout cards from your numbers, writes a plain post in your voice and
   hands over the text and card file paths. It never posts for you, and reminds you to check employer policy
   on work repos.
6. **Offers a private link:** if your agent can publish pages (Claude artifacts, for example), it offers to
   publish the click-through deck privately and hands you the link. Nothing is shared until you share it.

**Privacy vs. running the CLI directly.** The CLI uploads nothing; anything your agent reads passes through
its model provider, which the skill flags before running. It reads only the summary and PNG cards of a
minimal copy (counts, dates, languages, your display name, recognized agent or model names and
public repo names; no private repo names, ticket IDs, emails or prompts, and no paths except the output
folder it chose), never raw session logs or
`~/.agentsview` databases. When you want a team or private version, it keeps two copies: the minimal one
it reads, and yours at `standard` or `full`, which it never opens and shares or publishes only if you ask,
after warning that it holds names. Discovery and the optional ticket file do pass some names through the
model provider (GitHub repo names you committed to, ticket titles), and the skill says so first. Run the
CLI directly if you want nothing sent to a model provider.

## FAQ

**Why do my Claude Code hours only cover the last month?** Because of how long Claude Code keeps its
logs; see [Caveats](#caveats) for how to keep a year. The commit cards still cover the whole year.

**My team squash-merges. Will my count look low?** Not for your own pull requests, when GitHub is on.
A squash commit you wrote whose subject ends in `(#N)` is looked up on GitHub and replaced by the
commits inside the pull request. It still counts as one commit with `--no-github` or no GitHub token,
when the squash commit was retitled without `(#N)`, or when someone else wrote the squash commit. See
[How commits are counted](#how-commits-are-counted), rule 7.

**How is this different from other git stats?** It puts your git history together with your agents'
session logs, credits agents on evidence even when they don't sign their commits, and makes cards that
are safe to share without uploading your history anywhere.

**Do I need the skill?** No. `npx github:ablorde4d/mergetape` runs the full tool on its own. The skill is
optional: it saves you from hunting down old git emails and flags, catches common gaps in the output and
drafts a post from your cards.

---

## Requirements

Node 20 or newer and `git`. Optional: a GitHub token (or the `gh` CLI, logged in), local logs from
Claude Code, Codex, Gemini CLI, Antigravity or agentsview, and `ffmpeg` for the MP4.

Some logs need a newer Node. Reading agentsview's archive directly and reading Antigravity need Node 22.5
or newer (for its built-in SQLite reader); compressed Codex logs (`.jsonl.zst`, which the Codex app
writes) need Node 22.15 or newer. On older Node, mergetape falls back to agentsview's slower `export`
command, skips Antigravity without a caveat, and counts the Codex files it couldn't read in a caveat.

## Usage

```
npx github:ablorde4d/mergetape [options]
```

```
$ npx github:ablorde4d/mergetape --repo ~/code/example-app

mergetape 2026 · Ada Example

1,284 commits: 900 with your agents, 104 by your agents, 280 with no agent on record
Agent logs start: agentsview Jan 4 · Gemini CLI Mar 2 · Claude Code Nov 6; 3% of your commits with no agent on record predate them
Sources: git: 3,910 commits in 1 repo · github: 6 squash-merged pull requests → 31 commits · github: 41 · agentsview: 214, Codex prompts recounted from messages · claude-code: 40, 38 already in agentsview · codex: 12, 12 already in agentsview · antigravity: 0 · gemini: 3 · lines: not shown · commit-links: 0
Sharing level: minimal
Cards (11): hero, credits, biggest-day, night-owl, orchestra, studio-time, band-roles, magnum-opus, musician, liner-sheet, back-cover
Caveats:
  - 57 commits with no agent signature credited from agent sessions and branches
Wrote ./mergetape-2026/index.html and 22 PNG cards in ./mergetape-2026/cards
Wrote ./mergetape-2026/mergetape-2026.mp4 (46 s, 1080×1920) for Stories and Reels
```

| Flag | What it does | Default |
|---|---|---|
| `--year <n>` | Calendar year | this year |
| `--repo <path>` | Repository to read; repeat for several | the current folder, unless `--repos` is given |
| `--repos <dir>` | Also read every repository under this folder, four levels down, that has a commit of yours this year; one checkout per repository; repeatable | |
| `--name <display name>` | Name on your cards | `git config user.name` |
| `--email <addr>` | Another email that is you; repeatable | `git config user.email` |
| `--github-login <login>` | Your GitHub login; repeatable | the login of your GitHub token |
| `--share minimal\|standard\|full` | How much the outputs may show ([Sharing levels](#sharing-levels)). Several, comma-separated, write one folder each ([below](#several-levels-in-one-run)) | `minimal` |
| `--cards default\|all\|<id,id>` | Which cards: the eleven marked ★ below, every card, or the ids you list | `default` |
| `--drop <id,id>` | Leave cards out of that set | none |
| `--opus-title "<text>"` | Your own name for the magnum-opus card, shown at `minimal` and `standard`; at `full` the ticket's real name from `--tickets` leads when there is one | |
| `--no-artists` | Name the musician card by archetype ("The Night Shift") instead of artist | |
| `--genre <name>` | The artwork, and the artists you can match: `hiphop` (or `rap`), `rnb`, `jazz`, `classical`, `rock` (or `punk`), `electronic`, `metal` (or `heavy-metal`, `black-metal`, `death-metal`, `thrash`, `doom`), or `mixed` (black-label promo, artists from every genre) | `hiphop` |
| `--show-spend` | Add the studio-bill card: your agents' tokens at API list prices. Off unless you ask, at every level | |
| `--no-video` | Don't make the MP4. It is made whenever `ffmpeg` is installed; set `MERGETAPE_FFMPEG` to use a specific `ffmpeg` | |
| `--out <dir>` | Output folder | `./mergetape-<year>` |
| `--no-github` | Don't call the GitHub API | |
| `--no-agents` | Count no agent sessions at all: no local logs, agentsview, `--sessions-file`, `--codex-logs` or commit-link sessions, and no studio bill | |
| `--no-agentsview` | Don't read agentsview at all. The agents' own logs are read either way | |
| `--sessions-file <file>` | Also count the sessions in a JSON-lines file: a `mergetape export` file from another machine, or your own list; repeatable | |
| `--codex-logs <dir>` | Also read Codex logs copied from another machine; repeatable | |
| `--agent <Name=regex>` | Recognise another agent or model by co-author name or email; repeatable | |
| `--tickets <file>` | Add the ticket cards from a Linear or Jira CSV export or a JSON-lines tickets file (see [Tickets](#tickets---tickets)); repeatable | |
| `--tracker-name <name>` | Your name as your tracker shows it in the assignee column, when it isn't your `--name` or an `--email`; repeatable | |

### What you get

**The page.** Open `index.html` to play the deck. Like a Wrapped story it plays on its own: each card runs
about five seconds (the cover and side breaks half that) while its segment in the top bar fills, big
numbers count up and charts draw in. In a genre with its own covers the artwork then keeps moving at that music's
tempo: records spin, speakers thump, neon glows. Charts keep their true height; light passes over them. Tap the middle of the screen or press space to pause, tap the left or
right third to go back or skip, or use the arrow keys, Home and End. If your system asks for reduced
motion, nothing moves or advances by itself and taps step through. Without JavaScript the cards stack into
one long page.

**The PNGs.** Every card comes in two sizes in `cards/`: `<id>-square.png` (1080×1080) and
`<id>-story.png` (1080×1920). Drop any card you don't want (`--drop <id>`) and run again. A run into the
same folder removes card PNGs from earlier runs that it didn't produce.

**The MP4.** With `ffmpeg` installed (`brew install ffmpeg` or `apt install ffmpeg`), each run also writes
`mergetape-<year>.mp4`: 1080×1920 H.264 at 30 fps, which phones, Instagram and TikTok play as is. It opens on
the cover, then plays each card (and, in a genre with its own covers, a divider before each side) the way the page
does: about a second of counting up and drawing in, then a hold with the artwork still moving, roughly 3.5 seconds a card. The frames are drawn by the same renderer as the PNG cards, from
the same cards, so the video shows nothing the cards don't. It is the slow part of a run: a few
seconds a card, so a minute or two for the default eleven. Without `ffmpeg`, the summary says how to
install it and everything else is written as usual; `--no-video` skips it. A run that makes no video
removes the one an earlier run left in the folder.

**Fingerprints.** Every number on a card is computed by code and can be reproduced. Each card carries a fingerprint
(`#3f9a1c2`): the first 7 hex characters of SHA-256 over the card's id and the values it shows, so a shared
card can be checked against a rerun. It is not a commit id.

### Many repos (`--repos`)

Point mergetape at the folder your checkouts live in and it finds the repositories itself:

```bash
npx github:ablorde4d/mergetape --repos ~/code
```

It looks four folders down for git repositories, worktrees included, skipping `node_modules`, `vendor`,
`dist`, `build` and hidden folders. It keeps those with a commit by one of your names, emails or GitHub
logins this year (on any branch) and reads each repository once: checkouts with the same `origin` remote,
or worktrees of one repository, count as one. Of several clones of one remote, the one whose default
branch is furthest along is read, so a clone you never fetched again doesn't stand in for the repository.
You are the same person in every repository: your git identity where you run mergetape, plus any
`--email`, plus the name and email git is configured with in each repository read (a personal email set
in one repo only, say). `--repo` paths are always read and can be mixed in. A commit found in two
repositories still counts once. The summary prints one line, such as
`repos: 12 with your commits in 1 folder (40 scanned)`, naming the folder only at `full`; the hero card
adds "across 12 repos" at every level, while private repository names wait for `standard`.

### Sessions from another machine (`mergetape export`)

Agent sessions live on the machine that ran them. To count a laptop's sessions on the machine where you run
mergetape, run `export` on the laptop and carry the file over:

```bash
# on the laptop
npx github:ablorde4d/mergetape export --out ~/mergetape-sessions-laptop.jsonl
# on the machine you run mergetape on
npx github:ablorde4d/mergetape --repo ~/code/example-app --sessions-file ~/mergetape-sessions-laptop.jsonl
```

`export` reads the same sources as a run (agentsview, Claude Code, Codex, Gemini CLI, Antigravity) and
writes one JSON line per session. It needs no git repo. The file holds no prompt text, branch names,
folder paths, hostnames or commit messages. Each line has:

- the session's times, agent, model and prompt count;
- each model it used, with the day it first did and how many messages or turns used it (for the model
  debuts);
- the last part of its project folder, and whether it was top-level;
- who started it (`launchedBy`: `you`, `agent` or `auto`), when the source says;
- the plan, build, fix, review or test classes of its first prompt, and the ticket keys found in its
  branch name;
- the first 16 hex characters of a SHA-256 hash of each commit message it ran, and the short commit IDs
  your agents' git commands printed (the `1a2b3c4` in git's `[main 1a2b3c4]` line).

Commits are credited by comparing those hashes and IDs, so an exported session credits a commit just as
the local logs would. Sessions in two files with the same agent and id count
once, as the more complete copy (the later end, then more prompts).

Three things to know before you send the file anywhere. Each session's project folder name is in it,
and that is usually the repo name. Ticket keys are found in branch names in any case, so
a branch like `fix-login-2` puts `LOGIN-2` in the file; a run only uses a key that some commit subject also
names. And a hash of a short, common commit message (`fix tests`) can be guessed. Read the file first.
Scanning the agentsview archive for every session's commit commands can take a minute or two on a big
archive.

| Flag | What it does | Default |
|---|---|---|
| `--year <n>` | Calendar year | this year |
| `--out <file>` | File to write | `./mergetape-sessions-<year>.jsonl` |
| `--no-agentsview` | Don't read agentsview at all. The agents' own logs are read either way | |
| `--codex-logs <dir>` | Also read Codex logs copied from yet another machine; repeatable | |

Copying `~/.codex/sessions` over and passing it with `--codex-logs` still works too, but those logs hold
your prompts in full.

### Several levels in one run

`--share minimal,standard` (any two or three of `minimal`, `standard` and `full`, in any order) reads
every source and works out the numbers once, then filters, builds and renders each level on its own: its
own page, PNG cards and MP4 in `<out>/<level>/`, nothing at the top of `--out`. The reading (git,
GitHub, agent logs) is what it saves; rendering, the MP4 above all, still happens once per level. Each
folder holds exactly what a one-level run at that level would write, and the flags that pick and name
cards (`--cards`, `--drop`, `--opus-title`, `--genre`, `--show-spend`) apply to every level. The terminal
prints one summary at the strictest level listed, then the folder written for each level.

```
$ npx github:ablorde4d/mergetape --share minimal,standard --out ~/mergetape-2026
…
Sharing levels: minimal, standard (this summary follows minimal)
Wrote one folder per level, each with index.html and PNG cards in cards/: minimal /home/ada/mergetape-2026/minimal · standard /home/ada/mergetape-2026/standard
```

Each level folder removes card PNGs and an MP4 that it didn't make this time, as a one-level folder does.
A run with several levels also removes the page, card PNGs and MP4 an earlier one-level run left at the
top of `--out`, so the folder never holds a deck at a level you didn't ask for; level folders it doesn't
write, and every other file, stay. A one-level run into a folder with level folders leaves them alone.

## The deck

Side A is you, side B is the band (your agents), then the bonus tracks. ★ = shown by default. "Level"
is the lowest sharing level at which the card can appear; a card with no data is left out.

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
| `projects` | Your albums | git (+ GitHub, `--tickets`) | where your year went: your top 5 repos, ticket projects or folders by your commits, each with its months, agent share and lead agent (see below) | minimal, private names hidden |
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
| `factory` | The factory | sessions | the share of your agent hours, subagents included, in sessions you didn't start, and the prompts you typed against those your agents sent (see [below](#who-started-each-session-factory)) | minimal |
| `discography` | Models released on your record | git, agent sessions | every model's first commit or session of the year, coloured by maker, with the newest listed (see below) | minimal |
| `prompts` | Prompts sent | agentsview / logs | prompts you sent in top-level sessions, and per day | minimal |
| `band-roles` ★ | How you use each agent | agentsview / logs | per agent with 10+ sessions whose first prompt is known: typical session length and prompts, and the share of first prompts that read as plan, build, fix, review or test (see below) | minimal (agents outside the built-in list: standard) |
| `spend` | Studio bill at API prices | token usage × price list | see below. Only with `--show-spend` | any, opt-in |
| `magnum-opus` ★ | Your magnum opus | git + sessions | the ticket key with the most commits + 10 × sessions: its commits, sessions and weeks (see below) | minimal, untitled; key and project from standard; ticket title at full |
| `musician` ★ | The musician you're most like | your stats | the artist and archetype you match, and two runners-up (see below) | minimal |
| `liner-sheet` ★ | The liner sheet | your stats | the year's main numbers on one image | minimal |
| `back-cover` ★ | The tracklist | the cards shown | up to 8 highlights, as numbered tracks | minimal |

Every session counts for at most 12 hours, on every card, so a session resumed days later doesn't count
as days.

<details>
<summary>How the longer card rules work</summary>

- **Your albums (`projects`)** takes one source: your repos when you read two or more and none holds 90%
  of your commits; else the projects of tickets your commits name (`--tickets`; two or more when they'd
  replace a by-repo view); else your repos; else the repo's top-level folders. The headline is how many
  albums. Each row shows the name (cut short with … when long), its first and last month, the agent credited
  most and its share of your commits. Genres other than hip-hop add a bar and the share made with agents. At `minimal`, see
  [Repo names on the albums card](#sharing-levels).
- **Your genre** knows eleven prefixes: `feat`, `fix`, `test`, `docs`, `refactor`, `perf`, `chore`, `ci`,
  `build`, `style` and `revert`. Any other subject counts as "other".
- **Reviews** are GitHub search counts, exact past 1,000, so they include repos you didn't pass to
  mergetape. The agent reviewers are listed under [Agents and models](#agents-and-models). Skipped with
  `--no-github`.
- **The factory** counts every session, subagents included. See
  [Who started each session](#who-started-each-session-factory).
- **Models released on your record (`discography`)** colours and counts models by maker (Claude, OpenAI,
  Google, open models, other). A model only sessions used needs 5 uses (messages or turns) if it is a
  named public model (Claude, OpenAI, Gemini, open models), 20 for any other name; one that signed a
  commit always counts. With agentsview, it takes one extra read of its messages, made only when this card
  is shown.
- **How you use each agent (`band-roles`)** leaves out sessions with no first prompt. Agents with fewer
  than 10 such sessions are named in small print ("Antigravity (8 sessions)"), but not on hip-hop's square card.
  Antigravity's first prompt is its conversation title and preview. Only percentages and labels leave the
  stats; prompt text never does.
- **Your magnum opus** leaves out one-prompt sessions. Ticket keys come from commit subjects (uppercase
  keys such as `EX-123`) and session branches (any case). At `minimal` without a title, the commit count
  is the headline; your `--opus-title` takes its place below `full`; at `full`, the ticket's title from
  `--tickets` leads.

</details>

### Who started each session (`factory`)

Each session is one of four kinds, taken only from what its source records; nothing is guessed:

- **by you**: a top-level session whose source has the first prompt you typed, and no sign below.
  Antigravity's conversation title and preview stand in for its first prompt.
- **spawned by your agents**: Claude Code sidechains (subagents); agentsview sessions with a parent session
  or marked as a subagent; Codex sessions handed off by another (`<codex_delegation>`), with a parent thread,
  or that the Codex app marks as a subagent (its reviewer included).
- **automatic (schedules and hooks)**: agentsview sessions marked automated (such as code reviews a git hook
  starts after each commit); Codex sessions whose first prompt starts `Automation:`, `codex exec` runs with
  no parent, and sessions with only app-written messages (an automation's heartbeats).
- **unknown**: the source doesn't say. That covers sessions found from commit links; Gemini CLI and
  Antigravity subagents (those readers mark a session as a subagent but record nothing about who launched
  it); top-level sessions with no typed first prompt; Codex sessions whose messages agentsview didn't let
  mergetape recount; and sessions-file lines without `launchedBy`.

Codex sessions in agentsview's archive are recounted from its stored messages with the same handoff,
`Automation:` and app-written-message rules as Codex's own logs. The parent thread, the Codex app's
subagent mark and `codex exec` are only in Codex's own logs; for archived sessions, agentsview's own
parent, subagent and automated marks stand in for them.

A sessions file can say who started each session with `"launchedBy": "you"`, `"agent"` or `"auto"`; any
other value counts as unknown. `mergetape export` writes this field whenever the source says. When copies of one
session from different sources are merged, a known kind beats unknown, and spawned or automatic beats "by
you". (A Claude Code or Codex log's copy of a session agentsview already holds is dropped before that, so
agentsview's kind stands.) The card is hidden when every session is unknown.

### Tickets (`--tickets`)

Export your issues from Linear or Jira as CSV and pass the file; nothing talks to the tracker, and no
token is needed. Columns are found by header name, ignoring case:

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

These header names are not yet checked against real Linear or Jira exports: Linear documents its CSV
only inside the app, and Jira's columns vary by site. If a file has no key or completion column,
mergetape stops and lists the headers it found. Dates may be ISO 8601 (`2026-11-03`,
`2026-11-03T14:05:00Z`, `2026-11-03 14:05`) or Jira's `03/Nov/26 2:05 PM`. A date in any other form is
counted in a caveat and left out, never guessed; a ticket counts in the year its completion date names.

**JSON lines.** Any tracker works through a neutral file with one ticket per line, read when the name ends
in `.jsonl` or `.ndjson` or the first line starts with `{`:

```json
{"key": "EX-12", "title": "Settings page", "status": "Done", "type": "Story", "labels": ["ui"], "assignee": "ada@example.com", "createdAt": "2026-11-01", "startedAt": "2026-11-02T09:00:00Z", "completedAt": "2026-11-05T17:30:00Z", "project": "Web"}
```

`key` is required; everything else is optional. A ticket with no `completedAt` is still open: it can name your magnum opus (which then says "still in progress") but never counts as shipped. Dates are ISO 8601, and `labels` is a
list or a comma-separated string. A coding agent can write this file from whatever tracker it can reach
(an MCP server, the `jira` or `linear` CLI, or a tracker's API), so mergetape needs no tracker code.

**Yours** means the assignee is your `--name`, any `--email`, or a `--tracker-name`, ignoring case. A file
with no assignee column (or a JSON line with no `assignee`) is taken to hold only your tickets, and the
summary says how many were counted that way. A ticket whose status or resolution says canceled, won't
do, duplicate, declined, invalid, obsolete or rejected isn't counted as shipped.

### The musician you're most like

An ordered rule table of 31 archetypes in [`src/musicians.ts`](src/musicians.ts) (with 31 distinct artists
per genre in [`src/genres.ts`](src/genres.ts), plus genre-fitting archetype names where needed). Each rule
scores how far past its threshold you are on a smooth log₂ curve (`1 + log₂(value ÷ threshold)`, capped at 4
for 8× threshold, plus a small +0.25 bonus for two-condition rules); the highest wins, an exact tie goes to
the earlier (rarer) rule, and the next two styles your year also matched appear as **runners-up**
with their relative `% match`. Every input is a count, share or duration,
and none depends on which cards you show: the same year gives the same match.

| Order | Artist in `mixed` | Archetype | When |
|---|---|---|---|
| 1 | Beyoncé | The Surprise Drop | biggest day ≥ 10 × your average commits per active day |
| 2 | Brian Eno | The Ambient Producer | median top-level session ≥ 180 min and median prompts ≤ 6 |
| 3 | The Notorious B.I.G. | The One-Take | ≥ 50 sessions, median ≤ 15 min and ≤ 3 prompts |
| 4 | Max Martin | The Hit Factory | ≥ 20 known-launcher agent hours, ≥ 30% spawned or automated |
| 5 | Paganini | The Virtuoso | `perf` is ≥ 8% of your prefixed commits (≥ 20 prefixed) |
| 6 | Pink Floyd | The Concept Album | magnum opus spans ≥ 12 weeks, ≥ 50 commits and ≥ 10% of your commits |
| 7 | Gucci Mane | The Mixtape Machine | ≥ 50 tickets shipped with median ≤ 1 day to done |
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

Repositories with file history: `git log --numstat` over your counted commits. Blob-less clones
(a partial clone made with `git clone --filter=blob:none`, which leaves old file contents on the server;
mergetape spots one by its `remote.origin.promisor` setting): the files of your pull requests merged
in the year, from GitHub (searched a month at a time, 4 queries at once; files past the first 100 of a
very large pull request are left out, with a caveat). Without either, the card is skipped. Lock files,
`vendor/`, `node_modules/`, `dist/`, `build/`, minified files, snapshots, SVGs, source maps and generated
files don't count; the list is `EXCLUDED_PATHS` in [`src/lines.ts`](src/lines.ts). Line counts run
alongside everything else and are timed on their own in the summary.

### Spend at API list prices (`--show-spend`)

"At API list prices, your band's studio time would have cost $X. Caching saved $Y." Tokens per model come
from agentsview's usage cache (`~/.agentsview/usage-cache-v*.db`, read-only), or else from Claude Code's
per-message usage and Codex's token totals, which only cover what the logs still hold (a caveat says
from when). Prices are in [`src/pricing.json`](src/pricing.json), per million tokens: input, output,
5-minute and 1-hour cache writes, and cache reads.

- Sources, all as of 2026-12-04: Anthropic <https://platform.claude.com/docs/en/about-claude/pricing>,
  OpenAI <https://developers.openai.com/api/docs/pricing> and Google <https://aistudio.google.com/docs/pricing>.
- Models with a long-prompt rate are priced per request at the long rate once the prompt passes the
  model's own threshold.
- Codex sessions are read from the same rollout files as the session cards, `.zst` included. A session
  spread over several files (resumed or copied) counts once: repeated token counters are not added twice.
  Each turn is priced at the model in force for that turn, at the long-prompt rate only when that turn's
  prompt passes the threshold.
- OpenAI and Google list no cache-write price, so cache writes for their models are priced at the input
  rate. Models not in the list count as unpriced: the card says "excludes N unpriced models". Prices are
  never guessed.
- "Caching saved" is what your cache reads would have cost at the input price, minus what they cost at
  the cache-read price.

This is a what-if at list prices, not your bill: subscriptions, discounts and batch pricing aren't
modelled.

## Sharing levels

Every output (the page, every PNG and the MP4) is built from one filtered copy of your stats. Renderers
never see anything else, so no card can show a field its level doesn't allow.

| Level | Shows |
|---|---|
| `minimal` (default) | your display name and any `--opus-title`; counts, dates, shares, hours and peaks; built-in agents and named public models; languages; the musician; public GitHub repo names on the albums card |
| `standard` | minimal, plus private repo names, top folders, ticket keys, ticket project or team names, every model name, and agent names from your `--agent` rules and from session logs |
| `full` | everything, for private viewing: adds the magnum opus ticket's title, opening and closing commit subjects, and in the terminal, caveat details and the top 5 folders and file extensions behind "lines written" |

**What `minimal` hides.** Model names outside the public list show as "another model". Agents outside the
built-in list show as "Other" or are left out. The magnum opus shows no ticket key.

**Repo names on the albums card.** At `minimal` the albums card names a repository only when GitHub says
it is public: one small query per repo, made only when that card is shown over two or more repos. Every
other repo is "a private repo" (or "private repo 1", "private repo 2" …), including repos not on GitHub,
any GitHub error, and every repo under `--no-github`. Folders and ticket projects are "project 1",
"project 2" … From `standard` up, every name shows.

At every level, the outputs never include prompt text, pull request titles or teammates. Below `full`,
they also leave out commit subjects, ticket titles, branch names, repository paths, commit hashes and token
counts. `minimal` also leaves out private repository names, folders and ticket keys. Spend has its own
gate: it appears only with `--show-spend`, at any level.

The terminal summary obeys the sharing level too, since terminal output tends to get pasted into chats
and issues. At `minimal` and `standard` it prints counts, the card list, the sharing level, caveats as
generic text (for example "GitHub could not be reached; some agent-authored commits will show as
unattributed") and where it wrote the output. It prints no repository names, emails or error text. The
output folder is the only path: relative to the folder you ran in, or in full when `--out` points
outside it, which can show your home folder's name. `full` prints the details. A run with several levels
prints one summary, at the strictest level it writes.

## What it reads

| Source | Read from | Gives |
|---|---|---|
| git (required) | `git log` on each repo's default branch: the `--repo` paths, the current folder, or the repositories found under `--repos` | commits, co-author lines, files touched, time of day |
| GitHub (optional) | GitHub GraphQL API, reads only | your login, your squash-merged pull requests' commits, and who opened each agent commit's pull request; more for some cards (see [Private by default](#private-by-default)) |
| Claude Code (optional) | `~/.claude/projects/*/*.jsonl` | sessions, hours, models, output tokens |
| Codex (optional) | `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` (plain, or `.zst` as the Codex app writes them, which needs Node 22.15+) | sessions, hours, models, output tokens, the `git commit` commands each session ran |
| Codex on another machine (optional) | `--codex-logs <dir>`: a copy of that machine's `~/.codex/sessions` (and `archived_sessions`) | the same, for the Codex app or CLI on a laptop you don't run mergetape on |
| Gemini CLI (optional) | `~/.gemini/tmp/<project>/chats/*.jsonl`, subagents included | sessions, hours, models, output tokens, prompts, `git commit` commands. Format from gemini-cli's source; not yet checked against a heavy user's files |
| Antigravity (optional) | `conversation_summaries.db` in `~/.gemini/antigravity-cli`, `~/.gemini/antigravity`, or the data folder an app hosting it (T3 Code) gives it; Node 22.5+ | sessions and hours, subagents apart, and each conversation's title and preview (for band roles, like a first prompt). Its transcripts are binary, so no commit matching yet |
| Another machine (optional) | `--sessions-file <file>` with a file `mergetape export` wrote there | that machine's sessions, hours, prompts, who started each, role classes, branch ticket keys, commit-message hashes and short commit IDs (see [Sessions from another machine](#sessions-from-another-machine-mergetape-export)) |
| Your own list (optional) | `--sessions-file <file>`: one `{"agent","id","startedAt","endedAt"}` per line, optionally with `"launchedBy": "you"`, `"agent"` or `"auto"` (who started it, for the factory card) | sessions no local log holds: cloud sessions (Claude Code on the web, Codex cloud), other accounts |
| Commit links (with agent logs on) | the `claude.ai/code/session_<id>` links in your own commit messages (Claude Code on the web adds them as `Claude-Session:` lines); routine links are skipped | Claude cloud sessions no log holds, one per id, from its first linked commit to its last (see below) |
| Tickets (optional) | `--tickets <file>`: a Linear or Jira CSV export, or a JSON-lines tickets file | your completed tickets: count, cycle time, bugs vs. features, and the magnum opus ticket's title and project |
| agentsview (optional) | its archive at `~/.agentsview/sessions.db`, read-only (Node 22.5+); otherwise `agentsview export sessions`, which can take minutes | a full year of sessions from many agents, subagents included, with prompts, first prompts and branches (see below) |

**agentsview.** With `--show-spend`, mergetape also reads agentsview's usage cache; with the discography
shown, each model's first message and message count for the year. Codex prompts are recounted from the
archive's stored user messages, leaving out app-written ones. The Claude Code and Codex logs are still
read: a session agentsview holds (the same id, or the same agent and start time to the minute) is counted
once, and one it doesn't hold is counted too.

**Commit links.** Sessions found this way have prompts and model unknown. An id a sessions file or another
source already has (`session_<id>` and `cse_<id>` are the same id) keeps that record. Ids are used only to
count; no id or link reaches a card or the summary, at any level.

## How commits are counted

1. The default branch only: `origin/HEAD`, else `origin/main`, `origin/master`, a local `main` or
   `master`, else your current branch (with a caveat). `origin/HEAD` is set when you clone and never
   moves, so when `origin/main` or `origin/master` has left its branch behind (the remote renamed
   `master` to `main`), that newer branch is read, with a caveat. A commit found in two repos counts
   once, by its ID: the same change cherry-picked onto the branch a second time is a second commit. Merge
   commits and bots
   (`dependabot[bot]`, `renovate[bot]`, `github-actions` …) are left out.
2. You are matched by email (your git email, any `--email`, and the email git is configured with in each
   repository read). A GitHub noreply address (the private `…@users.noreply.github.com` email GitHub can put on
   your commits instead of your real one) is yours when it carries your login (`--github-login`, the
   login of your GitHub token, or the one in a noreply address of your own), and otherwise by name.
   `.mailmap` is applied.
3. A commit you wrote with an agent co-author (`Co-authored-by: Claude <noreply@anthropic.com>`) counts as
   **with your agents**. The line is read wherever it sits in the message, not only in the last
   paragraph, so a note after it or a squash-merge body that strings several messages together still
   counts.
4. A commit written by an agent itself counts as **by your agents** when it names you as co-author, or
   landed in a pull request you opened. GitHub decides the second, so it needs a token (`GITHUB_TOKEN`,
   `GH_TOKEN` or `gh auth login`). Without one, or when no pull request contains the commit, or when the
   pull request was opened by an agent's own account and the commit doesn't name you, it's reported as an
   *unattributed agent commit* and left out of your total. mergetape calls GitHub for this only when it
   found agent-authored commits with no owner yet (and for your login, when a commit under a GitHub
   noreply address isn't matched to you). It first reads the pull request number from local "Merge pull
   request #N" merge commits. Each commit goes to the innermost pull request that brought it: a feature
   pull request merged into `develop`, not the release that later carried `develop` into `main`. Then it
   asks GitHub for the pull request of each remaining commit, which covers squash and rebase merges (50
   commits per query), and fetches authors only for the pull requests it needs.
5. Many agents don't sign their commits (Codex often doesn't; some copy another agent's signature). A
   commit of yours with no agent signature is credited on evidence only. Strongest first: exactly one
   agent's session printed its commit ID (git's `[main 1a2b3c4] subject` line, in Codex, Claude Code or
   agentsview tool output; two agents claiming one ID count as no evidence); its message links a Claude
   cloud session (`claude.ai/code/session_…`, as the `Claude-Session:` line Claude Code on the web adds),
   which counts as **with Claude**; it was merged from an agent's
   cloud branch (`codex/…`, `claude/…`, `copilot/…`; not a branch that starts with your own login or first
   name, such as `jules/fix-login` pushed by someone called Jules); or exactly one agent's session ran
   `git commit` with that subject within a day of the commit (the same words months apart prove nothing).
   With an agent session open but no such evidence, it counts as **with an agent** without a name:
   a session in the commit's repository, or, when none was open there, one in any other project.
   A signed commit whose ID another agent printed, or whose exact commit command another agent
   ran, credits that agent too. Who
   happened to be running at the time is never enough on its own.
6. Days, months and hours are your local time: the time zone of the machine running mergetape (set
   `TZ`, e.g. `TZ=America/Chicago`, to use another). Each commit's author date is read as an instant and
   converted, so an agent or cloud commit stamped in UTC (+00:00) lands on the same day as your own: in
   Chicago, a commit at 03:30 UTC on 3 March counts on 2 March. This applies to which year a commit
   belongs to, the biggest day, the monthly chart, the streak, golden hour, after hours, the opening and
   closing commits, model debut dates and session days alike. Agent sessions are still kept or left out
   of the year by their UTC start; a model that debuts in one from the first hours of 1 January UTC is
   placed on 1 January. A commit's year is its author date, never when it reached the branch: one
   written in December and merged in March counts in December. Golden
   hour and after hours count only commits you wrote yourself (alone or with an agent co-author), not an
   agent's own commits.
7. A squash-merged pull request is one commit on the default branch, but GitHub keeps the pull request's
   own commits, even after its branch is deleted. A commit of yours on the default branch's first-parent
   line with one parent and a subject ending in `(#N)` (GitHub's squash title, `Add login (#12)`) is
   looked up as pull request #N: 20 pull requests per query, 4 queries at once, each pull request's
   commits read 100 at a time. It is a squash merge when GitHub says the pull request's merge commit is
   that very commit, and none of the pull request's commits has its author time and subject (that is a
   rebase merge or a one-commit pull request, which counts as it is). The squash commit then stops
   counting as a commit and the commits inside take its place, each at its own author time and in the year
   of its own date: totals, days, hours, streaks, opening and closing, repos and projects. Yours count, and
   your agents' own commits count as yours through the pull request you opened; a teammate's are left out,
   and "merge main into the branch" commits are merges, left out like any other. Each is credited with the
   rules above: its own co-author lines, session links, commit IDs and subjects, and the pull request's
   branch (`claude/…`, `codex/…`). A commit already on the default branch is not counted twice. Files,
   languages, areas, the genre card and lines of code still come from the squash commit alone: the commits
   inside changed the same lines. The subject must end in `(#N)`, so a squash commit retitled by hand is
   missed; teammates' squash commits are not expanded; and only squash commits written in the year are
   read, so one merged in January holding December's commits adds nothing to December. With
   `--no-github`, no token, or a lookup GitHub refuses, those squash commits count as one each, with a
   caveat; the Sources line says how many pull requests were expanded into how many commits.

## Caveats

- **Squash or rebase merges.** Your own squash-merged pull requests are expanded into their commits from
  GitHub (see 7 above). Teammates' squash commits, squash commits retitled without `(#N)`, and every
  squash commit when GitHub isn't read still count as one commit each. Agent-authored commits that were
  squashed away into a teammate's commit can't be matched to their pull request either.
- **Shallow clones** hold only recent history (a clone made with `--depth`, common in CI checkouts), so
  counts come out low; mergetape warns when it sees one. Run `git fetch --unshallow` first.
- **Claude Code deletes its logs after 30 days by default**, so most people's Claude Code sessions won't
  cover the year. mergetape warns when your logs start late. To keep more from now on, set
  `cleanupPeriodDays` in `~/.claude/settings.json`, for example `{ "cleanupPeriodDays": 400 }`.
  agentsview keeps its own archive, so if you use it you'll have the full year. The commit cards come from
  git co-author lines, which never expire.
- **Commits with no agent on record.** The summary prints when each agent log source starts (dates
  only) and what share of your commits with no agent on record predate all of them. When 20% or more
  do, a caveat says so, with the earliest date, and adds the Claude Code note above when those logs were
  read directly. With
  `--no-agents`, or no agent logs found, a caveat says agent work without a co-author line could not be
  credited. Otherwise, when 30% or more of your commits have no agent on record, a caveat lists the usual
  reasons: hand-written code, agent edits you committed yourself, tools that leave no log, or another
  machine (run `mergetape export` there and add `--sessions-file`). These lines hold only dates and
  percentages, so they show at every sharing level.
- "Hours with your agents" counts the time at least one top-level session was open (from first to last
  message); parallel sessions are not added up. "Total agent hours" does add them
  up. Subagent and automated sessions count only toward the "counting subagents" figures and the factory
  card, which counts every session: agentsview's
  subagents (a parent session, or marked as a subagent), Claude Code's sidechains in the transcripts it
  reads (each read as a session of its own; the `subagents` folders newer Claude Code versions write are
  not read yet), the Codex app's subagents, and Gemini CLI and Antigravity subagents. Every source reports both figures; only a sessions file
  written by hand and sessions found from commit links, which say nothing about subagents, leave the
  "counting subagents" ones out when they are all there is. A session
  with a single prompt is one of yours, from every source. Log files last changed before the year are not
  read. A session still open at midnight on New Year's Eve (UTC) counts only up to then: its later hours,
  prompts and models belong to the next year.
- **Claude cloud sessions found only from commit links** are a lower bound. Their hours run from the
  first linked commit to the last, so the time before the first commit is missing and a session with one
  commit adds no hours. They count in sessions, the agent mix, concurrency and hours, but not in prompts,
  models or band roles, which they can't tell. A caveat gives how many there are, and the summary's
  Sources line prints `commit-links: N`. With `--no-agents`, none are counted (the links still credit the
  commits).
- A prompt is a message you typed. Text the Codex app writes into the conversation itself (instructions,
  skills, and messages made only of tag blocks such as `<heartbeat>` or `<recommended_plugins>`) is not
  counted; a voice-mode handoff (`<realtime_delegation>`) is your spoken request and counts as one prompt.
  A Codex session started by another session (a `<codex_delegation>` handoff), or one holding only
  app-written messages (an automation's heartbeats), is not one of your own sessions; it counts only toward
  the "counting subagents" figures and the factory card. This holds for Codex sessions read from agentsview's archive too: their
  prompts and first prompt are recounted from its stored messages (the Sources line says so), not taken from
  agentsview's own counts. An archive without readable messages keeps agentsview's counts, with a caveat.

## Agents and models

Any agent or model gets credit; recognition lives in one table, [`src/agents.ts`](src/agents.ts).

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

\* A name alone only counts when the email is empty or a GitHub noreply address. For Claude, Codex and
Gemini it must also be the agent's own name, its bot account, a product or a model name with a version:
a person named "Claude Martin" is not an agent, under their own email or GitHub's private one. Rules you
add with `--agent` match name or email without those guards.

Model names come from the co-author line: `Claude Opus 5.5 (1M context)` counts as `Claude Opus 5.5`, and
Aider's `aider (ollama/llama3.3)` counts as `llama3.3`, so open-source and self-hosted models show up too.

The discography also reads the models your agent sessions used (agentsview's archive, Claude Code, Codex
and Gemini CLI logs, and the `model` of `--sessions-file` lines), so models that never sign commits, such
as Codex's, get a debut too. One function, `canonicalModel` in [`src/models.ts`](src/models.ts), gives
every spelling one name, so a trailer and a session id merge:

| Seen as | Named |
|---|---|
| `claude-opus-4-6`, `claude-opus-4-6-20260101`, `Claude Opus 4.6` | Claude Opus 4.6 |
| `claude-haiku-4-5-20251001` | Claude Haiku 4.5 |
| `gpt-6.1-sol`, `GPT-6.1 Sol` | GPT-6.1 Sol |
| `gpt-5.3-codex-spark` | GPT-5.3 Codex Spark |
| `Gemini 4 Neon (High)`, `gemini-4-neon-high` | Gemini 4 Neon |
| `z-ai/glm-5.2` | GLM-5.2 |
| `deepseek/deepseek-v4-flash-0731` | DeepSeek V4 Flash |

Placeholders (`<synthetic>`) and ids without a version (`codex-auto-review`) are not models. A model only
sessions saw needs 5 uses in the year if it is a named public model, 20 for any other name (uses are
messages, turns, or sessions where a source records one model per session), so one-off test calls stay off the card.

Named public models from every maker count at `minimal`: Claude, OpenAI (GPT, o-series, Codex), Gemini,
and open models (GLM, DeepSeek, Qwen, Llama, Mistral, Kimi, Gemma). Any other model name is your own free
text (a proxy, a fine-tune) and shows as "another model" until `standard`.

For an agent the table doesn't know, pass a rule:

```
npx github:ablorde4d/mergetape --agent 'Llama=^local-llama' --agent 'HouseBot=@agents\.example\.com$'
```

**Please send samples.** If your agent's commits look different from the table, open an issue or PR with a
real `Co-authored-by` line or author (name and email), so the rule can be added or marked verified.

**Agent reviewers.** The reviews card searches your pull requests for reviews by these GitHub logins:
`copilot-pull-request-reviewer` (Copilot), `chatgpt-codex-connector` (Codex), `claude` (Claude),
`gemini-code-assist` (Gemini) and `cursor` (Cursor), across every repo your token can see. None is checked
against real reviews yet. A login
GitHub won't search is left off the card with a caveat.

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

## License

MIT. Bundled fonts: Yellowtail, Permanent Marker and Special Elite, under the Apache License 2.0
([`assets/LICENSE-Apache-2.0.txt`](assets/LICENSE-Apache-2.0.txt)), and, under the SIL Open Font License, Source Serif 4
([`assets/OFL-SourceSerif4.txt`](assets/OFL-SourceSerif4.txt)), JetBrains Mono
([`assets/OFL-JetBrainsMono.txt`](assets/OFL-JetBrainsMono.txt)), Archivo
([`assets/OFL-Archivo.txt`](assets/OFL-Archivo.txt)), Archivo Black
([`assets/OFL-ArchivoBlack.txt`](assets/OFL-ArchivoBlack.txt)), Sedgwick Ave Display
([`assets/OFL-SedgwickAveDisplay.txt`](assets/OFL-SedgwickAveDisplay.txt)), Instrument Serif
([`assets/OFL-InstrumentSerif.txt`](assets/OFL-InstrumentSerif.txt)), Bodoni Moda
([`assets/OFL-BodoniModa.txt`](assets/OFL-BodoniModa.txt)), Syne ([`assets/OFL-Syne.txt`](assets/OFL-Syne.txt)), a cut-down
Alfa Slab One, renamed Mergetape Slab ([`assets/OFL-AlfaSlabOne.txt`](assets/OFL-AlfaSlabOne.txt)), Cinzel ([`assets/OFL-Cinzel.txt`](assets/OFL-Cinzel.txt)),
Cormorant Garamond ([`assets/OFL-CormorantGaramond.txt`](assets/OFL-CormorantGaramond.txt)), a cut-down Playfair Display,
renamed Mergetape Figures ([`assets/OFL-PlayfairDisplay.txt`](assets/OFL-PlayfairDisplay.txt)), Unbounded
([`assets/OFL-Unbounded.txt`](assets/OFL-Unbounded.txt)), Space Grotesk ([`assets/OFL-SpaceGrotesk.txt`](assets/OFL-SpaceGrotesk.txt)), a cut-down
Pirata One, renamed Mergetape Blackletter ([`assets/OFL-PirataOne.txt`](assets/OFL-PirataOne.txt)),
Caveat ([`assets/OFL-Caveat.txt`](assets/OFL-Caveat.txt)), Courier Prime ([`assets/OFL-CourierPrime.txt`](assets/OFL-CourierPrime.txt))
and Inter, used for symbols the others
lack ([`assets/OFL.txt`](assets/OFL.txt)).
