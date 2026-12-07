import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // End-to-end tests render every card; several times over, which can take minutes on a busy machine.
    testTimeout: 300_000,
    // Session dates use the machine's time zone; pin it so expectations don't depend on where tests run.
    env: { TZ: 'UTC' },
    // Tests build agentsview fixtures with node:sqlite, which Node 22 flags as experimental on import.
    poolOptions: { forks: { execArgv: ['--disable-warning=ExperimentalWarning'] } },
  },
});
