#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { agentOf, isBot, parseAgentFlag, type AgentRule } from './agents.js';
import { attribute } from './attribute.js';
import { markAutoPrompts } from './launch.js';
import { buildCards, CARD_IDS, DEFAULT_CARDS, selectedCards, type Card, type CardId, type CardSelection } from './cards.js';
import { caveatLines, type Caveat } from './caveats.js';
import { agentsviewConnector, type AgentsviewRunner } from './connectors/agentsview.js';
import {
  readCommitMessages, readCommitShas, readModelUses, readSessionModelUses, type AgentsviewDbReader, type CommitMessageReader, type CommitShaReader, type ModelUse,
  type ModelUsesReader, type SessionModelUsesReader,
} from './connectors/agentsviewDb.js';
import { creditFromSessions, sessionsToSearch } from './sessionCredit.js';
import { sessionsFromCommitLinks } from './commitLinks.js';
import { diagnoseNoAgent } from './noAgent.js';
import { claudeCodeConnector } from './connectors/claudeCode.js';
import { codexConnector, makeCodexConnector } from './connectors/codex.js';
import { makeSessionsFileConnector } from './connectors/sessionsFile.js';
import { antigravityConnector } from './connectors/antigravity.js';
import { geminiConnector } from './connectors/gemini.js';
import { DEFAULT_GENRE, parseGenres, type Genre } from './genres.js';
import { dedupeSessions, notInArchive } from './connectors/dedupe.js';
import { toExportRecord } from './export.js';
import { agentBranchCommits, NotAGitRepoError, readCommits, runGit } from './connectors/git.js';
import { githubConnector, mapLimit, type GithubDeps } from './connectors/github.js';
import type { Connector, ConnectorContext } from './connectors/types.js';
import { countedCommits, fileCommits, type AgentSessionEvent, type CommitEvent, type PullRequestEvent } from './events.js';
import { expandSquashes, fetchSquashes, type Expansion, type SquashCandidate } from './connectors/squash.js';
import { githubAccess, type GithubAccess, linesContributors, readBSides, readLinesOfCode, readPublicRepos, readReviews, totalLines } from './extras.js';
import { isGithubNoreply, isMe, noreplyLogin, type Identity } from './identity.js';
import { renderHtml } from './render/html.js';
import { renderPng } from './render/png.js';
import { findFfmpeg, renderVideo, type VideoDeps } from './render/video.js';
import { filterStats, isShareLevel, SHARE_LEVELS, type ShareLevel } from './share.js';
import { PRICE_DATE, priceUsage, readUsageCache, readUsageFromLogs } from './spend.js';
import { discoverRepos } from './repos.js';
import { computeStats, type YearStats } from './stats.js';
import { isMine, readTickets, TicketsFileError, type Ticket } from './tickets.js';

type Writer = { write(s: string): unknown };
export type Io = { stdout: Writer; stderr: Writer };
export type Deps = {
  fetch?: typeof fetch;
  cwd?: string;
  /** Runs the agentsview binary; injectable so tests never read the machine's real archive. */
  agentsview?: AgentsviewRunner;
  /** Reads agentsview's archive directly; injectable for the same reason. */
  agentsviewDb?: AgentsviewDbReader;
  /** Reads the git commit commands agents ran in agentsview's archive; injectable for the same reason. */
  commitMessages?: CommitMessageReader;
  /** Reads the commit IDs git printed in agentsview's stored tool results; injectable for the same reason. */
  commitShas?: CommitShaReader;
  /** Reads per-model message counts from agentsview's archive; injectable for the same reason. */
  modelUses?: ModelUsesReader;
  /** Reads each session's models from agentsview's archive, for `mergetape export`; injectable for the same reason. */
  sessionModelUses?: SessionModelUsesReader;
  /** Reads agentsview's token usage cache; injectable for the same reason. */
  usageCache?: typeof readUsageCache;
  sleep?: (ms: number) => Promise<void>;
  /** Reads `gh auth token`; injectable so tests never use the machine's real GitHub login. */
  runGh?: () => Promise<string | null>;
  /** The clock for "the year so far"; injectable for reproducible tests. */
  now?: () => Date;
  /** Sees each sharing level's built cards before they render; the leak test scans them. */
  onCards?: (cards: Card[], level: ShareLevel) => void;
  /** Sees the year's numbers before any sharing filter; for tests. */
  onStats?: (stats: YearStats) => void;
  /** Finds ffmpeg (default: MERGETAPE_FFMPEG, then PATH from the env passed to main), runs it, and draws frames; injectable for tests. */
  video?: VideoDeps & { find?: (env: Record<string, string | undefined>) => Promise<string | null> };
};

class UsageError extends Error {}

const HELP = `mergetape: your year in code, feat. your agents

Usage: npx github:ablorde4d/mergetape [options]
       npx github:ablorde4d/mergetape export [options]   (sessions from another machine; see export --help)

  --year <n>              Calendar year (default: this year)
  --repo <path>           Repository to read; repeat for several (default: current folder)
  --repos <dir>           Also read every repository under this folder (4 levels down) with a commit of
                          yours this year, one checkout per repository; repeatable
  --name <display name>   Name on your cards (default: git config user.name)
  --email <addr>          Another email that is you; repeatable (default: git config user.email)
  --github-login <login>  Your GitHub login; repeatable (default: the login of your GitHub token)
  --share minimal|standard|full
                          How much the outputs may show (default: minimal). Several, comma-separated
                          (e.g. minimal,standard), read everything once and write one folder per
                          level under --out
  --cards default|all|<id,id>
                          Which cards (default: the eleven marked *): ${CARD_IDS.map((id) => (DEFAULT_CARDS.includes(id) ? `${id}*` : id)).join(', ')}
  --drop <id,id>          Leave cards out of that set
  --opus-title "<text>"   Your own name for the magnum-opus card
  --no-artists            Name the musician card by archetype, not artist
  --out <dir>             Output folder (default: ./mergetape-<year>)
  --no-github             Don't call the GitHub API
  --no-agents             Don't read local agent session logs
  --no-agentsview         Don't read agentsview at all; read local agent logs directly
  --codex-logs <dir>      Also read Codex logs copied from another machine (e.g. the Codex app on
                          your laptop: ~/.codex/sessions); repeatable
  --sessions-file <path>  Also count agent sessions listed in a JSON-lines file: a \`mergetape export\`
                          file from another machine, or your own list (cloud sessions, other accounts)
                          with one {"agent","id","startedAt","endedAt"} per line; repeatable
  --agent <Name=regex>    Recognise another agent or model by co-author name or email; repeatable
  --auto-prompt <regex>   Count a session whose first prompt matches as automatic (a script's, not yours):
                          left out of your own sessions, prompts and concurrency; repeatable
  --tickets <file>        Add ticket cards from a Linear or Jira CSV export, or a JSON-lines tickets file;
                          repeatable. Read locally; no tracker tokens
  --tracker-name <name>   Your name as the tracker shows it as assignee, if not --name or an --email;
                          repeatable
  --genre <name>          Pick the artwork and the artists you can match: hiphop (default), rnb, jazz,
                          classical, rock, electronic, metal, or mixed for artists from every genre
  --show-spend            Add what your agents' tokens would cost at API list prices (off by default)
  --no-video              Don't make the MP4 (made by default when ffmpeg is installed; MERGETAPE_FFMPEG
                          picks a specific ffmpeg)
  -h, --help              Show this help
`;

