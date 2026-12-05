import { branchTickets, sessionRoles, type RoleClass } from './deckStats.js';
import type { AgentSessionEvent, Launch } from './events.js';
import { MAX_SHAS_PER_SESSION, SHORT_SHA, subjectHash } from './sessionCredit.js';
import { isTopLevel } from './sessionStats.js';

/**
 * One line of a `mergetape export` file. It carries what the cards need and nothing you typed or named:
 * no prompt text, branch names, folder paths, hostnames or commit messages. Commits are hashes,
 * branches are the ticket keys found in them, folders are their last part, prompts are role classes.
 */
export type ExportRecord = {
  agent: string;
  id: string;
  startedAt: string;
  endedAt: string | null;
  topLevel: boolean;
  /** Who started the session ("you", "agent" or "auto"), as its source records it; absent when unknown. */
  launchedBy?: Launch;
  prompts: number | null;
  model: string | null;
  /** The last part of the session's folder only. */
  project: string | null;
  /** Role classes of the first prompt; absent when the source can't say what it was. */
  role?: RoleClass[];
  /** Ticket keys in the session's branch; absent when the source can't say what it was. */
  ticketKeys?: string[];
  commitSubjectHashes: string[];
  /** Each model the session used: its first day (a date, no time) and how many messages or turns used it. Absent when unknown. */
  modelUses?: { model: string; first: string; uses: number }[];
  /** The short commit IDs your agents' git commands printed ("[main 1a2b3c4]"): hex only. */
  commitShas: string[];
  /** A random id per export run, so files from two machines can be told apart. */
  machine: string;
};

/** The last part of a folder path, for either kind of slash: an export may come from another OS. */
export function projectName(project: string | null): string | null {
  if (!project) return null;
  return project.split(/[\\/]/).filter(Boolean).pop() ?? null;
}

/**
 * The export chokepoint (gate G0): every field is picked here by name, never spread from the
 * session, so a field added to sessions later stays on this machine until it is added here.
 * `subjects`: the commit subject keys the session ran, and `shas` the commit IDs its tool results printed
 * (both from the agentsview archive), and `models` the session's models when it carries none itself.
 */
export function toExportRecord(
  s: AgentSessionEvent,
  subjects: Iterable<string>,
  machine: string,
  shas: Iterable<string> = [],
  models: { model: string; first: string; uses: number }[] = [],
): ExportRecord {
  const hashes = new Set<string>(s.commitSubjectHashes ?? []);
  for (const k of s.commitSubjects ?? []) hashes.add(subjectHash(k));
  for (const k of subjects) hashes.add(subjectHash(k));
  const role = sessionRoles(s);
  const tickets = branchTickets(s);
  const uses = (s.modelUses?.length ? s.modelUses : models).map((u) => ({ model: u.model, first: u.first.slice(0, 10), uses: u.uses }));
  return {
    agent: s.agent,
    id: s.sessionId,
    startedAt: s.startedAt,
    endedAt: s.endedAt,
    topLevel: isTopLevel(s),
    ...(s.launch ? { launchedBy: s.launch } : {}),
    prompts: typeof s.prompts === 'number' ? s.prompts : null,
    model: s.model,
    project: projectName(s.project),
    ...(role === null ? {} : { role }),
    ...(tickets === null ? {} : { ticketKeys: tickets }),
    ...(uses.length ? { modelUses: uses } : {}),
    commitSubjectHashes: [...hashes].sort(),
    commitShas: [...new Set([...(s.commitShas ?? []), ...shas])].filter((h) => SHORT_SHA.test(h)).sort().slice(0, MAX_SHAS_PER_SESSION),
    machine,
  };
}
