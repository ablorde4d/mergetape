import type { AttributedCommit } from './attribute.js';
import type { Caveat } from './caveats.js';
import type { AgentSessionEvent, AgentSessionSource } from './events.js';

/** Of your commits with no agent on record, this share or more predating every agent log gets a caveat. */
export const PREDATE_SHARE = 0.2;
/** Of all your commits, this share or more with no agent on record gets the general caveat. */
export const NO_AGENT_SHARE = 0.3;

const SOURCE_NAMES: Record<AgentSessionSource, string> = {
  agentsview: 'agentsview',
  'claude-code': 'Claude Code',
  codex: 'Codex',
  gemini: 'Gemini CLI',
  antigravity: 'Antigravity',
  file: 'sessions files',
  'commit-link': 'commit links',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Oct 12", in UTC: the year is the run's own. */
const shortDate = (ms: number) => {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};
const pct = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;

export type NoAgentDiagnosis = {
  /** The earliest session read from each source, earliest first. */
  logStarts: { source: AgentSessionSource; startedAt: number }[];
  /** Your commits with no agent on record, and how many of them predate the earliest agent log. */
  noAgent: number;
  predating: number;
  /** One line for the terminal summary, or null with nothing to explain. Dates and percentages only. */
  summary: string | null;
  caveats: Caveat[];
};

/**
 * Why commits have no agent on record: dates and shares only, safe at every sharing level.
 * `commits` are attributed and credited; `sessions` are every session read (connectors return the
 * run's year only, so "earliest" means the earliest this year); `agentsRead` is false with --no-agents.
 */
export function diagnoseNoAgent(input: { commits: AttributedCommit[]; sessions: AgentSessionEvent[]; agentsRead: boolean }): NoAgentDiagnosis {
  const mine = input.commits.filter((c) => c.owner === 'you');
  const solo = mine.filter((c) => c.mode === 'solo');
  const first = new Map<AgentSessionSource, number>();
  for (const s of input.sessions) {
    const t = Date.parse(s.startedAt);
    if (Number.isNaN(t)) continue;
    if (!first.has(s.source) || t < first.get(s.source)!) first.set(s.source, t);
  }
  const logStarts = [...first].map(([source, startedAt]) => ({ source, startedAt })).sort((a, b) => a.startedAt - b.startedAt);
  const earliest = logStarts[0]?.startedAt ?? null;
  const predating = earliest === null ? 0 : solo.filter((c) => Date.parse(c.authoredAt) < earliest).length;
  const out: NoAgentDiagnosis = { logStarts, noAgent: solo.length, predating, summary: null, caveats: [] };
  if (solo.length === 0) return out;

  if (logStarts.length) {
    const starts = logStarts.map((l) => `${SOURCE_NAMES[l.source]} ${shortDate(l.startedAt)}`).join(' · ');
    out.summary = `Agent logs start: ${starts}; ${pct(predating, solo.length)} of your commits with no agent on record predate them`;
  }

  let explained = false;
  if (logStarts.length === 0) {
    out.caveats.push({
      text: input.agentsRead
        ? 'No agent sessions were found, so agent work without a co-author line could not be credited'
        : 'Agent sessions were not read (--no-agents), so agent work without a co-author line could not be credited',
    });
    explained = true;
  } else if (predating / solo.length >= PREDATE_SHARE) {
    const hint = first.has('claude-code')
      ? "Claude Code keeps 30 days of logs by default; agentsview or Claude Code's `cleanupPeriodDays` setting keep a full year"
      : 'Older agent logs were removed or are on another machine (`mergetape export` there, then --sessions-file)';
    out.caveats.push({
      text: `${pct(predating, solo.length)} of commits with no agent on record predate your earliest agent log (${shortDate(earliest!)}). ${hint}`,
    });
    explained = true;
  }
  if (!explained && solo.length / mine.length >= NO_AGENT_SHARE) {
    out.caveats.push({
      text: `${pct(solo.length, mine.length)} of your commits have no agent on record: hand-written code, agent edits you committed yourself, tools that leave no log, or another machine (\`mergetape export\` there)`,
    });
  }
  return out;
}