const EXPORT_HELP = `mergetape export: this machine's agent sessions, in a file you can carry to the
machine you run mergetape on

Usage: npx github:ablorde4d/mergetape export [options]

  --year <n>              Calendar year (default: this year)
  --out <file>            File to write (default: ./mergetape-sessions-<year>.jsonl)
  --no-agentsview         Don't read agentsview at all; read local agent logs directly
  --codex-logs <dir>      Also read Codex logs copied from another machine; repeatable
  --auto-prompt <regex>   Mark a session whose first prompt matches as automatic; repeatable
  -h, --help              Show this help

Then, on the other machine: mergetape --sessions-file <file>

One JSON line per session. It holds no prompt text, branch names, folder paths, hostnames or commit
messages: only times, agent and model names (with each model's first day and use count), prompt counts, the last part of each project folder, the
plan/build/fix/review/test classes of each first prompt, ticket keys found in branch names, hashes of
the commit messages each session ran, and the short commit IDs your agents' git commands printed. Read it before you send it anywhere.
`;

function parseYear(raw: string | undefined): number {
  if (raw === undefined) return new Date().getFullYear();
  if (!/^\d{4}$/.test(raw)) throw new UsageError(`--year expects a four-digit year, got "${raw}"`);
  return Number(raw);
}

/** `--share`: one level, or several separated by commas, returned strictest first. */
function parseLevels(raw: string): ShareLevel[] {
  const seen = new Set<ShareLevel>();
  for (const part of raw.split(',').map((p) => p.trim())) {
    if (!isShareLevel(part)) {
      throw new UsageError(`Invalid --share "${part || raw}": use one of ${SHARE_LEVELS.join(', ')}, or several separated by commas`);
    }
    if (seen.has(part)) throw new UsageError(`--share lists "${part}" twice`);
    seen.add(part);
  }
  return SHARE_LEVELS.filter((l) => seen.has(l));
}

type Options = {
  year: number;
  repos: string[];
  reposDirs: string[];
  name: string | null;
  emails: string[];
  githubLogins: string[];
  /** The levels to write, strictest first. */
  levels: ShareLevel[];
  /** The strictest of them: the level the terminal summary obeys. */
  share: ShareLevel;
  drop: string[];
  cards: CardSelection;
  opusTitle: string | null;
  artists: boolean;
  out: string | null;
  github: boolean;
  agents: boolean;
  agentsview: boolean;
  extraAgents: AgentRule[];
  /** --auto-prompt: first prompts that mark a session as an automation's. */
  autoPrompts: RegExp[];
  codexLogs: string[];
  sessionsFiles: string[];
  tickets: string[];
  trackerNames: string[];
  genre: Genre;
  showSpend: boolean;
  video: boolean;
  help: boolean;
};

function parseOptions(argv: string[], cwd: string): Options {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      strict: true,
      allowPositionals: false,
      options: {
        year: { type: 'string' },
        repo: { type: 'string', multiple: true },
        repos: { type: 'string', multiple: true },
        name: { type: 'string' },
        email: { type: 'string', multiple: true },
        'github-login': { type: 'string', multiple: true },
        share: { type: 'string' },
        drop: { type: 'string', multiple: true },
        cards: { type: 'string' },
        'opus-title': { type: 'string' },
        'no-artists': { type: 'boolean' },
        out: { type: 'string' },
        'no-github': { type: 'boolean' },
        'no-agents': { type: 'boolean' },
        'no-agentsview': { type: 'boolean' },
        agent: { type: 'string', multiple: true },
        'auto-prompt': { type: 'string', multiple: true },
        'codex-logs': { type: 'string', multiple: true },
        'sessions-file': { type: 'string', multiple: true },
        tickets: { type: 'string', multiple: true },
        'tracker-name': { type: 'string', multiple: true },
        genre: { type: 'string' },
        'show-spend': { type: 'boolean' },
        'no-video': { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    });
  } catch (err) {
    throw new UsageError(`${(err as Error).message}\nRun with --help to see the options.`);
  }
  const v = parsed.values;

  const year = parseYear(v.year);

  const levels = parseLevels(v.share ?? 'minimal');

  const cardList = (flag: string, raw: string[]): CardId[] => {
    const ids = raw.flatMap((d) => d.split(',')).map((d) => d.trim()).filter(Boolean);
    for (const d of ids) {
      if (!(CARD_IDS as readonly string[]).includes(d)) {
        throw new UsageError(`Unknown card "${d}" in ${flag}: use any of ${CARD_IDS.join(', ')}`);
      }
    }
    return ids as CardId[];
  };
  const drop = cardList('--drop', v.drop ?? []);
  const cardsFlag = v.cards?.trim() ?? 'default';
  const cards: CardSelection = cardsFlag === 'default' || cardsFlag === 'all' ? cardsFlag : cardList('--cards', [cardsFlag]);

  let genres: Genre[];
  try {
    genres = parseGenres(v.genre === undefined ? [] : [v.genre]);
  } catch (err) {
    throw new UsageError((err as Error).message);
  }
  if (genres.length > 1) throw new UsageError(`--genre takes one genre, got "${v.genre}"`);

  let extraAgents: AgentRule[];
  try {
    extraAgents = (v.agent ?? []).map(parseAgentFlag);
  } catch (err) {
    throw new UsageError((err as Error).message);
  }
  const autoPrompts = parseAutoPrompts(v['auto-prompt']);

  return {
    year,
    // --repos alone reads only what it finds; the current folder is the default only with neither flag.
    repos: (v.repo?.length ? v.repo : v.repos?.length ? [] : [cwd]).map((r) => resolve(cwd, r)),
    reposDirs: (v.repos ?? []).map((d) => resolve(cwd, d)),
    name: v.name?.trim() || null,
    emails: v.email ?? [],
    githubLogins: v['github-login'] ?? [],
    levels,
    share: levels[0]!,
    drop,
    cards,
    opusTitle: v['opus-title']?.trim() || null,
    artists: !v['no-artists'],
    out: v.out ?? null,
    github: !v['no-github'],
    agents: !v['no-agents'],
    agentsview: !v['no-agentsview'],
    extraAgents,
    autoPrompts,
    codexLogs: (v['codex-logs'] ?? []).map((d) => resolve(cwd, d)),
    sessionsFiles: (v['sessions-file'] ?? []).map((f) => resolve(cwd, f)),
    tickets: (v.tickets ?? []).map((f) => resolve(cwd, f)),
    trackerNames: (v['tracker-name'] ?? []).map((n) => n.trim()).filter(Boolean),
    genre: genres[0] ?? DEFAULT_GENRE,
    showSpend: v['show-spend'] ?? false,
    video: !v['no-video'],
    help: v.help ?? false,
  };
}

