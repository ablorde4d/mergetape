import { describe, expect, it } from 'vitest';
import type { AttributedCommit } from '../src/attribute.js';
import { buildCards } from '../src/cards.js';
import { projectStats } from '../src/projects.js';
import { filterStats } from '../src/share.js';
import { toHtml } from '../src/render/nodes.js';
import { renderPng } from '../src/render/png.js';
import { visualNode } from '../src/render/visuals.js';
import { sensitiveStats } from './fixtures/stats.js';

const commit = (repo: string, month: number, over: Partial<AttributedCommit> = {}): AttributedCommit => ({
  kind: 'commit', repo, sha: `${repo}-${month}-${Math.random()}`, subject: 'feat: x', authorName: 'Ada', authorEmail: 'ada@example.com',
  authoredAt: `2026-${String(month).padStart(2, '0')}-10T10:00:00+00:00`, isMerge: false, coAuthors: [], files: [],
  owner: 'you', mode: 'solo', agents: [], models: [], customModels: [], ...over,
});
const withAgent = (agents: string[]) => ({ mode: 'with-agent' as const, agents });

describe('projectStats', () => {
  it('repos when there are two or more: top five by commits, span, agent share and lead agent', () => {
    const mine = [
      commit('app', 3, withAgent(['Codex'])), commit('app', 7, withAgent(['Codex', 'Claude'])), commit('app', 5, withAgent(['Claude'])),
      commit('app', 4, withAgent(['Codex'])), commit('app', 6),
      ...['b', 'c', 'd', 'e', 'f'].flatMap((r, i) => Array.from({ length: 4 - Math.min(i, 3) }, () => commit(r, 2 + i))),
    ];
    const p = projectStats(mine, { publicRepos: new Set(['app']) })!;
    expect(p.source).toBe('repos');
    expect(p.total).toBe(6);
    expect(p.rows.map((r) => r.name)).toEqual(['app', 'b', 'c', 'd', 'e']);
    expect(p.rows[0]).toEqual({ name: 'app', public: true, commits: 5, agentShare: 80, firstMonth: 3, lastMonth: 7, leadAgent: 'Codex' });
    expect(p.rows[1]).toMatchObject({ public: false, firstMonth: 2, lastMonth: 2, leadAgent: null, agentShare: 0 });
  });

  it('a lead-agent tie goes to the name first in the alphabet', () => {
    const p = projectStats([commit('a', 1, withAgent(['Codex'])), commit('a', 1, withAgent(['Claude'])), commit('b', 1)])!;
    expect(p.rows[0]!.leadAgent).toBe('Claude');
  });

  it('one repo: the projects of the tickets your commits name, when a tickets file gives them', () => {
    const mine = [
      commit('app', 1, { subject: 'feat: EX-1 a' }), commit('app', 2, { subject: 'fix: EX-1 b' }), commit('app', 3, { subject: 'feat: EX-2 c' }),
      commit('app', 4, { subject: 'docs: readme' }),
    ];
    const p = projectStats(mine, { ticketProjects: new Map([['EX-1', 'Web'], ['EX-2', 'Mobile']]) })!;
    expect(p).toMatchObject({ source: 'tickets', total: 2 });
    expect(p.rows.map((r) => [r.name, r.commits])).toEqual([['Web', 2], ['Mobile', 1]]);
  });

  it('a repo with 90% or more of your commits gives way to ticket projects; under 90%, repos', () => {
    const tickets = new Map([['EX-1', 'Web'], ['EX-2', 'Mobile']]);
    const app = [
      ...Array.from({ length: 6 }, (_, i) => commit('app', 1 + i, { subject: 'feat: EX-1 a' })),
      ...Array.from({ length: 3 }, (_, i) => commit('app', 1 + i, { subject: 'fix: EX-2 b' })),
    ];
    const dominant = projectStats([...app, commit('side', 2)], { ticketProjects: tickets })!;
    expect(dominant).toMatchObject({ source: 'tickets', total: 2 });
    expect(dominant.rows.map((r) => r.name)).toEqual(['Web', 'Mobile']);
    const spread = projectStats([...app, commit('side', 2), commit('side', 3)], { ticketProjects: tickets })!;
    expect(spread.source).toBe('repos');
  });

  it('a dominant repo stays by repo when tickets name fewer than two projects', () => {
    const app = Array.from({ length: 9 }, (_, i) => commit('app', 1 + i, { subject: 'feat: EX-1 a' }));
    expect(projectStats([...app, commit('side', 2)], { ticketProjects: new Map([['EX-1', 'Web']]) })!.source).toBe('repos');
    expect(projectStats([...app, commit('side', 2)])!.source).toBe('repos');
  });

  it('else its top-level folders; null with nothing to group', () => {
    const files = (...paths: string[]) => ({ files: paths.map((path) => ({ path })) });
    const mine = [commit('app', 1, files('web/a.ts', 'web/b.ts', 'api/x.py')), commit('app', 2, files('web/c.ts')), commit('app', 3, files('README.md'))];
    const p = projectStats(mine, { ticketProjects: new Map([['EX-9', 'Unused']]) })!;
    expect(p).toMatchObject({ source: 'folders', total: 2 });
    expect(p.rows.map((r) => [r.name, r.commits])).toEqual([['web', 2], ['api', 1]]);
    expect(projectStats([commit('app', 1, files('README.md'))])).toBeNull();
  });
});

