import type { MergetapeEvent } from '../events.js';
import type { Identity } from '../identity.js';

export type ConnectorContext = {
  year: number;
  repos: string[];
  identity: Identity;
  home: string;
  env: Record<string, string | undefined>;
  caveat(msg: string): void;
};

export type Connector = { id: string; collect(ctx: ConnectorContext): Promise<MergetapeEvent[]> };