async function gitConfig(repo: string, key: string): Promise<string | null> {
  const r = await runGit(repo, ['config', '--get', key]);
  return r.code === 0 && r.stdout.trim() ? r.stdout.trim() : null;
}

const fmt = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, w: string, many = `${w}s`) => `${fmt(n)} ${n === 1 ? w : many}`;

/** What one source produced. Caveats and log lines are buffered so sources can run at the same time. */
type Gathered<T> = { events: T[]; caveats: Caveat[]; log: string[] };
const gathered = <T>(log: string[] = []): Gathered<T> => ({ events: [], caveats: [], log });

/** Runs one optional connector; a failure becomes a caveat, never a crash. */
async function optional<T>(connector: Connector, ctx: ConnectorContext): Promise<Gathered<T>> {
  const out = gathered<T>();
  const local: ConnectorContext = {
    ...ctx,
    caveat: (text, detail) => out.caveats.push(detail === undefined ? { text } : { text, detail }),
  };
  try {
    out.events = (await connector.collect(local)) as T[];
    out.log.push(`${connector.id}: ${fmt(out.events.length)}${connector.note ? `, ${connector.note}` : ''}`);
  } catch (err) {
    local.caveat(`${connector.id} could not be read and was skipped`, (err as Error).message);
    out.log.push(`${connector.id}: skipped`);
  }
  return out;
}

/**
 * Agent sessions. agentsview's archive already holds most Claude Code and Codex sessions, so the direct
 * readers' copies of sessions it holds are dropped, session by session (see notInArchive): a session it
 * doesn't hold, such as one from before it was installed, is still counted.
 */
async function readSessions(opts: Pick<Options, 'agents' | 'agentsview' | 'codexLogs' | 'sessionsFiles' | 'autoPrompts'>, ctx: ConnectorContext, deps: Deps): Promise<Gathered<AgentSessionEvent>> {
  if (!opts.agents) return gathered(['agent logs: off']);
  const parts: Gathered<AgentSessionEvent>[] = [];
  if (opts.agentsview) parts.push(await optional<AgentSessionEvent>(agentsviewConnector(deps.agentsview, deps.agentsviewDb), ctx));
  else parts.push(gathered(['agentsview: off']));
  const archive = parts[0]!.events;
  for (const connector of [claudeCodeConnector, codexConnector]) {
    const part = await optional<AgentSessionEvent>(connector, ctx);
    if (archive.length > 0 && part.events.length > 0) {
      const { keep, held } = notInArchive(part.events, archive);
      part.events = keep;
      if (held > 0) part.log = part.log.map((l) => `${l}, ${fmt(held)} already in agentsview`);
    }
    parts.push(part);
  }
  // Antigravity (including the data folders apps like T3 Code give it) and Gemini CLI are read directly; duplicates of agentsview's copies are dropped below.
  parts.push(await optional<AgentSessionEvent>(antigravityConnector, ctx));
  parts.push(await optional<AgentSessionEvent>(geminiConnector, ctx));
  if (opts.codexLogs.length) parts.push(await optional<AgentSessionEvent>(makeCodexConnector(undefined, opts.codexLogs), ctx));
  if (opts.sessionsFiles.length) parts.push(await optional<AgentSessionEvent>(makeSessionsFileConnector(opts.sessionsFiles), ctx));
  // Before dedupe, so a copy marked automatic keeps the merged session off your own count.
  const marked = parts.map((p) => markAutoPrompts(p.events, opts.autoPrompts));
  const auto = marked.reduce((n, events, i) => n + events.filter((e, j) => e !== parts[i]!.events[j]).length, 0);
  const log = parts.flatMap((p) => p.log);
  if (opts.autoPrompts.length) log.push(`auto-prompt: ${fmt(auto)} session copies marked automatic`);
  return {
    events: dedupeSessions(marked.flat()),
    caveats: parts.flatMap((p) => p.caveats),
    log,
  };
}

/** --auto-prompt patterns, case-insensitive like --agent's. */
function parseAutoPrompts(sources: string[] | undefined): RegExp[] {
  return (sources ?? []).map((src) => {
    try {
      return new RegExp(src, 'i');
    } catch (err) {
      throw new UsageError(`--auto-prompt "${src}": invalid pattern (${(err as Error).message})`);
    }
  });
}

/**
 * Spend at API list prices, only with --show-spend: agentsview's usage cache, else the Claude Code
 * and Codex logs (which only reach back as far as their retention).
 */
async function readSpend(opts: Options, ctx: ConnectorContext, deps: Deps): Promise<{ spend: YearStats['spend'] } & Gathered<never>> {
  const out = { ...gathered<never>(), spend: null as YearStats['spend'] };
  if (!opts.showSpend) return out;
  if (!opts.agents) {
    out.log.push('spend: off (--no-agents)');
    return out;
  }
  const fromCache = opts.agentsview ? await (deps.usageCache ?? readUsageCache)(ctx.home, opts.year) : null;
  let rows = fromCache;
  if (rows === null) {
    const logs = await readUsageFromLogs(ctx.home, opts.year);
    rows = logs.rows;
    if (logs.from && logs.from > `${opts.year}-01-31`) {
      out.caveats.push({ text: `Spend covers only what local agent logs still hold, from ${logs.from}` });
    }
  }
  out.log.push(`spend: ${fromCache ? 'agentsview usage cache' : 'agent logs'}`);
  const p = priceUsage(rows);
  if (p.pricedTokens === 0) {
    out.caveats.push({ text: 'No priced token usage found' });
    return out;
  }
  if (p.unpricedModels > 0) out.caveats.push({ text: `Spend excludes ${plural(p.unpricedModels, 'unpriced model')}` });
  out.spend = { usd: p.usd, savedUsd: p.savedUsd, unpricedModels: p.unpricedModels, priceDate: PRICE_DATE };
  return out;
}

