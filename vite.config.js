import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const STATIC_PAGES = {
  '/backdoor': '/backdoor/index.html',
  '/scan': '/scan/index.html',
  '/display': '/display/index.html',
  '/404': '/404.html',
}

function staticPageRoutes() {
  const rewrite = (server) => {
    server.middlewares.use((req, _res, next) => {
      const [pathname, query] = (req.url ?? '').split('?')
      const target = STATIC_PAGES[pathname.replace(/\/$/, '') || '/']
      if (target) {
        req.url = `${target}${query ? `?${query}` : ''}`
      }
      next()
    })
  }

  return {
    name: 'static-page-routes',
    configureServer: rewrite,
    configurePreviewServer: rewrite,
  }
}

export default defineConfig({
  plugins: [react(), staticPageRoutes()],
  appType: 'mpa',
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
      '/ws': { target: 'ws://localhost:3000', ws: true },
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        backdoor: resolve(import.meta.dirname, 'backdoor/index.html'),
        scan: resolve(import.meta.dirname, 'scan/index.html'),
        display: resolve(import.meta.dirname, 'display/index.html'),
        notFound: resolve(import.meta.dirname, '404.html'),
      },
    },
  },
})
