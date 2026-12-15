import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: [
    { find: /^@core\/(.+)$/, replacement: fileURLToPath(new URL('./packages', import.meta.url)) + '/$1/src/index.ts' },
    { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
  ] },
  test: { include: ['tests/**/*.test.ts'] },
});
