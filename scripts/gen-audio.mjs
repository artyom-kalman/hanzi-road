#!/usr/bin/env node
// Run as: node --env-file=.env scripts/gen-audio.mjs [--force]

import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const ROOT_DIR = path.resolve(import.meta.dirname, '..')
const CONTENT_PATH = path.join(ROOT_DIR, 'src', 'game', 'content.ts')
const MANIFEST_PATH = path.join(ROOT_DIR, 'src', 'game', 'audio-manifest.json')
const ENV_LOCAL_PATH = path.join(ROOT_DIR, '.env.local')

const MGMT_API_BASE = 'https://api.supabase.com/v1'
const ELEVENLABS_API_BASE = 'https://api.elevenlabs.io/v1'
const BUCKET_NAME = 'audio'

// ElevenLabs configuration for clear, slow Mandarin pronunciation.
// eleven_turbo_v2_5 supports Mandarin Chinese AND enforces the `language_code` parameter
// (unlike eleven_multilingual_v2, which auto-detects and rejects/ignores language_code).
const ELEVENLABS_MODEL_ID = 'eleven_turbo_v2_5'
const ELEVENLABS_OUTPUT_FORMAT = 'mp3_44100_128'
const FALLBACK_VOICE_ID = 'EXAVITQu4vr4xnSDxMaL' // Sarah (clear, neutral narration)
const PREFERRED_VOICE_NAMES = ['sarah', 'lily', 'alice', 'river', 'rachel', 'george']

const VOICE_SETTINGS = {
  stability: 0.85,
  similarity_boost: 0.75,
  style: 0.0,
  use_speaker_boost: true,
  speed: 0.82,
}

const force = process.argv.includes('--force')

const accessToken = process.env.SUPABASE_ACCESS_TOKEN?.trim()
const projectRef = process.env.SUPABASE_PROJECT_REF?.trim()
const elevenLabsApiKey = process.env.ELEVENLABS_API_KEY?.trim()

const missing = []
if (!accessToken) missing.push('SUPABASE_ACCESS_TOKEN')
if (!projectRef) missing.push('SUPABASE_PROJECT_REF')
if (!elevenLabsApiKey) missing.push('ELEVENLABS_API_KEY')

if (missing.length > 0) {
  console.error(
    `Missing required environment variable(s): ${missing.join(', ')}.\n` +
      'Run with: node --env-file=.env scripts/gen-audio.mjs [--force]',
  )
  process.exit(1)
}

class AuthError extends Error {
  constructor(message) {
    super(message)
    this.name = 'AuthError'
  }
}

async function resolveSupabaseUrl() {
  try {
    const raw = await readFile(ENV_LOCAL_PATH, 'utf8')
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*VITE_SUPABASE_URL\s*=\s*(.+)$/)
      if (m) {
        const val = m[1].trim().replace(/^["']|["']$/g, '')
        if (val) return val.replace(/\/+$/, '')
      }
    }
  } catch {
    // Fall back to projectRef URL
  }
  return `https://${projectRef}.supabase.co`
}

async function fetchServiceKeyInMemory() {
  const endpoint = `/projects/${encodeURIComponent(projectRef)}/api-keys?reveal=true`
  const res = await fetch(`${MGMT_API_BASE}${endpoint}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  })

  if (res.status === 401) {
    throw new AuthError(
      '401 Unauthorized from Supabase Management API (GET /api-keys). ' +
        'Check that SUPABASE_ACCESS_TOKEN in .env is a valid personal access token.',
    )
  }
  if (res.status === 403) {
    throw new AuthError(
      `403 Forbidden from Supabase Management API for project "${projectRef}".`,
    )
  }

  const text = await res.text()
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching Supabase API keys: ${text.slice(0, 300)}`)
  }

  const keys = JSON.parse(text)
  if (!Array.isArray(keys)) {
    throw new Error('Unexpected response format from Supabase /api-keys endpoint')
  }

  const usable = keys.filter(
    (k) =>
      k &&
      typeof k.api_key === 'string' &&
      k.api_key.length > 0 &&
      !k.api_key.includes('•••') &&
      !k.api_key.includes('...'),
  )

  const secretKey = usable.find(
    (k) => k.type === 'secret' || k.api_key.startsWith('sb_secret_'),
  )
  if (secretKey) return secretKey.api_key

  const legacyServiceRole = usable.find((k) => k.name === 'service_role')
  if (legacyServiceRole) return legacyServiceRole.api_key

  throw new Error('Could not find an unmasked secret or service_role key in /api-keys response')
}