/**
 * Your squash-merged pull requests, read from GitHub and expanded (see connectors/squash.ts). Without
 * GitHub, or for the pull requests it could not be asked about, each squash commit counts as one, with a caveat.
 */
async function readSquashes(
  commits: CommitEvent[],
  squashes: Map<string, number>,
  repoOf: Map<string, string>,
  identity: Identity,
  opts: Pick<Options, 'github' | 'year' | 'extraAgents'>,
  access: () => Promise<GithubAccess | null>,
  deps: GithubDeps,
  ownNames: () => string[],
): Promise<{ expansion: Expansion; caveats: Caveat[]; log: string[] }> {
  const out = { expansion: { commits, prs: [], branches: new Map(), expanded: 0, added: 0 } as Expansion, caveats: [] as Caveat[], log: [] as string[] };
  if (squashes.size === 0) return out;
  const a = opts.github ? await access() : null;
  const candidates: SquashCandidate[] = [];
  for (const c of commits) {
    const number = squashes.get(c.sha);
    if (number !== undefined && isMe(identity, c.authorName, c.authorEmail)) {
      candidates.push({ repoPath: repoOf.get(c.sha)!, sha: c.sha, number, subject: c.subject, authoredAt: c.authoredAt });
    }
  }
  const unread = (n: number, detail?: string | null) =>
    out.caveats.push({ text: `${plural(n, 'pull request')} ${n === 1 ? 'was' : 'were'} squash-merged; each counts as one commit (GitHub not read)`, ...(detail ? { detail } : {}) });
  if (candidates.length === 0) return out;
  if (!a) {
    unread(candidates.length);
    return out;
  }
  try {
    const got = await fetchSquashes(candidates, a.token, deps);
    out.expansion = expandSquashes(commits, got.prs, { year: opts.year, identity, extraAgents: opts.extraAgents, ownNames: ownNames() });
    for (const c of out.expansion.commits) if (c.viaSquashOf && !repoOf.has(c.sha)) repoOf.set(c.sha, repoOf.get(c.viaSquashOf)!);
    if (got.unread) unread(got.unread, got.detail);
    out.log.push(`github: ${plural(out.expansion.expanded, 'squash-merged pull request')} → ${plural(out.expansion.added, 'commit')}`);
  } catch (err) {
    unread(candidates.length, (err as Error).message);
  }
  return out;
}

/** Repository names (as commits carry them) whose every checkout read is public on GitHub. */
function publicNames(commits: CommitEvent[], repoOf: Map<string, string>, publicPaths: Set<string>): Set<string> {
  const verdict = new Map<string, boolean>();
  for (const c of commits) verdict.set(c.repo, (verdict.get(c.repo) ?? true) && publicPaths.has(repoOf.get(c.sha)!));
  return new Set([...verdict].filter(([, open]) => open).map(([name]) => name));
}

/** Card ids of earlier versions too, so their PNGs are cleaned up on the next run. */
const OLD_CARD_IDS = ['feat', 'models', 'agent-hours', 'busiest-month', 'late-night', 'languages'];
const CARD_FILE = new RegExp(`^(${[...CARD_IDS, ...OLD_CARD_IDS].join('|')})-(square|story)\\.png$`);

/**
 * Renders everything first, then writes, then removes card PNGs an earlier run left behind
 * (e.g. a `full` run's areas card before a `minimal` run). Only files named like mergetape's own
 * cards are removed, because --out may point at a folder that holds other things.
 */
async function writeOutputs(out: string, cards: Card[], html: string, genre: Genre): Promise<void> {
  const files = new Map<string, Uint8Array>();
  for (const card of cards) {
    files.set(`${card.id}-square.png`, await renderPng(card, 'square', 1, genre));
    files.set(`${card.id}-story.png`, await renderPng(card, 'story', 1, genre));
  }
  const dir = join(out, 'cards');
  await mkdir(dir, { recursive: true });
  await removeOldCards(dir, files);
  await writeFile(join(out, 'index.html'), html);
  for (const [name, png] of files) await writeFile(join(dir, name), png);
}

async function removeOldCards(dir: string, keep: Map<string, unknown>): Promise<void> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw err;
  }
  for (const name of names) {
    if (CARD_FILE.test(name) && !keep.has(name)) await rm(join(dir, name), { force: true });
  }
}

/**
 * A run with several levels writes only into `<out>/<level>/`. The page, card PNGs and MP4 an earlier
 * one-level run left at the top of `<out>` are removed, so the folder never holds a deck beside the
 * level folders at a level nobody asked for this time. Other files, and other level folders, stay.
 */
async function clearTopLevel(out: string, year: number): Promise<void> {
  await removeOldCards(join(out, 'cards'), new Map());
  await rm(join(out, 'index.html'), { force: true });
  await rm(join(out, `mergetape-${year}.mp4`), { force: true });
}

const INSTALL_FFMPEG = 'MP4 skipped: install ffmpeg (brew install ffmpeg / apt install ffmpeg)';

/**
 * A path as the terminal summary prints it: relative to the folder mergetape ran in when it is inside it, so a
 * pasted summary carries no username or parent folder names. A path outside that folder is printed as given.
 */
export function displayPath(cwd: string, path: string): string {
  const r = relative(cwd, path);
  if (r === '') return '.';
  return r === '..' || r.startsWith(`..${sep}`) || isAbsolute(r) ? path : `.${sep}${r}`;
}

/**
 * The MP4, after the page and PNGs, from the same cards. It never fails the run: no ffmpeg, or an
 * encode that fails, is one line in the summary. A run that makes no video removes the one an earlier
 * run left in the folder, as with card PNGs, so a folder never holds a video at another sharing level.
 */
