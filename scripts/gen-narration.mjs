#!/usr/bin/env node
// Narrator and boss voice lines.
// Run as: node --env-file=.env scripts/gen-narration.mjs [--force]

import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const ROOT_DIR = path.resolve(import.meta.dirname, '..')
const CONTENT_PATH = path.join(ROOT_DIR, 'src', 'game', 'content.ts')
const MANIFEST_PATH = path.join(ROOT_DIR, 'src', 'game', 'narration-manifest.json')
const ENV_LOCAL_PATH = path.join(ROOT_DIR, '.env.local')

const MGMT_API_BASE = 'https://api.supabase.com/v1'
const ELEVENLABS_API_BASE = 'https://api.elevenlabs.io/v1'
const BUCKET_NAME = 'audio'
const FOLDER = 'narration'
const MODEL_ID = 'eleven_turbo_v2_5'
const OUTPUT_FORMAT = 'mp3_44100_128'
const CONCURRENCY = 2
const CREDIT_BUDGET = 3500

const NARRATOR_VOICES = ['JBFqnCBsd6RMkjVDRZzb', 'onwK4e9ZLuTAKqWW03F9', 'nPczCjzI2devNBz1zQrb']
const BOSS_VOICES = ['N2lVS1w4EtoT3dr4eOWO', 'pNInz6obpgDQGcFmaJgB']

// Slow and grave: an old storyteller, not an announcer.
const NARRATOR_SETTINGS = { stability: 0.6, similarity_boost: 0.8, style: 0.2, use_speaker_boost: true, speed: 0.86 }
const BOSS_SETTINGS = { stability: 0.4, similarity_boost: 0.8, style: 0.45, use_speaker_boost: true, speed: 0.9 }

const force = process.argv.includes('--force')
const accessToken = process.env.SUPABASE_ACCESS_TOKEN?.trim()
const projectRef = process.env.SUPABASE_PROJECT_REF?.trim()
const elevenLabsApiKey = process.env.ELEVENLABS_API_KEY?.trim()

const missing = []
if (!accessToken) missing.push('SUPABASE_ACCESS_TOKEN')
if (!projectRef) missing.push('SUPABASE_PROJECT_REF')
if (!elevenLabsApiKey) missing.push('ELEVENLABS_API_KEY')
if (missing.length > 0) {
  console.error(`Missing required environment variable(s): ${missing.join(', ')}.`)
  process.exit(1)
}

let creditsUsed = 0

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
    // fall through
  }
  return `https://${projectRef}.supabase.co`
}