async function resolveVoice() {
  const overrideId = process.env.ELEVENLABS_VOICE_ID?.trim()
  if (overrideId) {
    return { id: overrideId, name: 'ELEVENLABS_VOICE_ID override' }
  }

  const res = await fetch(`${ELEVENLABS_API_BASE}/voices`, {
    headers: {
      'xi-api-key': elevenLabsApiKey,
      Accept: 'application/json',
    },
  })

  if (res.status === 401) {
    throw new AuthError(
      '401 Unauthorized from ElevenLabs API (GET /v1/voices). ' +
        'Check that ELEVENLABS_API_KEY in .env is valid.',
    )
  }

  // Some scoped API keys have text-to-speech permission without voices_read (403).
  if (res.status === 403) {
    return { id: FALLBACK_VOICE_ID, name: 'Sarah (fallback)' }
  }

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`HTTP ${res.status} from ElevenLabs GET /v1/voices: ${text.slice(0, 300)}`)
  }

  const data = await res.json()
  const voices = Array.isArray(data?.voices) ? data.voices : []
  if (voices.length === 0) {
    return { id: FALLBACK_VOICE_ID, name: 'Sarah (fallback)' }
  }

  // Prefer a clear Chinese/Mandarin-labeled voice if present in the account,
  // then a known clear narrator voice, then the first available voice.
  const mandarinVoice = voices.find((v) => {
    const labels = v?.labels ?? {}
    const blob = `${v?.name ?? ''} ${labels.language ?? ''} ${labels.accent ?? ''}`.toLowerCase()
    return blob.includes('chinese') || blob.includes('mandarin')
  })
  if (mandarinVoice?.voice_id) {
    return { id: mandarinVoice.voice_id, name: mandarinVoice.name ?? mandarinVoice.voice_id }
  }

  for (const preferred of PREFERRED_VOICE_NAMES) {
    const match = voices.find((v) => String(v?.name ?? '').toLowerCase().startsWith(preferred))
    if (match?.voice_id) {
      return { id: match.voice_id, name: match.name ?? match.voice_id }
    }
  }

  const first = voices.find((v) => typeof v?.voice_id === 'string' && v.voice_id.length > 0)
  return first
    ? { id: first.voice_id, name: first.name ?? first.voice_id }
    : { id: FALLBACK_VOICE_ID, name: 'Sarah (fallback)' }
}

async function synthesizeMandarin(voiceId, text) {
  const url = `${ELEVENLABS_API_BASE}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${ELEVENLABS_OUTPUT_FORMAT}`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'xi-api-key': elevenLabsApiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text,
      model_id: ELEVENLABS_MODEL_ID,
      language_code: 'zh',
      voice_settings: VOICE_SETTINGS,
    }),
  })

  if (res.status === 401) {
    throw new AuthError(
      '401 Unauthorized from ElevenLabs API (POST /v1/text-to-speech). ' +
        'Check that ELEVENLABS_API_KEY in .env is valid.',
    )
  }

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`HTTP ${res.status} from ElevenLabs TTS: ${errText.slice(0, 300)}`)
  }

  const bytes = new Uint8Array(await res.arrayBuffer())
  if (bytes.byteLength === 0) {
    throw new Error('ElevenLabs returned an empty audio buffer')
  }
  return bytes
}

