import { afterAll, beforeAll, expect } from 'vitest';

/** Runs the enclosing describe block in an IANA time zone, as if TZ were set on the machine. */
export function useTimeZone(zone: string): void {
  let before: string | undefined;
  beforeAll(() => {
    before = process.env.TZ;
    process.env.TZ = zone;
    // Node re-reads TZ when it is assigned; make sure it did before trusting any date expectation.
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
  });
  afterAll(() => {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });
}
