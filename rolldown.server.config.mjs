import { defineConfig } from 'rolldown'

export default defineConfig({
  input: 'server/index.ts',
  platform: 'node',
  output: { file: 'dist-server/server.mjs', format: 'esm', codeSplitting: false },
})