describe('projects through the share filter and the card', () => {
  it('minimal: only a public repo keeps its name; private repos are numbered, unknown lead agents dropped', () => {
    const f = filterStats(sensitiveStats(), 'minimal');
    expect(f.projects!.rows.map((r) => [r.name, r.leadAgent])).toEqual([['private repo 1', 'Claude'], ['open-tool', null], ['private repo 2', null]]);
    const card = buildCards(f, { displayName: 'Ada', drop: [], cards: ['projects'] })[0]!;
    expect(card).toMatchObject({ label: 'YOUR ALBUMS', big: '7 albums', caption: 'where your year went', footer: 'by your commits, from repos' });
    expect(card.visual).toEqual({
      kind: 'meters',
      rows: [
        { label: 'private repo 1', value: 9000 / 15400, note: '58%', meta: 'Jan–Dec · 80% agents · feat. Claude' },
        { label: 'open-tool', value: 4000 / 15400, note: '26%', meta: 'Mar–Jul · 60% agents' },
        { label: 'private repo 2', value: 2400 / 15400, note: '16%', meta: 'May · 0% agents' },
      ],
    });
  });

  it('minimal: one private repo is "a private repo"; folders and ticket projects are "project N"; the headline is the count, even for a public top repo', () => {
    const st = sensitiveStats();
    st.projects = { ...st.projects!, rows: [st.projects!.rows[1]!, st.projects!.rows[0]!] };
    const f = filterStats(st, 'minimal');
    expect(f.projects!.rows.map((r) => r.name)).toEqual(['open-tool', 'a private repo']);
    expect(buildCards(f, { displayName: 'Ada', drop: [], cards: ['projects'] })[0]).toMatchObject({ big: '7 albums', caption: 'where your year went' });
    for (const source of ['folders', 'tickets'] as const) {
      st.projects = { ...st.projects!, source, rows: st.projects!.rows.map((r) => ({ ...r, public: false })) };
      expect(filterStats(st, 'minimal').projects!.rows.map((r) => r.name)).toEqual(['project 1', 'project 2']);
    }
  });

  it('standard and full: every name', () => {
    for (const level of ['standard', 'full'] as const) {
      const f = filterStats(sensitiveStats(), level);
      expect(f.projects!.rows.map((r) => r.name)).toEqual(['private-repo', 'open-tool', 'ACME-CORP-SECRET-site']);
      expect(buildCards(f, { displayName: 'Ada', drop: [], cards: ['projects'] })[0]!.big).toBe('7 albums');
    }
  });
});

