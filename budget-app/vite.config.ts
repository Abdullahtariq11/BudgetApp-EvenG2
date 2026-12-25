import { defineConfig } from 'vite'
import { voice } from './voice/server.ts'

export default defineConfig({
  plugins: [voice()],
  server: { host: true, port: 5173 },
  build: { target: 'esnext' },
})
