import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['scripts/examples.ts'], testTimeout: 120_000, env: { TZ: 'UTC' } } });
