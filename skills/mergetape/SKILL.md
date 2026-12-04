---
name: mergetape
description: Use when someone asks for their mergetape, a "Wrapped" or year-in-review of their coding, stats on their year with AI coding agents (Claude, Codex, Gemini and others), or help sharing those stats on LinkedIn, X or with their team.
---

# mergetape

mergetape is a local CLI that turns git history and AI agent session logs into shareable year-in-review
cards. **The CLI is the engine; your job is the setup it can't do alone, a sanity check, and the post.**
Compute nothing yourself: every number comes from the CLI's output.

## Privacy, before anything else

The CLI uploads nothing. You are different: whatever you read goes to your model provider. So:

- Read only the CLI's terminal summary and the PNG cards it writes, at the default `--share minimal`.
- Never open the user's raw session logs, `~/.agentsview` databases, or output made with `--share full`.
- Say this once, in one line, before the run: "I'll read the summary and the cards, which pass through my
  model provider; they hold numbers only, no repo names or prompts."

## 1. Discover (run these; don't ask yet)

```bash
git config user.name; git config user.email
gh api user --jq .login 2>/dev/null
git rev-parse --is-shallow-repository
# Every identity that committed this year. People change laptops and emails; agents and bots show up too.
git log --all --since="$(date +%Y)-01-01" --format='%an <%ae>' | sort | uniq -c | sort -rn | head -25
# Which agent logs exist on this machine
ls -d ~/.agentsview/sessions.db ~/.claude/projects ~/.codex/sessions ~/.gemini/tmp 2>/dev/null
```

From the identity list, pick the ones that are the user: same name or obvious variants, their GitHub
no-reply address (`<id>+<login>@users.noreply.github.com`), old laptop hostnames
(`name@Their-MacBook.local`). Leave out agents (`noreply@anthropic.com`, "Claude", "Codex", "Copilot") and
bots; the CLI credits those itself.

## 2. Ask once: at most three questions, in one message

1. "These look like you: [emails]. Any I missed or got wrong?"
2. "Any other repos, another laptop where you ran agents, or a tracker (Linear, Jira) you'd like ticket
   cards from?" For another laptop, have them run this
   there and copy the file back here:
   `npx github:ablorde4d/mergetape export --out ~/mergetape-sessions-<machine>.jsonl`
   (`<machine>` is any short name for that laptop). The file holds no prompts, branch names, paths or
   commit messages. Don't open it yourself. If they can't run it there, copying `~/.codex/sessions` and
   `~/.codex/archived_sessions` and passing the folder with `--codex-logs` still works for Codex.
3. "Which music do you know best: hip-hop, R&B, jazz, classical, rock or electronic? It picks the artist
   on your musician card." Never choose a genre for them; skip `--genre` if they don't care.

## 3. Tickets (optional, before the run)

Only if the user wants ticket cards. With a Linear or Jira CSV export, pass it with `--tickets`. Without
one, if you have a Linear, Jira or other tracker MCP server or CLI available, write
`~/mergetape-<year>/tickets.jsonl` with only the user's tickets completed this year, one per line:

```json
{"key": "EX-12", "title": "…", "status": "Done", "type": "Story", "labels": ["ui"], "assignee": "<their email>", "createdAt": "2026-11-01", "startedAt": "2026-11-02", "completedAt": "2026-11-05", "project": "Web"}
```

`key` and `completedAt` are required; dates are ISO 8601. Then pass `--tickets ~/mergetape-<year>/tickets.jsonl`.

Privacy for this step: prefer a CLI whose output you redirect straight into the file without reading it.
Anything you read, MCP results included, passes through your model provider, so fetch only the fields
above, and tell the user once: "Your ticket titles will pass through my model provider while I build the
file." The cards show no ticket titles below `--share full`.

## 4. Run

```bash
npx github:ablorde4d/mergetape --repo <path> [--repo <path>] --email <each extra email> \
  [--github-login <login>] [--genre <genre>] [--sessions-file ~/mergetape-sessions-<machine>.jsonl] \
  [--codex-logs <dir>] [--tickets <file>] --out ~/mergetape-$(date +%Y)
```

- Always the `github:` form. mergetape is not on npm; `npx mergetape` would run someone else's package.
- Output goes outside the repo (`~/mergetape-<year>`), so nothing gets committed by accident.
- If the repo is shallow, run `git fetch --unshallow` first.
- Add `--cards all` only if they want every card, and `--show-spend` only if they ask about cost.
- Keep the default `--share minimal`.

## 5. Check the result

Read the terminal summary's `Sources:` and `Caveats:` lines, then look at the `cards/*-square.png` images.

| What you see | Likely cause | Fix |
|---|---|---|
| Commit total far below what they expect | a missing email, a shallow clone, or squash merges | add `--email`; unshallow; say squash merges count one commit per pull request |
| Large "unattributed agent commits" line | no GitHub login available | `gh auth login`, or pass `--github-login` |
| Claude Code hours cover only recent weeks | Claude Code deletes logs after 30 days | say so; agentsview keeps a full year |
| Big `feat(an agent)` or `no agent found` share | an agent that doesn't sign commits, with its logs elsewhere | `mergetape export` on the other machine, then `--sessions-file`; `--sessions-file` for cloud sessions too |
| A card that looks wrong or tiny (often the magnum opus) | thin data | rerun with `--drop <id>`, or `--opus-title "<name>"` |

Report the headline numbers and any fix in a few lines. Don't rerun without telling them why.

## 6. Help them share

- **Pick 3 or 4 cards by what's striking in their numbers, not a fixed set.** Always the `hero`; then the
  standouts, such as a huge `orchestra` or `studio-time`, a wild `biggest-day`, or a big `night-owl`
  share; then `musician` or `back-cover`. Squares for feeds, `-story.png` for stories.
- **Draft the post in their voice, in plain words.** Lead with one concrete number, add one honest
  observation about how they worked with their agents, and end with the link
  `github.com/ablorde4d/mergetape`. No hashtag walls, at most one emoji, and no claims the cards don't show.
- **For work repos,** suggest they check their employer's policy before posting. Stay at `minimal`, which
  never shows repo names, ticket IDs, emails or prompts.
- **Never post for them.** Hand over the text and the card file paths.

## 6. Offer a private link (only if you have a page-publishing tool)

If you can publish web pages (a Claude artifact tool, for example), offer once: "Want a private link to the
click-through deck? Only you can open it until you choose to share it."

- Publish `~/mergetape-<year>/index.html` as it is; it is self-contained (fonts and graphics inlined, no
  outside scripts). Title it "<display name>'s mergetape <year>".
- Publish only output made at `--share minimal`. If the run used `standard` or `full`, say what that level
  adds (repo names, ticket keys, commit subjects) and rerun at `minimal` first unless they insist.
- Publishing uploads the page to that service, so it needs their yes. Never make it public or share it
  yourself; hand over the link.
- No publishing tool: skip this step; the folder and PNGs are the deliverable.