describe('the albums card layout', () => {
  const LONG = 'Northwind Ledger Migration — phase 7 → phase 12, the long tail of the platform cut-over';
  const deck = (rows: { agentShare: number }[]) => {
    const st = sensitiveStats();
    st.projects = {
      source: 'repos', total: rows.length,
      rows: rows.map((r, i) => ({ name: i === 0 ? LONG : `repo-${i}`, public: false, commits: 6000 - i * 1000, firstMonth: 6, lastMonth: 10, leadAgent: 'Claude', ...r })),
    };
    return buildCards(filterStats(st, 'standard'), { displayName: 'Ada', drop: [], cards: ['projects'] })[0]!;
  };
  type Tree = { type: string; props: { style?: Record<string, unknown>; children?: unknown } };
  const kids = (n: Tree): Tree[] => (Array.isArray(n.props.children) ? n.props.children : n.props.children === undefined ? [] : [n.props.children]).filter((k): k is Tree => typeof k === 'object');
  const find = (n: Tree, test: (n: Tree) => boolean): Tree[] => [...(test(n) ? [n] : []), ...kids(n).flatMap((k) => find(k, test))];

  it('a very long project name: the headline is the count, the label is cut to one line, and the meta sits under the bar', () => {
    expect(LONG.length).toBeGreaterThanOrEqual(60);
    const card = deck([{ agentShare: 100 }, { agentShare: 100 }, { agentShare: 100 }]);
    expect(card.big).toBe('3 albums');
    expect(card.caption).toBe('where your year went');
    const v = card.visual as Extract<NonNullable<typeof card.visual>, { kind: 'meters' }>;
    expect(v.rows[0]).toMatchObject({ label: LONG, note: expect.stringMatching(/^\d+%$/), meta: 'Jun–Oct · feat. Claude' });

    const tree = visualNode(v, { width: 904, height: 700, text: 30 }) as Tree;
    const [label] = find(tree, (n) => n.props.children === LONG);
    expect(label!.props.style).toMatchObject({ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 });
    // Each row is a column: label line, bar, meta. The meta is never in the label's line.
    const rowsOf = kids(tree);
    expect(rowsOf).toHaveLength(3);
    for (const r of rowsOf) {
      expect(r.props.style!.flexDirection).toBe('column');
      const [line, bar, meta] = kids(r);
      expect(find(line!, (n) => typeof n.props.children === 'string' && String(n.props.children).includes('feat. Claude'))).toEqual([]);
      expect(kids(bar!)).toHaveLength(1);
      expect(find(meta!, (n) => n.props.children === 'Jun–Oct · feat. Claude')).toHaveLength(1);
    }

    const html = toHtml(visualNode(card.visual!, { width: 904, height: 700, text: 30 }));
    const cell = new RegExp(`<div style="([^"]*)">${LONG.replace(/[—→]/g, '.')}</div>`).exec(html);
    expect(cell?.[1]).toContain('text-overflow:ellipsis');
    expect(cell?.[1]).toContain('white-space:nowrap');
    expect(cell?.[1]).toContain('display:block');
  });

  it('one agent share for every row is said once, in the footer; mixed shares stay on each row', () => {
    expect(deck([{ agentShare: 100 }, { agentShare: 100 }]).footer).toBe('by commits · all made with your agents');
    expect(deck([{ agentShare: 40 }, { agentShare: 40 }]).footer).toBe('by commits · 40% with your agents');
    expect(deck([{ agentShare: 0 }]).footer).toBe('by commits · none with your agents');
    const mixed = deck([{ agentShare: 100 }, { agentShare: 30 }]);
    expect(mixed.footer).toBe('by your commits, from repos');
    expect((mixed.visual as { rows: { meta?: string }[] }).rows.map((r) => r.meta)).toEqual(['Jun–Oct · 100% agents · feat. Claude', 'Jun–Oct · 30% agents · feat. Claude']);
    expect(deck([{ agentShare: 100 }]).big).toBe('1 album');
  });

  it('meters without meta (the musician runners-up) keep their one-line layout', () => {
    const tree = visualNode({ kind: 'meters', rows: [{ label: 'T-Pain', value: 0.8, note: '1.20×' }] }, { width: 904, height: 700, text: 30 }) as Tree;
    expect(find(tree, (n) => n.props.style?.textOverflow === 'ellipsis')).toEqual([]);
  });

  it('renders the long-name card as PNG at both sizes', async () => {
    const card = deck([{ agentShare: 100 }, { agentShare: 100 }, { agentShare: 100 }, { agentShare: 100 }, { agentShare: 100 }]);
    for (const s of ['square', 'story'] as const) expect((await renderPng(card, s)).readUInt32BE(16)).toBe(1080);
  });
});
