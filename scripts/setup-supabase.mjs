#!/usr/bin/env node
// Run as: node --env-file=.env scripts/setup-supabase.mjs

import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

const ROOT_DIR = path.resolve(import.meta.dirname, '..')
const MIGRATION_PATH = path.join(ROOT_DIR, 'supabase', 'migrations', '0001_init.sql')
const ENV_LOCAL_PATH = path.join(ROOT_DIR, '.env.local')
const MGMT_API_BASE = 'https://api.supabase.com/v1'

const accessToken = process.env.SUPABASE_ACCESS_TOKEN?.trim()
const projectRef = process.env.SUPABASE_PROJECT_REF?.trim()

if (!accessToken || !projectRef) {
  console.error(
    'Missing required environment variables: SUPABASE_ACCESS_TOKEN and/or SUPABASE_PROJECT_REF.\n' +
      'Run with: node --env-file=.env scripts/setup-supabase.mjs',
  )
  process.exit(1)
}

const results = []

function record(step, ok, detail) {
  results.push({ step, ok, detail })
  const tag = ok ? 'PASS' : 'FAIL'
  console.log(`[${tag}] ${step}${detail ? ` — ${detail}` : ''}`)
}

async function mgmtRequest(endpoint, { method = 'GET', body } = {}) {
  const url = `${MGMT_API_BASE}${endpoint}`
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })

  if (res.status === 401) {
    throw new Error(
      `401 Unauthorized from Supabase Management API (${method} ${endpoint}). ` +
        'Check that SUPABASE_ACCESS_TOKEN in .env is a valid personal access token.',
    )
  }

  if (res.status === 403) {
    throw new Error(
      `403 Forbidden from Supabase Management API (${method} ${endpoint}). ` +
        `Check that SUPABASE_ACCESS_TOKEN has access to project "${projectRef}".`,
    )
  }

  const text = await res.text()
  if (!res.ok) {
    const snippet = text.slice(0, 300).replace(/\s+/g, ' ').trim()
    throw new Error(`HTTP ${res.status} from ${method} ${endpoint}${snippet ? `: ${snippet}` : ''}`)
  }

  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function pickPublicApiKey(keys) {
  if (!Array.isArray(keys)) return null
  const usable = keys.filter(
    (k) =>
      k &&
      typeof k.api_key === 'string' &&
      k.api_key.length > 0 &&
      !k.api_key.includes('•••') &&
      !k.api_key.includes('...'),
  )
  const publishable = usable.find(
    (k) => k.type === 'publishable' || k.api_key.startsWith('sb_publishable_'),
  )
  if (publishable) return { key: publishable.api_key, kind: 'publishable' }

  const legacyAnon = usable.find((k) => k.name === 'anon')
  if (legacyAnon) return { key: legacyAnon.api_key, kind: 'anon' }

  return null
}