// The secret key lives in memory only; it is never printed or written.
async function fetchServiceKeyInMemory() {
  const res = await fetch(
    `${MGMT_API_BASE}/projects/${encodeURIComponent(projectRef)}/api-keys?reveal=true`,
    { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' } },
  )
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching Supabase API keys`)
  const keys = await res.json()
  if (!Array.isArray(keys)) throw new Error('Unexpected response from Supabase /api-keys')
  const usable = keys.filter(
    (k) => k && typeof k.api_key === 'string' && k.api_key.length > 0 && !k.api_key.includes('•••') && !k.api_key.includes('...'),
  )
  const secret = usable.find((k) => k.type === 'secret' || k.api_key.startsWith('sb_secret_'))
  if (secret) return secret.api_key
  const legacy = usable.find((k) => k.name === 'service_role')
  if (legacy) return legacy.api_key
  throw new Error('Could not find an unmasked secret or service_role key')
}

async function synthesize(voiceId, text, settings) {
  const res = await fetch(
    `${ELEVENLABS_API_BASE}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${OUTPUT_FORMAT}`,
    {
      method: 'POST',
      headers: { 'xi-api-key': elevenLabsApiKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: MODEL_ID, language_code: 'en', voice_settings: settings }),
    },
  )
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`HTTP ${res.status} from ElevenLabs TTS: ${errText.slice(0, 200)}`)
  }
  const cost = Number(res.headers.get('character-cost'))
  creditsUsed += Number.isFinite(cost) && cost > 0 ? cost : text.length
  const bytes = new Uint8Array(await res.arrayBuffer())
  if (bytes.byteLength === 0) throw new Error('ElevenLabs returned an empty audio buffer')
  return bytes
}

async function firstWorkingVoice(candidates, settings, label) {
  for (const id of candidates) {
    try {
      await synthesize(id, 'Listen.', settings)
      console.log(`[VOICE] ${label}: ${id} works`)
      return id
    } catch (err) {
      console.log(`[VOICE] ${label}: ${id} failed (${err instanceof Error ? err.message : err})`)
    }
  }
  return null
}

async function main() {
  const { content } = await import(pathToFileURL(CONTENT_PATH).href)

  const narratorVoice = await firstWorkingVoice(NARRATOR_VOICES, NARRATOR_SETTINGS, 'narrator')
  if (!narratorVoice) throw new Error('No narrator voice returned audio')
  const bossVoice = (await firstWorkingVoice(BOSS_VOICES, BOSS_SETTINGS, 'boss')) ?? narratorVoice

  const N = (id, text) => ({ id, text, voice: narratorVoice, settings: NARRATOR_SETTINGS })
  const jobs = [
    N('intro', 'The empire is vast, and every city guards a single character. Take the cities. Win the characters. Break the guardians who hold the roads. March, warrior.'),
    N('title', 'Hanzi Road. The campaign begins.'),
  ]
  for (const route of content.routes ?? []) {
    const boss = route?.boss
    if (boss?.id && boss?.taunt) {
      jobs.push({ id: `boss-${boss.id}`, text: boss.taunt, voice: bossVoice, settings: BOSS_SETTINGS })
    }
  }
  jobs.push(
    N('boss-win', 'The guardian falls. The road is yours.'),
    N('boss-lose', 'Struck down. Rise, warrior. The road is not finished with you.'),
    N('enraged', 'The guardian is enraged.'),
    N('fork', 'The road divides. Choose where your banner goes next.'),
  )
  const cityIdsWithLevel = new Set((content.levels ?? []).map((l) => l.cityId))
  for (const city of content.cities ?? []) {
    if (!cityIdsWithLevel.has(city.id) || !city.fact) continue
    jobs.push(N(`city-${city.id}`, `${city.name}. <break time="0.9s" /> ${city.fact}`))
  }

  const supabaseUrl = await resolveSupabaseUrl()
  const serviceKey = await fetchServiceKeyInMemory()
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const existing = new Set()
  {
    const { data, error } = await supabase.storage.from(BUCKET_NAME).list(FOLDER, { limit: 1000 })
    if (error) console.warn(`[WARN] could not list ${FOLDER}/: ${error.message}`)
    for (const item of data ?? []) if (item?.name) existing.add(item.name)
  }

  console.log(`${jobs.length} clips, model ${MODEL_ID}, narrator ${narratorVoice}, boss ${bossVoice}${force ? ' [--force]' : ''}`)

  const done = new Set()
  let generated = 0
  let skipped = 0
  let failed = 0
  let next = 0

  async function worker() {
    while (next < jobs.length) {
      const job = jobs[next++]
      const fileName = `${job.id}.mp3`
      if (!force && existing.has(fileName)) {
        console.log(`[SKIP] ${fileName} (already exists)`)
        done.add(job.id)
        skipped++
        continue
      }
      if (creditsUsed + job.text.length > CREDIT_BUDGET) {
        console.log(`[FAIL] ${fileName}: credit budget of ${CREDIT_BUDGET} would be exceeded`)
        failed++
        continue
      }
      try {
        const bytes = await synthesize(job.voice, job.text, job.settings)
        const { error } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(`${FOLDER}/${fileName}`, bytes, { contentType: 'audio/mpeg', cacheControl: '3600', upsert: true })
        if (error) throw new Error(`Storage upload failed: ${error.message}`)
        console.log(`[OK]   ${fileName} (${bytes.byteLength} bytes)`)
        done.add(job.id)
        generated++
      } catch (err) {
        console.log(`[FAIL] ${fileName}: ${err instanceof Error ? err.message : err}`)
        failed++
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))

  const manifest = {
    baseUrl: `${supabaseUrl}/storage/v1/object/public/${BUCKET_NAME}/${FOLDER}`,
    version: String(Date.now()),
    clips: jobs.filter((j) => done.has(j.id)).map((j) => j.id),
  }
  await writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n')
  console.log(
    `Done: ${generated} generated, ${skipped} skipped, ${failed} failed of ${jobs.length}. ` +
      `Credits used this run (reported or estimated): ${creditsUsed}.`,
  )
}

main().catch((err) => {
  console.error(`Fatal: ${err instanceof Error ? err.message : err}`)
  process.exit(1)
})
