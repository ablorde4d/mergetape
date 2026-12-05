import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['scripts/benchCodexPrompts.ts', 'scripts/benchSquash.ts'], testTimeout: 900_000 } });
