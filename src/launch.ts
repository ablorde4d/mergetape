import type { AgentSessionEvent, Launch } from './events.js';

/**
 * Who started a session, from a reader's own signal (`agent` or `auto`) or, without one, `you` for a
 * top-level session whose source recorded a typed first prompt. Anything else is unknown: never guessed.
 */
export function launchOf(signal: 'agent' | 'auto' | undefined, topLevel: boolean, firstMessage: unknown): Launch | undefined {
  if (signal) return signal;
  return topLevel && typeof firstMessage === 'string' && firstMessage.trim() !== '' ? 'you' : undefined;
}

/** The `launch` field to spread into an event: absent when unknown. */
export const launchField = (launch: Launch | undefined): Pick<AgentSessionEvent, 'launch'> => (launch ? { launch } : {});

/**
 * A one-prompt session started programmatically (Claude Code's `sdk-cli` entrypoint: `claude -p` or the
 * Agent SDK) is a script's run, not a session you opened: hooks, reviewers, ingest pipelines and
 * orchestrators start thousands of them. With more prompts someone kept talking to it, so it stays yours.
 */
export const isScriptedOneShot = (entrypoint: unknown, prompts: number | null | undefined): boolean =>
  entrypoint === 'sdk-cli' && (prompts ?? 0) <= 1;

/**
 * `--auto-prompt`: a session whose first prompt matches one of the patterns (leading whitespace ignored)
 * was started by an automation, whatever its source says: not top-level, launched `auto`. A session
 * already marked as an agent's keeps that mark.
 */
export function markAutoPrompts(events: AgentSessionEvent[], patterns: RegExp[]): AgentSessionEvent[] {
  if (patterns.length === 0) return events;
  return events.map((e) => {
    const first = typeof e.firstMessage === 'string' ? e.firstMessage.trimStart() : '';
    if (!first || !patterns.some((p) => p.test(first))) return e;
    return { ...e, topLevel: false, launch: e.launch === 'agent' ? 'agent' : 'auto' };
  });
}
