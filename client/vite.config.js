
import { defineConfig } from 'vite'
import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import leadsHandler from './api/leads.js'

const serverOnlyLeadVariables = [
  'LEAD_INTEGRATION_API_KEY',
  'TURNSTILE_SECRET_KEY',
  'ZAMEENAI_API_BASE_URL',
]

function localLeadFunction() {
  return {
    name: 'zameenai-local-lead-function',
    configureServer(server) {
      server.middlewares.use('/api/leads', (req, res, next) => {
        if (req.method !== 'POST') return next()
        return leadsHandler(req, res).catch(next)
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  for (const name of serverOnlyLeadVariables) {
    if (!process.env[name] && env[name]) process.env[name] = env[name]
  }

  return {
    plugins: [react(), tailwindcss(), localLeadFunction()],
    server: env.VITE_DEV_API_PROXY_TARGET ? {
      proxy: { '/api': { target: env.VITE_DEV_API_PROXY_TARGET, changeOrigin: true } },
    } : undefined,
  }
})
