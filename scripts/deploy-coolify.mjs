#!/usr/bin/env node
/**
 * Deploy GATEON ke Coolify sebagai aplikasi Dockerfile self-contained.
 *
 * Pemakaian (PowerShell):
 *   $env:COOLIFY_TOKEN="4|..." ; node scripts/deploy-coolify.mjs
 *
 * Token hanya dibaca dari environment, tidak disimpan di file.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, posix, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const MCP_URL = process.env.COOLIFY_MCP_URL || 'http://165.101.18.113:8000/mcp'
const API_URL = process.env.COOLIFY_API_URL || 'http://165.101.18.113:8000/api/v1'
const TOKEN = process.env.COOLIFY_TOKEN

const PROJECT_UUID = process.env.COOLIFY_PROJECT_UUID || 'f0qmjddftbgu4ba14ngbalc3'
const SERVER_UUID = process.env.COOLIFY_SERVER_UUID || 'zwc4g8okg4ww84gcsw4gcc0k'
const DESTINATION_UUID = process.env.COOLIFY_DESTINATION_UUID || 'm8os8ocwwsssg4k0g888c0s4'
const DATABASE_UUID = process.env.COOLIFY_DATABASE_UUID || 'jzzc4gpweotlpyd9hkejj8sa'
const APP_NAME = process.env.COOLIFY_APP_NAME || 'gateon-app'

const IGNORED_DIRS = new Set(['node_modules', 'dist', '.git', 'scripts', 'deploy'])
const IGNORED_FILES = new Set(['branding.png', 'package-lock.json', 'README.md', 'Dockerfile', '.dockerignore', '.gitignore'])

if (!TOKEN) {
  console.error('COOLIFY_TOKEN belum diset. Contoh (PowerShell):')
  console.error('  $env:COOLIFY_TOKEN="4|..." ; node scripts/deploy-coolify.mjs')
  process.exit(1)
}

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    if (IGNORED_DIRS.has(name) || name.startsWith('.')) continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) {
      walk(full, files)
    } else if (!IGNORED_FILES.has(name)) {
      files.push(relative(root, full).split('\\').join('/'))
    }
  }
  return files
}

function buildDockerfile(files) {
  const lines = ['FROM node:22-alpine AS build', 'WORKDIR /app']
  for (const rel of files) {
    const base64 = readFileSync(join(root, rel)).toString('base64')
    const dir = posix.dirname(rel)
    if (dir !== '.') lines.push(`RUN mkdir -p "${dir}"`)
    lines.push(`RUN printf '%s' '${base64}' | base64 -d > "${rel}"`)
  }
  lines.push(
    'RUN npm install --no-audit --no-fund',
    'RUN npm run build',
    '',
    'FROM node:22-alpine AS runtime',
    'WORKDIR /app',
    'ENV NODE_ENV=production',
    'COPY package.json ./package.json',
    'RUN npm install --omit=dev --no-audit --no-fund',
    'COPY --from=build /app/dist ./dist',
    'COPY --from=build /app/server ./server',
    'COPY --from=build /app/src/shared ./src/shared',
    'EXPOSE 3000',
    'CMD ["node", "server/index.js"]',
  )
  return lines.join('\n')
}

async function mcpCall(name, args) {
  const response = await fetch(MCP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${TOKEN}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  })
  const text = await response.text()
  let payload
  if ((response.headers.get('content-type') ?? '').includes('text/event-stream')) {
    const dataLine = text
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter(Boolean)
      .pop()
    payload = JSON.parse(dataLine ?? '{}')
  } else {
    payload = JSON.parse(text)
  }
  if (payload.error) throw new Error(payload.error.message ?? 'MCP error')
  const content = payload.result?.content ?? []
  const joined = content.map((part) => part.text ?? '').join('\n')
  try {
    return JSON.parse(joined)
  } catch {
    return { text: joined }
  }
}

async function main() {
  const files = walk(root)
  console.log(`Mengemas ${files.length} file ke Dockerfile self-contained…`)
  const dockerfile = buildDockerfile(files)
  const dockerfileBase64 = Buffer.from(dockerfile, 'utf8').toString('base64')
  console.log(`Ukuran Dockerfile: ${(dockerfile.length / 1024).toFixed(1)} KB`)

  const created = await mcpCall('create_application', {
    action: 'dockerfile',
    data: {
      project_uuid: PROJECT_UUID,
      environment_name: 'production',
      server_uuid: SERVER_UUID,
      destination_uuid: DESTINATION_UUID,
      name: APP_NAME,
      dockerfile: dockerfileBase64,
      ports_exposes: '3000',
      autogenerate_domain: true,
    },
  })

  const appUuid = created?.data?.uuid ?? created?.uuid
  if (!appUuid) {
    throw new Error(`Gagal membuat aplikasi: ${JSON.stringify(created).slice(0, 600)}`)
  }
  console.log(`Aplikasi dibuat: ${appUuid}`)

  const dbResponse = await fetch(`${API_URL}/databases/${DATABASE_UUID}`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${TOKEN}` },
  })
  const dbPayload = await dbResponse.json()
  const databaseUrl = (dbPayload.data ?? dbPayload).internal_db_url
  if (!databaseUrl) throw new Error('internal_db_url database tidak tersedia.')

  const envs = [
    ['DATABASE_URL', databaseUrl, { is_runtime: true, is_buildtime: false }],
    ['PORT', '3000', { is_runtime: true, is_buildtime: false }],
    ['APP_TIMEZONE', 'Asia/Jakarta', { is_runtime: true, is_buildtime: false }],
  ]
  for (const [key, value, flags] of envs) {
    try {
      await mcpCall('manage_env', {
        action: 'create',
        resource: 'application',
        uuid: appUuid,
        data: { key, value, is_literal: true, ...flags },
      })
    } catch {
      await mcpCall('manage_env', {
        action: 'update',
        resource: 'application',
        uuid: appUuid,
        data: { key, value, is_literal: true, ...flags },
      })
    }
    console.log(`Env ${key} diset.`)
  }

  await mcpCall('deploy', { uuid: appUuid })
  console.log('Deployment diantrekan. Pantau log build di Coolify.')
  console.log(`App UUID: ${appUuid}`)
  console.log('Domain/URL aplikasi bisa dilihat di Coolify setelah deployment berjalan.')
}

main().catch((error) => {
  console.error('Deploy gagal:', error.message)
  process.exit(1)
})
