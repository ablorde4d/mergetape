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
