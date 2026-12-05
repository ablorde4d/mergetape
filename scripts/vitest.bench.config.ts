import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['scripts/benchCodexPrompts.ts'], testTimeout: 900_000 } });
