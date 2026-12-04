import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // End-to-end tests render every card; on a busy shared machine they can take over a minute.
    testTimeout: 120_000,
    // Session dates use the machine's time zone; pin it so expectations don't depend on where tests run.
    env: { TZ: 'UTC' },
    // Tests build agentsview fixtures with node:sqlite, which Node 22 flags as experimental on import.
    poolOptions: { forks: { execArgv: ['--disable-warning=ExperimentalWarning'] } },
  },
});
