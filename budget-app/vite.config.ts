import { defineConfig } from 'vite'
import app from './app.json'
import { voice } from './voice/server.ts'

export default defineConfig({
  plugins: [voice()],
  define: { __APP_VERSION__: JSON.stringify(app.version) },
  server: { host: true, port: 5173 },
  build: { target: 'esnext' },
})
