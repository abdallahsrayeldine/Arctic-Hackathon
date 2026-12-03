import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["tests/**/*.test.ts", "src/**/*.test.ts"], setupFiles: ["tests/setup.ts"], fileParallelism: false, testTimeout: 20_000, hookTimeout: 20_000 } });