async function updateEnvLocal(anonKey) {
  let existing = ''
  try {
    existing = await readFile(ENV_LOCAL_PATH, 'utf8')
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err
  }

  const lines = existing ? existing.split(/\r?\n/) : []
  // Strip single trailing empty line from split so we don't accumulate blank lines
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop()
  }

  let hasUrl = false
  let hasAnonKey = false
  let supabaseUrl = `https://${projectRef}.supabase.co`

  const nextLines = lines.map((line) => {
    const urlMatch = line.match(/^\s*VITE_SUPABASE_URL\s*=\s*(.*)$/)
    if (urlMatch) {
      hasUrl = true
      const rawUrl = urlMatch[1].trim().replace(/^["']|["']$/g, '')
      if (rawUrl) supabaseUrl = rawUrl
      return line
    }
    if (/^\s*VITE_SUPABASE_ANON_KEY\s*=/.test(line)) {
      hasAnonKey = true
      return `VITE_SUPABASE_ANON_KEY=${anonKey}`
    }
    return line
  })

  if (!hasUrl) {
    nextLines.push(`VITE_SUPABASE_URL=${supabaseUrl}`)
  }
  if (!hasAnonKey) {
    nextLines.push(`VITE_SUPABASE_ANON_KEY=${anonKey}`)
  }

  await writeFile(ENV_LOCAL_PATH, `${nextLines.join('\n')}\n`, 'utf8')
  return supabaseUrl
}

async function runStep(name, fn) {
  try {
    const detail = await fn()
    record(name, true, detail)
    return true
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    record(name, false, msg)
    return false
  }
}

let publicKeyInfo = null
let supabaseUrl = `https://${projectRef}.supabase.co`

// Step 1: Run migration SQL
const migrationOk = await runStep('Run migration supabase/migrations/0001_init.sql', async () => {
  const sql = await readFile(MIGRATION_PATH, 'utf8')
  await mgmtRequest(`/projects/${encodeURIComponent(projectRef)}/database/query`, {
    method: 'POST',
    body: { query: sql },
  })
  return 'applied cleanly'
})

// Step 2: Enable anonymous sign-ins
const authConfigOk = await runStep('Enable anonymous sign-ins', async () => {
  const updated = await mgmtRequest(`/projects/${encodeURIComponent(projectRef)}/config/auth`, {
    method: 'PATCH',
    body: { external_anonymous_users_enabled: true },
  })
  if (updated && updated.external_anonymous_users_enabled === false) {
    throw new Error('Auth config response still shows external_anonymous_users_enabled = false')
  }
  return 'external_anonymous_users_enabled = true'
})

// Step 3: Fetch API keys and update .env.local
const keysOk = await runStep('Fetch public API key and update .env.local', async () => {
  const keys = await mgmtRequest(
    `/projects/${encodeURIComponent(projectRef)}/api-keys?reveal=true`,
  )
  publicKeyInfo = pickPublicApiKey(keys)
  if (!publicKeyInfo) {
    throw new Error('Could not find an unmasked publishable or anon key in /api-keys response')
  }
  supabaseUrl = await updateEnvLocal(publicKeyInfo.key)
  return `wrote VITE_SUPABASE_ANON_KEY (${publicKeyInfo.kind}) to .env.local`
})

// Step 4: Verify anonymous sign-in + insert & read through RLS policies
if (migrationOk && authConfigOk && keysOk && publicKeyInfo) {
  await runStep('Verify anonymous sign-in, insert, and read through RLS', async () => {
    const client = createClient(supabaseUrl, publicKeyInfo.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: authData, error: authErr } = await client.auth.signInAnonymously()
    if (authErr || !authData.user) {
      throw new Error(`signInAnonymously failed: ${authErr?.message ?? 'no user returned'}`)
    }

    const userId = authData.user.id
    const probeName = 'Setup Check'

    // Retry once if PostgREST schema cache is still reloading right after DDL
    let insertErr = null
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await client
        .from('players')
        .upsert({ id: userId, name: probeName }, { onConflict: 'id' })
      insertErr = res.error
      if (!insertErr) break
      if (insertErr.code === 'PGRST205' && attempt === 0) {
        await new Promise((r) => setTimeout(r, 1500))
        continue
      }
      break
    }
    if (insertErr) {
      throw new Error(`players upsert failed: ${insertErr.message}`)
    }

    const { data: row, error: readErr } = await client
      .from('players')
      .select('id, name')
      .eq('id', userId)
      .single()

    if (readErr || !row) {
      throw new Error(`players select failed: ${readErr?.message ?? 'no row returned'}`)
    }
    if (row.name !== probeName) {
      throw new Error(`unexpected player name read back: "${row.name}"`)
    }

    return `anonymous user ${userId.slice(0, 8)}... inserted and read own players row`
  })
} else {
  record(
    'Verify anonymous sign-in, insert, and read through RLS',
    false,
    'skipped because an earlier step failed',
  )
}

const passed = results.filter((r) => r.ok).length
console.log(`\nDone: ${passed}/${results.length} steps passed.`)
process.exit(passed === results.length ? 0 : 1)
