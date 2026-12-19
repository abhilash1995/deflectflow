import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// GitHub Pages serves the app from https://<user>.github.io/deflectflow/,
// so production builds use that subpath. Local dev stays at /.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? (process.env.VITE_BASE ?? '/deflectflow/') : '/',
  plugins: [react(), tailwindcss()],
}))
