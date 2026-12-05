import type { MergetapeEvent } from '../events.js';
import type { Identity } from '../identity.js';

export type ConnectorContext = {
  year: number;
  repos: string[];
  identity: Identity;
  home: string;
  env: Record<string, string | undefined>;
  /** `text` must be generic (see Caveat); repo names, paths and error text go in `detail`. */
  caveat(text: string, detail?: string): void;
};

export type Connector = {
  id: string;
  collect(ctx: ConnectorContext): Promise<MergetapeEvent[]>;
  /** Set by collect: a generic remark for the summary's Sources line (no names, paths or text). */
  note?: string;
};