async function writeVideo(
  out: string,
  cards: Card[],
  meta: { displayName: string; year: number; genre: Genre },
  wanted: boolean,
  env: Record<string, string | undefined>,
  io: Io,
  deps: Deps,
  level: ShareLevel | null,
  shown: (path: string) => string,
): Promise<string> {
  const file = join(out, `mergetape-${meta.year}.mp4`);
  const skip = async (line: string) => {
    await rm(file, { force: true });
    return line;
  };
  if (!wanted) return skip('MP4: off (--no-video)');
  if (cards.length === 0) return skip('MP4 skipped: no cards to show');
  const ffmpeg = await (deps.video?.find ?? findFfmpeg)(env);
  if (!ffmpeg) return skip(env.MERGETAPE_FFMPEG?.trim() ? 'MP4 skipped: MERGETAPE_FFMPEG is not an executable file' : INSTALL_FFMPEG);
  io.stderr.write(`Making the ${level ? `${level} ` : ''}MP4 from ${cards.length} ${cards.length === 1 ? 'card' : 'cards'} (this can take a few minutes)…\n`);
  try {
    const made = await renderVideo(cards, meta, file, ffmpeg, deps.video);
    return `Wrote ${shown(file)} (${Math.round(made.seconds)} s, 1080×1920) for Stories and Reels`;
  } catch {
    return skip('MP4 skipped: ffmpeg could not encode it (run again with --no-video to skip it)');
  }
}

/**
 * `mergetape export`: reads this machine's sessions the way a run does and writes them through
 * toExportRecord, the only way out. No git repo or identity is needed: the other machine may have none.
 */
async function runExport(argv: string[], env: Record<string, string | undefined>, io: Io, deps: Deps): Promise<number> {
  const cwd = deps.cwd ?? process.cwd();
  let year: number;
  let out: string;
  let autoPrompts: RegExp[];
  let v;
  try {
    v = parseArgs({
      args: argv,
      strict: true,
      allowPositionals: false,
      options: {
        year: { type: 'string' },
        out: { type: 'string' },
        'no-agentsview': { type: 'boolean' },
        'codex-logs': { type: 'string', multiple: true },
        'auto-prompt': { type: 'string', multiple: true },
        help: { type: 'boolean', short: 'h' },
      },
    }).values;
    year = parseYear(v.year);
    autoPrompts = parseAutoPrompts(v['auto-prompt']);
    out = resolve(cwd, v.out ?? `mergetape-sessions-${year}.jsonl`);
  } catch (err) {
    io.stderr.write(`${(err as Error).message}\nRun mergetape export --help to see the options.\n`);
    return 2;
  }
  if (v.help) {
    io.stdout.write(EXPORT_HELP);
    return 0;
  }
  const caveats: Caveat[] = [];
  const ctx: ConnectorContext = {
    year, repos: [], identity: { names: [], emails: [], githubLogins: [] }, home: env.HOME ?? homedir(), env,
    caveat: (text, detail) => caveats.push(detail === undefined ? { text } : { text, detail }),
  };
  try {
    io.stderr.write(`Reading ${year} agent sessions on this machine…\n`);
    const agentsview = !v['no-agentsview'];
    const got = await readSessions(
      { agents: true, agentsview, codexLogs: (v['codex-logs'] ?? []).map((d) => resolve(cwd, d)), sessionsFiles: [], autoPrompts },
      ctx,
      deps,
    );
    caveats.push(...got.caveats);
    const sessions = got.events;
    // One scan of the archive for every session's commit commands: slow on a big archive, so say so.
    const toScan = agentsview ? sessions.map((s) => s.sessionId) : [];
    if (toScan.length) io.stderr.write(`Looking for the git commits ${plural(toScan.length, 'session')} ran (this can take a minute)…\n`);
    const subjects = toScan.length
      ? ((await (deps.commitMessages ?? readCommitMessages)(ctx.home, toScan)) ?? new Map<string, Set<string>>())
      : new Map<string, Set<string>>();
    const machine = randomBytes(4).toString('hex');
    const shas = toScan.length
      ? ((await (deps.commitShas ?? readCommitShas)(ctx.home, toScan)) ?? new Map<string, Set<string>>())
      : new Map<string, Set<string>>();
    // Sessions from the archive carry no models: read them per session, so the file keeps the model debuts.
    const bare = agentsview ? sessions.filter((s) => !s.modelUses?.length).map((s) => s.sessionId) : [];
    const models = bare.length ? ((await (deps.sessionModelUses ?? readSessionModelUses)(ctx.home, bare)) ?? new Map<string, ModelUse[]>()) : new Map<string, ModelUse[]>();
    const lines = sessions.map(
      (s) => `${JSON.stringify(toExportRecord(s, subjects.get(s.sessionId) ?? [], machine, shas.get(s.sessionId) ?? [], models.get(s.sessionId) ?? []))}\n`,
    );
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, lines.join(''));
    const byAgent = new Map<string, number>();
    for (const s of sessions) byAgent.set(s.agent, (byAgent.get(s.agent) ?? 0) + 1);
    const summary = [
      `Wrote ${plural(sessions.length, 'session')} from ${year} to ${displayPath(cwd, out)}`,
      ...(byAgent.size ? [`Agents: ${[...byAgent].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([a, n]) => `${a} ${fmt(n)}`).join(' · ')}`] : []),
      `Sources: ${got.log.join(' · ')}`,
    ];
    const notes = caveatLines(caveats, 'minimal');
    if (notes.length) summary.push('Caveats:', ...notes.map((m) => `  - ${m}`));
    summary.push('Copy it to the machine you run mergetape on and add --sessions-file <file>.');
    io.stdout.write(summary.join('\n') + '\n');
    return 0;
  } catch (err) {
    io.stderr.write(`mergetape export failed: ${(err as Error).message}\n`);
    return 1;
  }
}

