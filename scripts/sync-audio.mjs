#!/usr/bin/env node
// Copies every clip from the Supabase `audio` bucket into public/audio/ and points the
// manifests and /sounds.html at the local copies, so the site serves audio from its own
// static host instead of Supabase Storage (which has a small monthly download quota).
// Run after any gen-audio / gen-sfx / gen-narration run: node scripts/sync-audio.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = path.join(ROOT_DIR, 'public', 'audio')
const BUCKET = 'audio'
const FOLDERS = ['', 'sfx', 'narration']
const MANIFESTS = {
  'src/game/audio-manifest.json': '/audio',
  'src/game/sfx-manifest.json': '/audio/sfx',
  'src/game/narration-manifest.json': '/audio/narration',
}

async function readEnvLocal() {
  const raw = await readFile(path.join(ROOT_DIR, '.env.local'), 'utf8')
  const get = (name) => raw.match(new RegExp(`^\\s*${name}\\s*=\\s*(.+)$`, 'm'))?.[1].trim().replace(/^["']|["']$/g, '')
  const url = get('VITE_SUPABASE_URL')
  const key = get('VITE_SUPABASE_ANON_KEY')
  if (!url || !key) throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set in .env.local')
  return { url: url.replace(/\/+$/, ''), key }
}

const { url, key } = await readEnvLocal()
const supabase = createClient(url, key, { auth: { persistSession: false } })
const remoteBase = `${url}/storage/v1/object/public/${BUCKET}`

let count = 0
let bytes = 0
for (const folder of FOLDERS) {
  const { data, error } = await supabase.storage.from(BUCKET).list(folder, { limit: 1000 })
  if (error) throw new Error(`Failed to list ${BUCKET}/${folder}: ${error.message}`)
  await mkdir(path.join(OUT_DIR, folder), { recursive: true })
  for (const file of data.filter((f) => f.name.endsWith('.mp3'))) {
    const rel = folder ? `${folder}/${file.name}` : file.name
    const res = await fetch(`${remoteBase}/${rel}?t=${Date.now()}`)
    if (!res.ok) throw new Error(`Failed to download ${rel}: ${res.status}`)
    const body = Buffer.from(await res.arrayBuffer())
    await writeFile(path.join(OUT_DIR, rel), body)
    count += 1
    bytes += body.length
  }
}

for (const [file, baseUrl] of Object.entries(MANIFESTS)) {
  const full = path.join(ROOT_DIR, file)
  const manifest = JSON.parse(await readFile(full, 'utf8'))
  manifest.baseUrl = baseUrl
  await writeFile(full, `${JSON.stringify(manifest, null, 2)}\n`)
}

const soundsPath = path.join(ROOT_DIR, 'public', 'sounds.html')
const sounds = await readFile(soundsPath, 'utf8')
await writeFile(soundsPath, sounds.replaceAll(remoteBase, '/audio'))

console.log(`${count} clips (${(bytes / 1048576).toFixed(1)} MB) copied to public/audio; manifests and sounds.html now use /audio.`)
