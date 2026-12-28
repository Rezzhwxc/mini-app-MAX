import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Порт API берём из окружения (.env.local / .env), чтобы dev-proxy совпадал с backend.
  const env = loadEnv(mode, process.cwd(), '')
  const apiPort = env.PORT || '3000'

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: `http://127.0.0.1:${apiPort}`,
          changeOrigin: true,
        },
      },
    },
  }
})
