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

**Run it yourself** (Node 20+ and `git`):

```bash
npx github:ablorde4d/mergetape#v0.1.0
```

Run it inside any git repo, point `--repos ~/code` at a folder of checkouts, or repeat `--repo <path>`. The first run downloads and builds mergetape in about 15 seconds; later runs start from npm's cache. Keep the `github:` prefix and `#v0.1.0` tag: mergetape isn't on npm (a package named `mergetape` there isn't this one), and `#v0.1.0` pins you to an immutable release tag instead of the live `main` branch.

Everything lands in `mergetape-2026/`: open `index.html` for the animated story deck (every card draws in and keeps moving at its genre's tempo), grab the 1080×1080 and 1080×1920 PNGs from `cards/`, or post `mergetape-2026.mp4` (made automatically when `ffmpeg` is installed). See [What you get](docs/reference.md#what-you-get).

**Or ask your coding agent.** Install the [agent skill](#use-it-from-your-coding-agent) (Claude Code, Codex, Gemini CLI, Copilot CLI) and say "make my mergetape". It discovers your emails, repos and agent logs, asks one short set of setup questions, runs the CLI, checks the cards for gaps and drafts a post for you to review.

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

- **Runs locally; nothing is uploaded.** No account, no telemetry, and nothing written outside the output folder.
- **Only read-only GitHub queries** (skip with `--no-github`) to expand your squash-merged pull requests, attribute agent-authored commits, count reviews/B-sides and check whether repos are public — never your code, commit messages, session logs or prompts. See [Network calls](docs/how-it-works.md#network-calls).
- **Safe to share by default (`--share minimal`).** Shows counts, dates, languages, your display name and recognised agent/model names; leaves out private repo names, folder paths, commit subjects, branch names, ticket IDs, emails, pull request titles, teammates and prompts. Opt into more with `--share standard` or `--share full` (or write several folders in one run with `--share minimal,standard`).
- **Enforced before rendering, terminal included.** Renderers only ever see stats filtered to your sharing level. Spend stays off unless you pass `--show-spend`. See [Sharing levels](docs/how-it-works.md#sharing-levels).

## Your year, as an album

★ marks the eleven cards in the default deck; `--cards all` adds the rest (29 cards total; `--tickets` adds three ticket cards and `--show-spend` adds the studio bill). Cards with no data are skipped. See [The deck](docs/reference.md#the-deck) for every card's exact rule.

- **Side A (you):** ★ **The single** (total commits, pace, agent share), ★ **The credits** (`feat.` every credited agent), ★ **Your hit single** (busiest day), ★ **After hours** (midnight–5 AM), plus longest streak, commit-type genre, peak hour, lines added/deleted, opening & closing commits, albums (repos/projects), top folders, **Remixes** (reverts), **B-sides** (unmerged pull requests), reviews and three `--tickets` cards.
- **Side B (the band):** ★ **Most agents at once** (peak concurrency, with and without subagents), ★ **Total agent hours**, ★ **How you use each agent** (plan/build/fix/review/test from local first prompts — prompt text never leaves your machine), plus **The factory** (autonomous/scheduled share), **Models released on your record**, prompts sent, hours with an agent open and the opt-in **studio bill** (`--show-spend`).
- **Bonus tracks (all four in the default deck):** ★ **Your magnum opus**, ★ **The musician you're most like**, ★ **The liner sheet ("Block Party")** (whole year on one image) and ★ **The tracklist** (back cover).

## Eight genres, thirty-one musicians

Thirty-one archetypes matched by a fixed rule table (no AI model, just your numbers; see [all 31 rules](docs/reference.md#the-musician-youre-most-like)). `--genre` picks both the **artists** you can match and the **album-cover artwork** for every card (with `--no-artists` for archetypes only). Artists are named for fun, with no images or logos; nothing implies any artist knows of or endorses mergetape.

| `--genre` | Style | The Conductor | The Marathon Runner | The Hit Factory |
|---|---|---|---|---|
| `hiphop` (default) | Speakers, cassettes & graffiti | Dr. Dre | Nipsey Hussle | Metro Boomin |
| `rnb` | Roses, gold chains & dusk | Quincy Jones | James Brown | Berry Gordy |
| `jazz` | 1950s color blocks & slab type | Duke Ellington | Keith Jarrett | Rudy Van Gelder |
| `classical` | Engraved concert program | Leonard Bernstein | Beethoven | Vivaldi |
| `rock` | Photocopied gig flyer | George Martin | Tom Petty | Trent Reznor |
| `electronic` | Warehouse techno poster | Jean-Michel Jarre | Carl Cox | Skrillex |
| `metal` | Xeroxed black-metal demo flyer | Septicflesh | Motörhead | Meshuggah |
| `mixed` | Black-label promo pressing *(all-genre artists)* | Quincy Jones | B.B. King | Max Martin |

<div align="center">

<img src="docs/examples/rnb-hero-square.png" alt="The Single in R&B: 15,400 commits, with a long-stemmed rose for each month" width="190">
<img src="docs/examples/jazz-hero-square.png" alt="The Single in jazz: 15,400 commits, with a note for each month on a stave" width="190">
<img src="docs/examples/rock-hero-square.png" alt="The Single in rock: 15,400 commits in cut-out letters, over a peak for each month" width="190">
<img src="docs/examples/classical-hero-square.png" alt="Overture: 15,400 commits, over an organ with a pipe for each month" width="190">
<br>
<img src="docs/examples/electronic-hero-square.png" alt="The Signal: 15,400 commits, under a level meter for each month" width="190">
<img src="docs/examples/metal-hero-square.png" alt="The Onslaught: 15,400 commits, under a spire for each month" width="190">
<img src="docs/examples/mixed-hero-square.png" alt="The Single in mixed: 15,400 commits on a black-label promo sleeve, with a bar for each month" width="190">
<img src="docs/examples/mixed-genre-square.png" alt="Commit mix: commit kinds across a mix stripe with a sliding crossfader" width="190">

<sub>The same made-up year across `--genre rnb`, `jazz`, `rock`, `classical`, `electronic`, `metal` and `mixed`.</sub>

</div>

<details>
<summary>See three cards from every genre (21 sample cards)</summary>
<div align="center">

<img src="docs/examples/rnb-hero-square.png" alt="The Single in R&B: 15,400 commits, with a long-stemmed rose for each month" width="240">
<img src="docs/examples/rnb-streak-square.png" alt="Longest Streak in R&B: 42 days in a row, as a gold chain of 42 links" width="240">
<img src="docs/examples/rnb-hours-with-square.png" alt="Quality Time: hours with an agent open, on a gold watch filled for the average day" width="240">
<br>
<img src="docs/examples/jazz-hero-square.png" alt="The Single in jazz: 15,400 commits, with a note for each month on a stave" width="240">
<img src="docs/examples/jazz-golden-hour-square.png" alt="On the Hour: 10 PM on a record, with a ray for every hour of the day" width="240">
<img src="docs/examples/jazz-orchestra-square.png" alt="The Big Band: 9 agents at once as filled circles, and open ones up to the peak with subagents" width="240">
<br>
<img src="docs/examples/rock-hero-square.png" alt="The Single in rock: 15,400 commits in cut-out letters, over a peak for each month" width="240">
<img src="docs/examples/rock-hours-with-square.png" alt="This One Goes to 24: an amp dial turned to the hours of the average day" width="240">
<img src="docs/examples/rock-streak-square.png" alt="No Days Off: 42 days in a row, counted in marker pen in fives" width="240">
<br>
<img src="docs/examples/classical-hero-square.png" alt="Overture: 15,400 commits, over an organ with a pipe for each month" width="240">
<img src="docs/examples/classical-orchestra-square.png" alt="Tutti: 9 agents at once as gold chairs in an orchestra, and open ones up to the peak with subagents" width="240">
<img src="docs/examples/classical-hours-with-square.png" alt="The Palace Lights: 24 windows, lit for the hours of the average day" width="240">
<br>
<img src="docs/examples/electronic-hero-square.png" alt="The Signal: 15,400 commits, under a level meter for each month" width="240">
<img src="docs/examples/electronic-night-owl-square.png" alt="Afterhours: 900 commits after midnight, with a pulse for every hour of the day" width="240">
<img src="docs/examples/electronic-hours-with-square.png" alt="Uptime: 24 segments, lit for the hours of the average day" width="240">
<br>
<img src="docs/examples/metal-hero-square.png" alt="The Onslaught: 15,400 commits, under a spire for each month" width="240">
<img src="docs/examples/metal-biggest-day-square.png" alt="Blood Moon: the biggest day, with a fang for each day of its week" width="240">
<img src="docs/examples/metal-musician-square.png" alt="Most Like: the musician match, set as a blackletter band logo" width="240">
<br>
<img src="docs/examples/mixed-hero-square.png" alt="The Single in mixed: 15,400 commits on a black-label promo sleeve, with a bar for each month" width="240">
<img src="docs/examples/mixed-genre-square.png" alt="Commit mix: commit kinds across a mix stripe with a sliding crossfader" width="240">
<img src="docs/examples/mixed-orchestra-square.png" alt="Most agents at once: tally marks on a dark ruled session pad" width="240">

</div>
</details>

## Every agent gets a credit

- **Commit credits:** Claude, Codex (CLI, app and cloud), Gemini, Antigravity, Copilot, Cursor, Aider, Jules, Devin, Amp and OpenCode, plus any agent or model you add with `--agent`.
- **Session logs** (hours, concurrency, roles): Claude Code, Codex, Gemini CLI and Antigravity directly, any agent archived in [agentsview](https://github.com/kenn-io/agentsview), another machine's sessions with `mergetape export`, Claude cloud session links in commit messages, or your own list with `--sessions-file`.

A named credit needs evidence: a `Co-authored-by` line, a Claude cloud session link, an agent cloud branch, an agent-authored commit in a pull request you opened, or the commit in an agent's session log. An open session on its own counts only as "an agent", never a named credit. See [How commits are counted](docs/how-it-works.md#how-commits-are-counted) and [Agents and models](docs/how-it-works.md#agents-and-models).

## Use it from your coding agent

The CLI does all the math; the bundled skill ([`skills/mergetape/SKILL.md`](skills/mergetape/SKILL.md)) handles setup, sanity checks and your sharing draft.

```bash
tmp=$(mktemp -d)
git clone --depth 1 --branch v0.1.0 https://github.com/ablorde4d/mergetape "$tmp"
cp -r "$tmp/skills/mergetape" ~/.claude/skills/   # Claude Code
cp -r "$tmp/skills/mergetape" ~/.agents/skills/   # Codex, Gemini CLI, Copilot CLI
rm -rf "$tmp"
```

Open a session in your repo and say "make my mergetape". The skill:

1. **Discovers your setup:** git emails, GitHub login, shallow clones, local agent logs, `ffmpeg`, available Linear/Jira tools, checkout folders and uncloned GitHub repos (asking before cloning).
2. **Asks once, with defaults:** emails and repo scope, other machines/cloud sessions, audience (`minimal`, `standard` or `full`), highlight reel vs. full deck, optional tickets/spend and music genre.
3. **Runs the CLI** into `~/mergetape-<year>` outside your repo. For team or private copies it runs `--share minimal,standard` or `minimal,full` and reads only the `minimal/` copy.
4. **Checks the result** for common gaps (missing emails, unexpanded squashes, 30-day Claude Code retention, off-machine logs or thin cards to `--drop`).
5. **Drafts a post** in your voice from 3–4 standout cards (never posting for you) and, if your agent supports publishing pages, offers a private link to the minimal deck.

Anything your coding agent reads passes through its model provider; the skill reads only the `minimal` summary and PNG cards (never raw session logs or `standard`/`full` outputs) and flags any discovery or ticket-export step that touches names. Run the CLI directly if you want nothing sent to a model provider.

## Common usage

```bash
# Default 11-card highlight reel for the current repo
npx github:ablorde4d/mergetape#v0.1.0

# Every repo you committed to under ~/code, full deck, metal covers
npx github:ablorde4d/mergetape#v0.1.0 --repos ~/code --cards all --genre metal

# Bring sessions over from another laptop (no prompts or paths exported)
npx github:ablorde4d/mergetape#v0.1.0 export --out ~/sessions-laptop.jsonl
npx github:ablorde4d/mergetape#v0.1.0 --repos ~/code --sessions-file ~/sessions-laptop.jsonl

# Write both a public copy and a team copy in one run
npx github:ablorde4d/mergetape#v0.1.0 --repos ~/code --share minimal,standard
```

| Flag | What it does | Default |
|---|---|---|
| `--year <n>` | Calendar year | this year |
| `--repos <dir>` | Scan up to 4 levels deep for repos with your commits this year (repeatable) | |
| `--repo <path>` | Specific repo to read (repeatable) | current folder |
| `--email <addr>` | Extra git email that is you (repeatable) | `git config user.email` |
| `--genre <name>` | `hiphop`, `rnb`, `jazz`, `classical`, `rock`, `electronic`, `metal`, `mixed` (aliases like `rap`, `r&b`, `punk`, `edm`, `black-metal` work too) | `hiphop` |
| `--cards default\|all\|<ids>` | Default 11 cards, all 29, or a comma-separated list (`--drop` removes cards) | `default` |
| `--share minimal\|standard\|full` | Sharing level, or comma-separated list to write one folder per level | `minimal` |
| `--tickets <file>` | Add ticket cards from a Linear/Jira CSV or JSONL export | |
| `--show-spend` | Add the opt-in studio bill at API list prices | off |
| `--no-github` / `--no-video` | Skip GitHub API calls / skip MP4 video generation | |

See [Reference](docs/reference.md#cli-options) for every flag, `mergetape export`, `--tickets`, `--show-spend` and output details.

## FAQ

- **Why do my Claude Code hours only cover the last month?** Claude Code deletes its logs after 30 days by default. Set `cleanupPeriodDays` in `~/.claude/settings.json` (e.g. `400`) or use [agentsview](https://github.com/kenn-io/agentsview) to keep a full year; commit cards still cover the whole year from git. See [Caveats](docs/how-it-works.md#caveats).
- **My team squash-merges. Will my count look low?** Not for your own pull requests when GitHub is on: squash commits whose subject ends in `(#N)` are expanded into the commits inside the PR. See [How commits are counted](docs/how-it-works.md#how-commits-are-counted), rule 7.
- **How is this different from other git stats?** It combines your git history with your agents' session logs, credits agents on evidence even when they don't sign commits, and renders shareable album-cover cards locally with nothing uploaded.
- **Do I need the skill?** No. `npx github:ablorde4d/mergetape#v0.1.0` runs the full tool on its own.

## Documentation

- **[Reference](docs/reference.md)** — all CLI flags, `--repos`, `mergetape export`, `--tickets`, `--show-spend`, all 29 cards and all 31 musician archetypes.
- **[How it works](docs/how-it-works.md)** — network calls, sharing levels, every source read, commit-counting rules, caveats, agent/model recognition and contributing a connector.
- **[Security](SECURITY.md)** — vulnerability reporting, supply-chain release policy and local execution model.

## Contributing

New connectors ([guide](docs/how-it-works.md#contributing-a-connector)), genre artwork kits, musician rules and real agent `Co-authored-by` samples are welcome.

```bash
npm install
npx vitest run
npx tsc --noEmit
```

## Thanks

- **[Justin Massa](https://github.com/justinmassa)** for the `--genre metal` album covers and artist list ([#43](https://github.com/ablorde4d/mergetape/pull/43)).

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
