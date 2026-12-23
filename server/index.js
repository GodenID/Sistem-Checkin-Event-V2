import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { WebSocketServer } from 'ws'
import { initDb, pool } from './db.js'
import { createApiRouter } from './routes.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const distDir = join(__dirname, '..', 'dist')
const port = Number(process.env.PORT) || 3000

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL belum diset.')
  process.exit(1)
}

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '8mb' }))

const server = createServer(app)
const wss = new WebSocketServer({ server, path: '/ws' })

function broadcast(scopes) {
  const message = JSON.stringify({ type: 'invalidate', scopes })
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(message)
  }
}

wss.on('connection', (socket) => {
  socket.send(JSON.stringify({ type: 'ready' }))
})

app.use('/api', createApiRouter({ broadcast }))

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({ ok: true })
  } catch {
    res.status(503).json({ ok: false })
  }
})

app.use(express.static(distDir, { index: false, extensions: [] }))

const pageRoutes = {
  '/': 'index.html',
  '/backdoor': 'backdoor/index.html',
  '/scan': 'scan/index.html',
  '/display': 'display/index.html',
  '/404': '404.html',
}

for (const [route, file] of Object.entries(pageRoutes)) {
  const paths = route === '/' ? ['/'] : [route, `${route}/`]
  app.get(paths, (req, res) => {
    res.set('Cache-Control', 'no-store')
    res.sendFile(join(distDir, file))
  })
}

app.use((req, res) => {
  res.set('Cache-Control', 'no-store')
  res.status(404).sendFile(join(distDir, '404.html'))
})

app.use((error, req, res, next) => {
  console.error(error)
  if (res.headersSent) return next(error)
  res.status(500).json({ error: 'Terjadi kesalahan pada server' })
})

initDb()
  .then(() => {
    server.listen(port, '0.0.0.0', () => {
      console.log(`GATEON server berjalan di port ${port}`)
    })
  })
  .catch((error) => {
    console.error('Gagal memulai server:', error)
    process.exit(1)
  })

process.on('SIGTERM', () => {
  server.close(() => pool.end())
})