export async function main(
  argv: string[],
  env: Record<string, string | undefined>,
  io: Io,
  deps: Deps = {},
): Promise<number> {
  if (argv[0] === 'export') return runExport(argv.slice(1), env, io, deps);
  const cwd = deps.cwd ?? process.cwd();
  let opts: Options;
  try {
    opts = parseOptions(argv, cwd);
  } catch (err) {
    if (err instanceof UsageError) {
      io.stderr.write(`${err.message}\n`);
      return 2;
    }
    throw err;
  }
  if (opts.help) {
    io.stdout.write(HELP);
    return 0;
  }

  const caveats: Caveat[] = [];
  const caveat = (text: string, detail?: string) => caveats.push(detail === undefined ? { text } : { text, detail });

  try {
    // 0. --repos: find the repositories with a commit of yours this year. Who you are comes from git
    // config, read here from the first --repo or the current folder (global config outside a repo).
    // One identity serves both steps, so a repository found as yours is also counted as yours.
    const at = opts.repos[0] ?? cwd;
    const gitName = await gitConfig(at, 'user.name');
    const gitEmail = await gitConfig(at, 'user.email');
    let discovered: Awaited<ReturnType<typeof discoverRepos>> | null = null;
    if (opts.reposDirs.length) {
      // A commit made on github.com carries your login in a noreply address, often under your profile name.
      const logins = [...opts.githubLogins, ...[...opts.emails, gitEmail ?? ''].map(noreplyLogin).filter((l): l is string => !!l)];
      const who = [
        ...new Set([opts.name, gitName, ...opts.emails, gitEmail, ...logins.flatMap((l) => [`+${l}@users.noreply.github.com`, `<${l}@users.noreply.github.com`])]),
      ].filter((x): x is string => !!x);
      discovered = await discoverRepos(opts.repos, opts.reposDirs, opts.year, who);
      if (discovered.repos.length === 0) {
        io.stderr.write(
          `No repository under the --repos ${opts.reposDirs.length === 1 ? 'folder' : 'folders'} has a commit of yours in ${opts.year} ` +
            `(${plural(discovered.scanned, 'repository', 'repositories')} found). Add your other emails with --email.\n`,
        );
        return 2;
      }
      opts = { ...opts, repos: discovered.repos };
    }

    // 1. git: the backbone. A folder that isn't a repo is a user error, reported in one line.
    // A commit seen in two repos (the same repo passed twice, a fork, a worktree) counts once.
    let commits: CommitEvent[] = [];
    const repoOf = new Map<string, string>();
    const squashes = new Map<string, number>();
    for (const repo of opts.repos) {
      for (const c of await readCommits(repo, opts.year, caveat, squashes)) {
        if (repoOf.has(c.sha)) continue;
        repoOf.set(c.sha, repo);
        commits.push(c);
      }
    }

    // Each repository read adds the identity git is configured with there (a personal email set in one
    // repo only, say). A checkout configured as an agent or a bot adds nothing: its commits are not yours.
    const configured = await mapLimit(opts.repos, 4, async (repo) => ({
      name: (await gitConfig(repo, 'user.name')) ?? '',
      email: (await gitConfig(repo, 'user.email')) ?? '',
    }));
    const own = configured.filter((c) => agentOf(c.name, c.email, opts.extraAgents) === null && !isBot(c.name, c.email, opts.extraAgents));
    const identity: Identity = {
      names: [...new Set([opts.name, gitName, ...own.map((c) => c.name)].filter((x): x is string => !!x))],
      emails: [...new Set([...opts.emails, gitEmail, ...own.map((c) => c.email)].filter((x): x is string => !!x))],
      githubLogins: [...opts.githubLogins],
    };
    if (identity.emails.length === 0 && identity.names.length === 0) {
      io.stderr.write('Could not tell who you are: set `git config user.email` or pass --email\n');
      return 2;
    }
    const displayName = opts.name ?? gitName ?? 'You';
    const ctx: ConnectorContext = { year: opts.year, repos: opts.repos, identity, home: env.HOME ?? homedir(), env, caveat };
    const log = [`git: ${fmt(commits.length)} commits in ${opts.repos.length} repo${opts.repos.length === 1 ? '' : 's'}`];
    if (discovered) {
      // The folders are paths: named only at full, like every path in the summary.
      const where = opts.share === 'full' ? opts.reposDirs.join(', ') : plural(opts.reposDirs.length, 'folder');
      log.push(`repos: ${fmt(discovered.withYours)} with your commits in ${where} (${fmt(discovered.scanned)} scanned)`);
    }

    // Tickets files are read first: a file mergetape can't use is a usage error, reported before any slow work.
    let tickets: { all: Ticket[]; mine: Ticket[] } | null = null;
    if (opts.tickets.length) {
      const read = await readTickets(opts.tickets);
      const who = [...identity.names, ...identity.emails, ...opts.trackerNames];
      tickets = { all: read.tickets, mine: read.tickets.filter((t) => isMine(t, who)) };
      caveats.push(...read.caveats);
      const unassigned = tickets.mine.filter((t) => t.assignee === undefined).length;
      if (unassigned) caveats.push({ text: `Tickets: ${plural(unassigned, 'ticket')} with no assignee field counted as yours` });
      log.push(`tickets: ${fmt(tickets.mine.length)} of ${fmt(read.tickets.length)} yours`);
    }

    // Your GitHub login decides whether a commit under a GitHub noreply address is yours. It is looked up
    // here, once, before anything is attributed, and only when such a commit exists that nothing matches
    // yet: the count must not depend on which cards happen to call GitHub later.
    const ghDeps = { fetch: deps.fetch, sleep: deps.sleep, runGh: deps.runGh };
    const access = githubAccess(env, identity, ghDeps);
    const unmatched = (c: CommitEvent) =>
      !c.isMerge && isGithubNoreply(c.authorEmail) && !isMe(identity, c.authorName, c.authorEmail) &&
      agentOf(c.authorName, c.authorEmail, opts.extraAgents) === null && !isBot(c.authorName, c.authorEmail, opts.extraAgents);
    if (opts.github && identity.githubLogins.length === 0 && commits.some(unmatched)) await access();

    // What a branch of your own may start with: your logins, your first names, the name part of your emails.
    const ownNames = () => [
      ...identity.githubLogins,
      ...identity.names.map((n) => n.trim().split(/\s+/)[0] ?? ''),
      ...identity.emails.flatMap((e) => {
        const local = noreplyLogin(e) ?? e.replace(/@.*$/, '');
        return [local, local.split(/[._+-]/)[0] ?? ''];
      }),
    ].filter(Boolean);

    // 1b. Your squash-merged pull requests: each squash commit is replaced by the commits inside it.
    const squash = await readSquashes(commits, squashes, repoOf, identity, opts, access, ghDeps, ownNames);
    commits = squash.expansion.commits;
    caveats.push(...squash.caveats);
    log.push(...squash.log);

    // 2. GitHub, only when some commit was written by an agent and has no owner yet.
    const lookups = new Map<string, string[]>();
    for (const c of attribute(commits, squash.expansion.prs, identity, opts.extraAgents)) {
      if (c.owner !== 'unattributed' || c.viaSquashOf) continue;
      const repo = repoOf.get(c.sha)!;
      lookups.set(repo, [...(lookups.get(repo) ?? []), c.sha]);
    }
    const readPrs = async (): Promise<Gathered<PullRequestEvent>> => {
      if (!opts.github) return gathered(['github: off']);
      if (lookups.size === 0) return gathered(['github: not needed (no agent-authored commits)']);
      const requests = [...lookups].map(([repoPath, shas]) => ({ repoPath, shas }));
      return optional<PullRequestEvent>(githubConnector(requests, { fetch: deps.fetch, sleep: deps.sleep, runGh: deps.runGh }), ctx);
    };

    // 3. Local agent session logs, line counts and B-sides, read while GitHub answers. Results are
    // joined in a fixed order. Line counts are timed on their own: on a big repo they are the slow part.
    const noGithub = async () => null;
    const candidates = new Map<string, string[]>();
    for (const c of attribute(fileCommits(commits), [], identity, opts.extraAgents)) {
      if (c.owner === 'other') continue;
      const repo = repoOf.get(c.sha)!;
      candidates.set(repo, [...(candidates.get(repo) ?? []), c.sha]);
    }
    const shown = selectedCards({ cards: opts.cards, drop: opts.drop, showSpend: opts.showSpend });
    // The musician match uses B-sides and reviews, and it has to come out the same whichever cards you show.
    const matched = shown.has('musician') || shown.has('liner-sheet');
    const readLines = async () => {
      const out = gathered<never>();
      if (!shown.has('lines')) return { ...out, log: ['lines: not shown'], src: null };
      const t0 = Date.now();
      const src = await readLinesOfCode(candidates, opts.year, opts.github ? access : noGithub, ghDeps, (t, d) =>
        out.caveats.push(d === undefined ? { text: t } : { text: t, detail: d }),
      );
      out.log.push(`lines: ${src ? `${src.fromGithub ? 'git + GitHub' : 'git'} (${((Date.now() - t0) / 1000).toFixed(1)} s)` : 'skipped'}`);
      return { ...out, src };
    };
    const readB = async () => {
      const out = gathered<never>();
      const n = opts.github && (shown.has('b-sides') || matched)
        ? await readBSides(opts.repos, opts.year, access, ghDeps, (t, d) => out.caveats.push(d === undefined ? { text: t } : { text: t, detail: d }))
        : null;
      return { ...out, n };
    };
    // Review counts: a handful of searches, for the reviews card and the musician match.
    const readRev = async () => {
      const out = gathered<never>();
      const reviews = opts.github && (shown.has('reviews') || matched)
        ? await readReviews(opts.year, access, ghDeps, (t, d) => out.caveats.push(d === undefined ? { text: t } : { text: t, detail: d }))
        : null;
      return { ...out, reviews };
    };
    // Which repos are public: asked only for the projects card over two or more repos. Public ones may be named at minimal.
    const readPublic = async () =>
      opts.github && shown.has('projects') && opts.repos.length >= 2 ? readPublicRepos(opts.repos, access, ghDeps) : new Set<string>();
    // Every model's first message: one scan of agentsview's messages (seconds on a large archive), made
    // only when the discography card is shown.
    const readModels = async () => {
      const out = { ...gathered<never>(), uses: null as ModelUse[] | null };
      if (!opts.agents || !opts.agentsview || !shown.has('discography')) return out;
      const t0 = Date.now();
      out.uses = await (deps.modelUses ?? readModelUses)(ctx.home, opts.year);
      const took = ((Date.now() - t0) / 1000).toFixed(1);
      out.log.push(`models: ${out.uses ? `agentsview messages (${took} s)` : 'agentsview messages unreadable'}`);
      return out;
    };
    const [github, agentLogs, loc, bSides, spend, reviews, publicPaths, models] = await Promise.all([
      readPrs(), readSessions(opts, ctx, deps), readLines(), readB(), readSpend(opts, ctx, deps), readRev(), readPublic(), readModels(),
    ]);
    for (const g of [github, agentLogs, loc, bSides, spend, reviews, models]) {
      caveats.push(...g.caveats);
      log.push(...g.log);
    }
    const prs = [...github.events, ...squash.expansion.prs];
    const sessions = agentLogs.events;

    // 4. Numbers, then the privacy filter, then everything that renders.
    const signed = attribute(commits, prs, identity, opts.extraAgents);
    const searched = opts.agents && opts.agentsview ? sessionsToSearch(signed, sessions) : [];
    const subjects = searched.length ? ((await (deps.commitMessages ?? readCommitMessages)(ctx.home, searched)) ?? new Map()) : new Map();
    const shas = searched.length ? ((await (deps.commitShas ?? readCommitShas)(ctx.home, searched)) ?? new Map()) : new Map();
    const branches = new Map(squash.expansion.branches);
    for (const repo of opts.repos) for (const [sha, agent] of await agentBranchCommits(repo, ownNames())) branches.set(sha, agent);
    // The counters behind the caveat below count commits once: the expanded squash commits are credited apart.
    const credit = creditFromSessions(countedCommits(signed), sessions, subjects, branches, shas);
    const squashed = signed.filter((c) => c.squashedInto !== undefined);
    const attributed = squashed.length ? [...credit.commits, ...creditFromSessions(squashed, sessions, subjects, branches, shas).commits] : credit.commits;
    // Lines stay with the squash commit: the commits inside it have no files here.
    const counted = fileCommits(attributed).filter((c) => c.owner === 'you').map((c) => c.sha);
    const named = credit.bySha + credit.byLink + credit.byBranch + credit.bySubject;
    if (named + credit.unclear + credit.alsoCredited > 0) {
      caveats.push({
        text: `${plural(named + credit.unclear, 'commit')} with no agent signature credited from agent sessions and branches`,
        detail: `${fmt(credit.bySha)} matched by commit ID, ${fmt(credit.bySubject)} matched an agent's own git commit command, ${fmt(credit.byLink)} linked a Claude cloud session, ${fmt(credit.byBranch)} came from an agent's cloud branch, ${fmt(credit.unclear)} had an agent session open but no sign of which agent (credited to "an agent"); ${fmt(credit.alsoCredited)} signed commits also credited to the agent that ran them`,
      });
    }
    const diagnosis = diagnoseNoAgent({ commits: countedCommits(attributed), sessions, agentsRead: opts.agents });
    caveats.push(...diagnosis.caveats);
    // Claude cloud sessions known only from the links in your commits. They join the session numbers, but
    // not crediting or the diagnosis above: a span between two commits says nothing about the commits in it.
    const linked = opts.agents ? sessionsFromCommitLinks(countedCommits(signed)) : [];
    const merged = linked.length ? dedupeSessions([...sessions, ...linked]) : sessions;
    const onlyLinked = merged.filter((s) => s.source === 'commit-link').length;
    if (opts.agents) log.push(`commit-links: ${fmt(onlyLinked)}`);
    if (onlyLinked > 0) {
      caveats.push({
        text: `${plural(onlyLinked, 'Claude cloud session')} found only from links in your commits; their hours run from first to last commit, so they undercount`,
      });
    }

    const stats = computeStats({
      year: opts.year,
      commits: attributed,
      sessions: merged,
      caveats,
      now: (deps.now ?? (() => new Date()))(),
      lines: totalLines(loc.src, counted),
      bSides: bSides.n,
      spend: spend.spend,
      tickets,
      reviews: reviews.reviews,
      publicRepos: publicNames(commits, repoOf, publicPaths),
      modelUses: models.uses,
    });
    deps.onStats?.(stats);
    // Each level gets its own filtered copy, cards, page, PNGs and video, from the stats computed once.
    // One level writes into --out itself; several write into --out/<level>.
    const root = resolve(cwd, opts.out ?? `mergetape-${opts.year}`);
    const meta = { displayName, year: opts.year, genre: opts.genre };
    const several = opts.levels.length > 1;
    if (several) await clearTopLevel(root, opts.year);
    const decks: { level: ShareLevel; out: string; cards: Card[]; video: string }[] = [];
    for (const level of opts.levels) {
      const shareable = filterStats(stats, level, { showSpend: opts.showSpend });
      const cards = buildCards(shareable, {
        displayName, drop: opts.drop, cards: opts.cards, opusTitle: opts.opusTitle, artists: opts.artists, showSpend: opts.showSpend, genre: opts.genre,
      });
      deps.onCards?.(cards, level);
      const out = several ? join(root, level) : root;
      await writeOutputs(out, cards, renderHtml(cards, meta), opts.genre);
      const video = await writeVideo(out, cards, meta, opts.video, env, io, deps, several ? level : null, (p) => displayPath(cwd, p));
      decks.push({ level, out, cards, video });
    }
    const { cards, out } = decks[0]!;

    // 5. Summary. It obeys the strictest sharing level: terminal output gets pasted into chats and issues.
    const full = opts.share === 'full';
    const c = stats.commits;
    const lines = [`mergetape ${opts.year} · ${displayName}`, ''];
    if (c.total === 0) {
      lines.push(`No commits by you in ${opts.year} in the repos read; the hero card is skipped.`);
      const who = [...identity.emails, ...identity.names];
      lines.push(
        full
          ? `Matched as you: ${who.join(', ')}. Add aliases with --email.`
          : `Matched as you: ${plural(identity.emails.length, 'email')} and ${plural(identity.names.length, 'name')} (listed with --share full). Add aliases with --email.`,
      );
    } else {
      lines.push(
        `${fmt(c.total)} commits: ${fmt(c.withAgents)} with your agents, ${fmt(c.agentAuthored)} by your agents, ${fmt(c.solo)} with no agent on record`,
      );
      if (diagnosis.summary) lines.push(diagnosis.summary);
    }
    const contributors = full && stats.lines ? linesContributors(loc.src, counted) : null;
    if (contributors) {
      const list = (xs: [string, number][]) => xs.map(([k, n]) => `${k} ${fmt(n)}`).join(' · ');
      if (contributors.folders.length) lines.push(`Lines written by folder: ${list(contributors.folders)}`);
      if (contributors.extensions.length) lines.push(`Lines written by extension: ${list(contributors.extensions)}`);
    }
    if (stats.tickets) {
      const t = stats.tickets;
      lines.push(`${plural(t.completed, 'ticket')} shipped, ${fmt(t.withAgents)} with your agents${t.medianDays === null ? '' : `, ${t.medianDays} days median to done`}`);
    } else if (tickets) lines.push(`No tickets of yours completed in ${opts.year} in the tickets files; add --tracker-name if the tracker spells your name differently.`);
    if (c.unattributedAgent > 0) lines.push(`${fmt(c.unattributedAgent)} unattributed agent commits (no person found who opened their pull request)`);
    lines.push(`Sources: ${log.join(' · ')}`);
    const cardList = (ks: Card[]) => ks.map((k) => k.id).join(', ') || 'none';
    if (several) {
      lines.push(`Sharing levels: ${opts.levels.join(', ')} (this summary follows ${opts.share})`);
      const sameCards = decks.every((d) => cardList(d.cards) === cardList(cards));
      if (sameCards) lines.push(`Cards (${cards.length}): ${cardList(cards)}`);
      else for (const d of decks) lines.push(`Cards at ${d.level} (${d.cards.length}): ${cardList(d.cards)}`);
    } else {
      lines.push(`Sharing level: ${opts.share}`);
      lines.push(`Cards (${cards.length}): ${cardList(cards)}`);
    }
    const notes = caveatLines(caveats, opts.share);
    if (notes.length) lines.push('Caveats:', ...notes.map((m) => `  - ${m}`));
    if (several) {
      lines.push(`Wrote one folder per level, each with index.html and PNG cards in cards/: ${decks.map((d) => `${d.level} ${displayPath(cwd, d.out)}`).join(' · ')}`);
      lines.push(...new Set(decks.map((d) => d.video)));
    } else {
      lines.push(`Wrote ${displayPath(cwd, join(out, 'index.html'))} and ${cards.length * 2} PNG cards in ${displayPath(cwd, join(out, 'cards'))}`);
      lines.push(decks[0]!.video);
    }
    io.stdout.write(lines.join('\n') + '\n');
    return 0;
  } catch (err) {
    if (err instanceof TicketsFileError) {
      io.stderr.write(`${err.message}\n`);
      return 2;
    }
    if (err instanceof NotAGitRepoError) {
      io.stderr.write(`${err.message}\n`);
      return 1;
    }
    io.stderr.write(`mergetape failed: ${(err as Error).message}\n`);
    return 1;
  }
}

function isEntryPoint(): boolean {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  main(process.argv.slice(2), process.env, { stdout: process.stdout, stderr: process.stderr }).then(
    (code) => {
      process.exitCode = code;
    },
    (err: unknown) => {
      process.stderr.write(`mergetape failed: ${(err as Error).message}\n`);
      process.exitCode = 1;
    },
  );
}