async function listExistingObjects(supabase) {
  const existing = new Set()
  let offset = 0
  const limit = 1000

  while (true) {
    const { data, error } = await supabase.storage.from(BUCKET_NAME).list('', {
      limit,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    })
    if (error) {
      throw new Error(`Failed to list existing objects in bucket "${BUCKET_NAME}": ${error.message}`)
    }
    if (!data || data.length === 0) break
    for (const item of data) {
      if (item?.name) existing.add(item.name)
    }
    if (data.length < limit) break
    offset += limit
  }

  return existing
}

async function main() {
  // 1. Load levels dynamically from src/game/content.ts using Node's native TypeScript support.
  const { content } = await import(pathToFileURL(CONTENT_PATH).href)
  const levels = Array.isArray(content?.levels) ? content.levels : []
  if (levels.length === 0) {
    throw new Error(`No levels found in ${CONTENT_PATH}`)
  }

  const jobs = []
  for (const level of levels) {
    if (!level?.id || !level?.hanzi || !level?.example?.hanzi) {
      console.warn(`[WARN] Skipping malformed level entry: ${JSON.stringify(level?.id ?? level)}`)
      continue
    }
    jobs.push({
      clipId: `${level.id}-char`,
      fileName: `${level.id}-char.mp3`,
      text: level.hanzi,
    })
    jobs.push({
      clipId: `${level.id}-word`,
      fileName: `${level.id}-word.mp3`,
      text: level.example.hanzi,
    })
  }

  console.log(`Loaded ${levels.length} levels (${jobs.length} clips) from src/game/content.ts.`)

  // 2. Fetch service role / secret key into memory only and connect to Supabase Storage.
  const supabaseUrl = await resolveSupabaseUrl()
  const serviceKey = await fetchServiceKeyInMemory()
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // 3. Resolve an available ElevenLabs voice (also validates ELEVENLABS_API_KEY early).
  const voice = await resolveVoice()
  console.log(
    `Using ElevenLabs voice "${voice.name}" (${voice.id}), model "${ELEVENLABS_MODEL_ID}", language "zh"${force ? ' [--force]' : ''}.`,
  )

  // 4. Check existing clips in the audio bucket.
  const existingFiles = await listExistingObjects(supabase)

  const uploadedClips = []
  let generatedCount = 0
  let skippedCount = 0
  let failedCount = 0

  for (const job of jobs) {
    if (!force && existingFiles.has(job.fileName)) {
      console.log(`[SKIP] ${job.fileName} (already exists)`)
      uploadedClips.push(job.clipId)
      skippedCount++
      continue
    }

    try {
      const audioBytes = await synthesizeMandarin(voice.id, job.text)
      const { error: uploadErr } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(job.fileName, audioBytes, {
          contentType: 'audio/mpeg',
          cacheControl: '31536000',
          upsert: true,
        })

      if (uploadErr) {
        throw new Error(`Storage upload failed: ${uploadErr.message}`)
      }

      console.log(`[OK]   ${job.fileName} (${job.text}, ${audioBytes.byteLength} bytes)`)
      uploadedClips.push(job.clipId)
      generatedCount++
    } catch (err) {
      if (err instanceof AuthError) {
        throw err
      }
      const msg = err instanceof Error ? err.message : String(err)
      console.error(`[FAIL] ${job.fileName} (${job.text}): ${msg}`)
      failedCount++
    }
  }

  // 5. Write src/game/audio-manifest.json with only clips present/uploaded in the bucket.
  const baseUrl = `${supabaseUrl}/storage/v1/object/public/${BUCKET_NAME}`
  const manifest = {
    baseUrl,
    clips: uploadedClips,
  }
  await writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

  console.log(
    `\nSummary: ${generatedCount} uploaded, ${skippedCount} skipped, ${failedCount} failed, ` +
      `${uploadedClips.length}/${jobs.length} clips written to src/game/audio-manifest.json.`,
  )

  if (failedCount > 0) {
    process.exit(1)
  }
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err)
  console.error(`Error: ${msg}`)
  process.exit(1)
})
