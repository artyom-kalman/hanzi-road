#!/usr/bin/env node
// Generates the game's sound effects (ElevenLabs sound-generation API) and music
// (ElevenLabs music API, falling back to looping sound-generation), uploads them to Supabase Storage (audio/sfx/).
// Run as: node --env-file=.env scripts/gen-sfx.mjs [--force] [--only=<name>[,<name>]]

import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

const ROOT_DIR = path.resolve(import.meta.dirname, '..')
const MANIFEST_PATH = path.join(ROOT_DIR, 'src', 'game', 'sfx-manifest.json')
const ENV_LOCAL_PATH = path.join(ROOT_DIR, '.env.local')

const MGMT_API_BASE = 'https://api.supabase.com/v1'
const BUCKET_NAME = 'audio'
const FOLDER = 'sfx'

// POST /v1/sound-generation: text, duration_seconds (0.5-30), prompt_influence (0-1),
// loop (boolean), model_id; output_format is a query parameter.
const SOUND_ENDPOINT = 'https://api.elevenlabs.io/v1/sound-generation'
const MODEL_ID = 'eleven_text_to_sound_v2'
// POST /v1/music: prompt, music_length_ms (3000-600000), model_id, force_instrumental.
const MUSIC_ENDPOINT = 'https://api.elevenlabs.io/v1/music'
const MUSIC_MODEL_ID = 'music_v1'
const OUTPUT_FORMAT = 'mp3_44100_128'
// The account allows 2 concurrent ElevenLabs requests.
const CONCURRENCY = 2
const SOUNDS_HTML_PATH = path.join(ROOT_DIR, 'public', 'sounds.html')

const DRY = 'Clean, dry, close-miked isolated studio recording, no background noise, no other instruments, no added reverb.'
const FX = 'Cinematic film sound design, powerful and clear, close and fairly dry, no music bed, no voices, no background noise.'
const BLADE = 'Dry, close, tight, no reverb tail, no music, no voices, no background noise.'
const INSTR = 'Instrumental only, no vocals, no choir, no spoken words. No slow intro, no fade-in, no quiet breakdown, no fade-out: the rhythm starts on the very first beat and it begins and ends at the same full intensity and tempo so it can loop seamlessly.'

// group: 'music' | 'effects' | 'bow'. where: where the clip plays in the game (shown on /sounds.html).
// Music jobs use the music API (lengthMs, text); fallback is the 30 s looping sound-generation prompt
// used only when the key is refused by the music API.
const JOBS = [
  { name: 'tap', group: 'effects', where: 'Any button or map tap', duration: 0.5, influence: 0.65, text: `One loud, hard, sharp strike on a Chinese wooden temple block, a bright percussive crack like a sword hilt rapping a wooden scabbard, full volume, very short. ${BLADE}` },
  { name: 'correct', group: 'effects', where: 'Correct answer in the recall quiz', duration: 1.2, influence: 0.6, text: `A clean bright steel sword parry ring, immediately followed by one bright hard hit on a Chinese war drum. Sharp, victorious, short. ${BLADE}` },
  { name: 'wrong', group: 'effects', where: 'Wrong stroke, wrong answer, missed boss attack', duration: 1.0, influence: 0.6, text: `One loud heavy blow of a steel blade stopped dead against a wooden battle shield, together with one hard low tanggu war drum hit, at full volume from the very first instant. Blunt, heavy, dense, short, no ringing. ${BLADE}` },
  { name: 'stroke-1', group: 'effects', where: 'Each correct stroke while tracing (random variant)', duration: 0.5, influence: 0.65, text: `A very fast, very short steel sword slash slicing the air, a high-pitched whip-like swish with a clean bright metallic ring. ${BLADE}` },
  { name: 'stroke-2', group: 'effects', where: 'Each correct stroke while tracing (random variant)', duration: 0.7, influence: 0.65, text: `A fast steel sword cut slicing the air, a mid-pitched swoosh ending in a clean metallic blade ring. ${BLADE}` },
  { name: 'stroke-3', group: 'effects', where: 'Each correct stroke while tracing (random variant)', duration: 0.9, influence: 0.65, text: `A heavy broad steel sabre sweeping through the air, a lower-pitched longer whoosh with a deep clean metallic ring at the end. ${BLADE}` },

  { name: 'characterComplete-1', group: 'bow', where: 'Last stroke of a character written (candidate 1, wired in)', duration: 4, influence: 0.5, text: `Cinematic bow shot. A heavy wooden war bow creaks as its thick string is slowly drawn taut, a short held moment of tension, then the release: a deep resonant bowstring thrum, a rush of air as the arrow flies away, and a long shimmering ringing tail that fades. Epic adventure film sound design, weighty, satisfying, rewarding. No music, no voices, no background noise.` },
  { name: 'characterComplete-2', group: 'bow', where: 'Last stroke of a character written (candidate 2)', duration: 3.5, influence: 0.6, text: `Epic adventure game reward sound. One second of a taut bowstring and wooden bow limbs creaking under strain, then a powerful bow release: a deep bass twang, a fast airy arrow whoosh flying past, followed by a bright sparkling metallic shimmer that rings out and slowly fades. Punchy, heroic, close and dry. No music, no voices.` },
  { name: 'characterComplete-3', group: 'bow', where: 'Last stroke of a character written (candidate 3)', duration: 4, influence: 0.45, text: `A slow tense creak of a great bow being drawn, a held breath of silence, then a huge release: a low resonant plucked string thrum like the lowest string of a guqin zither struck hard, a rush of wind, and a long glittering tail of high bell-like string harmonics shimmering and fading. Cinematic, majestic, a feeling of accomplishment. No voices, no drums.` },

  { name: 'brushDrag', group: 'effects', where: 'Looping texture while the pointer drags a stroke in the Trace step (volume and brightness follow speed)', duration: 4, influence: 0.6, loop: true, text: `A large wet calligraphy brush dragged slowly and continuously across rough rice paper, soft bristles rasping on paper fibre, a steady even texture with no start transient and no end transient, constant level. Very close and dry, no music, no voice, no background noise, no reverb.` },
  { name: 'brushDown', group: 'effects', where: 'Pointer touches the paper in the Trace step', duration: 0.5, influence: 0.65, text: `A heavy ink-loaded calligraphy brush pressed down onto thick paper on a wooden table, one soft low muffled thud, very short. ${BLADE}` },
  { name: 'begin', group: 'effects', where: 'Pressing "Begin the campaign" on the title screen, and "Take the city" on the city poster', duration: 2, influence: 0.6, text: `A steel sword drawn very fast from its scabbard with a long bright singing metallic ring, landing on one massive deep tanggu war drum hit. Full volume from the very first instant, no gong, no orchestra, no swell. ${BLADE}` },
  { name: 'hover', group: 'effects', where: 'Mouse moving onto any button (very quiet)', duration: 0.5, influence: 0.7, text: `One tiny dry wooden tick, a single light tap of a thin bamboo stick on a small woodblock, extremely short. ${BLADE}` },
  { name: 'bell', group: 'effects', where: 'Lanterns (played at pentatonic pitches) and the pagoda picture', duration: 2, influence: 0.6, text: `One single ancient Chinese bronze bianzhong chime bell struck once with a wooden mallet, a clear definite musical pitch, pure bronze tone ringing for two seconds. Full level from the first instant, one strike only. Close and dry, no music, no voices, no background noise.` },
  { name: 'paper', group: 'effects', where: 'City card and Hall of Warriors opening, the giant red characters', duration: 0.6, influence: 0.65, text: `A heavy paper scroll snapped open in one fast movement, a crisp thick paper crack and flutter. ${BLADE}` },
  { name: 'lock', group: 'effects', where: 'Clicking a locked city', duration: 0.5, influence: 0.65, text: `A dull heavy iron padlock rattled once against a wooden gate and refusing to open, a short blunt metallic clunk. ${BLADE}` },
  { name: 'roar', group: 'effects', where: 'Tapping the sea dragon on the map', duration: 1.5, influence: 0.55, text: `One short deep dragon growl, a huge beast rumbling low in its throat, menacing, starting at once. ${FX}` },
  { name: 'horn', group: 'effects', where: 'The fork prompt on the map, the blue cliff picture', duration: 1.5, influence: 0.6, text: `A single short bold call on an ancient Chinese war horn, one strong brassy note at full level from the first instant, ending cleanly. ${FX}` },
  { name: 'armour', group: 'effects', where: 'Tapping the warrior on the title screen', duration: 0.7, influence: 0.65, text: `An armoured warrior shifting his weight, lamellar armour plates clinking and leather straps creaking, one short movement. ${BLADE}` },
  { name: 'star', group: 'effects', where: 'Small decorative details', duration: 0.5, influence: 0.7, text: `One small bright high bronze bell ting, a single tiny clear chime, very short. ${BLADE}` },
  { name: 'bossIntro', group: 'effects', where: 'A boss appears (boss screen opens)', duration: 3.5, influence: 0.55, text: `A low ominous roll on large Chinese tanggu war drums that accelerates and swells, ending in one massive heavy drum hit with a deep bass boom. Menacing, the entrance of a mighty enemy. ${FX}` },
  { name: 'finalBlow', group: 'effects', where: 'The killing strike that ends a boss fight', duration: 4, influence: 0.55, text: `A fast sharp steel sword slash through the air, immediately followed by a huge crashing Chinese tam-tam gong and a deep low sub-bass boom that rumbles and fades. A decisive finishing blow, epic and final. ${FX}` },
  { name: 'levelComplete', group: 'effects', where: 'Arriving in a city (level complete)', duration: 3.5, influence: 0.55, text: `A victorious ancient war-horn call of two rising notes over a fast rolling war drum crescendo, ending in one big bright gong strike. Triumphant, an army taking a city. ${FX}` },
  { name: 'bossHit', group: 'effects', where: 'A successful hit on the boss', duration: 1.8, influence: 0.6, text: `One very loud heavy steel blade impact on armour at full volume from the very first instant: a hard metallic clang together with one hard strike on a Chinese battle gong and a deep tanggu war drum hit, dense and sustained for half a second, then a quick decay. ${FX}` },
  { name: 'bossWin', group: 'effects', where: 'Boss defeated', duration: 5.5, influence: 0.5, text: `A victory sting: one thunderous hit on a huge Chinese gong and war drum together, then a fast triumphant ascending flourish on guzheng zither with bold low brass in a major pentatonic scale, ending on a bright ringing bell chord. Heroic and jubilant. Fairly dry, no voices, no background noise.` },
  { name: 'bossLose', group: 'effects', where: 'Defeated by the boss', duration: 3, influence: 0.55, text: `A single long falling note on a deep ancient war horn, sinking in pitch, with one low heavy war drum hit underneath. Defeat on the battlefield, grim. ${FX}` },
  { name: 'travel', group: 'effects', where: 'Travelling to the next city on the map', duration: 1.5, influence: 0.6, text: `Four quick marching footsteps of a small troop of armoured soldiers on packed earth, armour plates clinking, with a single war drum beat on the first step. ${BLADE}` },

  {
    name: 'music-title', group: 'music', where: 'Title screen: the main theme', lengthMs: 60000,
    text: `The main theme of an epic ancient Chinese war campaign, 84 BPM, heroic and grave: a campaign about to begin. It opens at once at full level with a low tanggu war drum pulse and a struck bronze bianzhong bell. A solo war horn states a bold, memorable major pentatonic theme. Then massed war drums, low strings and a guzheng zither join and the theme builds, broad and powerful, with gong accents on the phrases. ${INSTR}`,
    duration: 30, influence: 0.4, loop: true,
    fallback: 'Epic ancient Chinese main theme at 84 BPM: low tanggu war drum pulse and bronze bell from the first beat, a solo war horn with a bold pentatonic theme, massed drums, low strings and guzheng building, heroic and grave. No slow intro, no vocals.',
  },
  {
    name: 'music-map', group: 'music', where: 'Map screen: the war march', lengthMs: 80000,
    text: `Ancient Chinese war march at a steady, driving 116 BPM in 4/4: an army of warriors on the move across ancient China. Massed tanggu war drums and frame drums pound a marching ostinato on every beat from the very first second. Low strings and bold brass carry a heroic minor pentatonic theme, an erhu fiddle and a dizi bamboo flute answer over the top, cymbal and gong accents mark the phrases. Energetic, determined, heroic, constant forward momentum and purpose, strong and loud but not yet the final climax. ${INSTR}`,
    duration: 30, influence: 0.4, loop: true,
    fallback: 'Ancient Chinese war march at a steady driving 116 BPM: massed tanggu war drums and frame drums in a marching ostinato, low strings and brass with a heroic pentatonic theme, erhu and dizi flute answering, cymbal and gong accents, an army on the move. No slow intro, no vocals, no sound effects.',
  },
  {
    name: 'music-level', group: 'music', where: 'Level screens: the duel / training-ground cue', lengthMs: 75000,
    text: `Tense ancient Chinese duel music at an insistent 100 BPM: two warriors circling each other on a training ground. A tight, dry, relentless pulse on hand drums and low frame drum from the very first second, with a sharply plucked pipa lute ostinato, short hard percussive stabs and woodblock hits, and tension that keeps rising. Rhythm and bass only: keep the midrange sparse and uncluttered, no sustained melody, no pads, no strings wash, so a spoken voice stays perfectly clear over it. Taut, alert, dangerous. Not calm, not ambient, not meditative. ${INSTR}`,
    duration: 30, influence: 0.4, loop: true,
    fallback: 'Tense ancient Chinese duel music at an insistent 100 BPM: tight dry pulse on hand drums and frame drum, sharply plucked pipa lute ostinato, short percussive stabs, rising tension, sparse midrange, warriors circling each other. No slow intro, not calm, no vocals.',
  },
  {
    name: 'music-boss', group: 'music', where: 'Boss fights: full battle', lengthMs: 72000,
    text: `Furious all-out ancient Chinese battle music at a very fast 160 BPM. Thundering tanggu war drums hammer a relentless driving sixteenth-note rhythm from the very first second, aggressive low brass and low strings stab a fierce minor pentatonic ostinato, a shrieking suona horn and a wild erhu fiddle scream fast lines over the top, huge gongs and cymbal crashes hit the accents. Maximum energy, loud, violent, urgent, no let-up anywhere, full power from the first bar to the last. Cinematic boss fight. ${INSTR}`,
    duration: 30, influence: 0.4, loop: true,
    fallback: 'Furious ancient Chinese battle music at a very fast 160 BPM: thundering tanggu war drums in a relentless driving rhythm, aggressive low brass and strings, shrieking suona and erhu, gongs and cymbal crashes, no let-up, no quiet intro. No vocals, no synthesizers.',
  },
]

// A second take of every music track: uploaded and shown on /sounds.html, but listed under
// "alternates" in the manifest, not "clips", so the game never downloads it.
const ALT_JOBS = JOBS.filter((j) => j.group === 'music').map((j) => ({ ...j, name: `${j.name}-alt`, alt: true, where: `${j.where} (alternate take, not loaded by the game)` }))
const ALL_JOBS = [...JOBS, ...ALT_JOBS]

const force = process.argv.includes('--force')
const onlyArg = process.argv.find((a) => a.startsWith('--only='))
const only = onlyArg ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean)) : null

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
      'Run with: node --env-file=.env scripts/gen-sfx.mjs [--force] [--only=<name>]',
  )
  process.exit(1)
}
if (only) {
  const unknown = [...only].filter((n) => !ALL_JOBS.some((j) => j.name === n))
  if (unknown.length) {
    console.error(`Unknown clip name(s) in --only: ${unknown.join(', ')}. Known: ${ALL_JOBS.map((j) => j.name).join(', ')}`)
    process.exit(1)
  }
}

// Stops the whole run: credentials or permissions will not fix themselves between clips.
class FatalError extends Error {}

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
    // fall back to the project ref URL
  }
  return `https://${projectRef}.supabase.co`
}

// The secret key is fetched at run time and only ever held in memory.
async function fetchServiceKeyInMemory() {
  const res = await fetch(`${MGMT_API_BASE}/projects/${encodeURIComponent(projectRef)}/api-keys?reveal=true`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
  })
  if (res.status === 401 || res.status === 403) {
    throw new FatalError(`HTTP ${res.status} from Supabase Management API (GET /api-keys). Check SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF.`)
  }
  if (!res.ok) throw new FatalError(`HTTP ${res.status} fetching Supabase API keys`)
  const keys = await res.json()
  if (!Array.isArray(keys)) throw new FatalError('Unexpected response format from Supabase /api-keys endpoint')
  const usable = keys.filter(
    (k) => k && typeof k.api_key === 'string' && k.api_key.length > 0 && !k.api_key.includes('•••') && !k.api_key.includes('...'),
  )
  const secret = usable.find((k) => k.type === 'secret' || k.api_key.startsWith('sb_secret_')) ?? usable.find((k) => k.name === 'service_role')
  if (!secret) throw new FatalError('Could not find an unmasked secret or service_role key in /api-keys response')
  return secret.api_key
}

let creditsUsed = 0
let creditsReported = false

function addCost(res) {
  if (res.headers.has('character-cost')) {
    const cost = Number(res.headers.get('character-cost'))
    if (Number.isFinite(cost)) {
      creditsUsed += cost
      creditsReported = true
      return cost
    }
  }
  return null
}

async function readAudio(res, label) {
  const bytes = new Uint8Array(await res.arrayBuffer())
  if (bytes.byteLength === 0) throw new Error(`ElevenLabs ${label} returned an empty audio buffer`)
  return bytes
}

async function generateSound(job, text) {
  const res = await fetch(`${SOUND_ENDPOINT}?output_format=${OUTPUT_FORMAT}`, {
    method: 'POST',
    headers: { 'xi-api-key': elevenLabsApiKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({
      text,
      duration_seconds: job.duration,
      prompt_influence: job.influence,
      loop: job.loop === true,
      model_id: MODEL_ID,
    }),
  })
  if (!res.ok) {
    const errText = (await res.text()).slice(0, 400)
    if (res.status === 401 || res.status === 403 || /missing_permissions|quota_exceeded/.test(errText)) {
      throw new FatalError(`HTTP ${res.status} from ElevenLabs POST /v1/sound-generation: ${errText}`)
    }
    throw new Error(`HTTP ${res.status} from ElevenLabs sound-generation: ${errText}`)
  }
  const cost = addCost(res)
  return { bytes: await readAudio(res, 'sound-generation'), cost, api: 'sound-generation', prompt: text, seconds: job.duration }
}

// Set once the music API refuses the key; later music jobs go straight to the fallback.
let musicRefused = null

async function generateMusic(job) {
  if (!musicRefused) {
    const res = await fetch(`${MUSIC_ENDPOINT}?output_format=${OUTPUT_FORMAT}`, {
      method: 'POST',
      headers: { 'xi-api-key': elevenLabsApiKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({
        prompt: job.text,
        music_length_ms: job.lengthMs,
        model_id: MUSIC_MODEL_ID,
        force_instrumental: true,
      }),
    })
    if (res.ok) {
      const cost = addCost(res)
      return { bytes: await readAudio(res, 'music'), cost, api: 'music', prompt: job.text, seconds: job.lengthMs / 1000 }
    }
    const errText = (await res.text()).slice(0, 500)
    // A rate limit is a plain failure to retry later, not a refusal of the key.
    const refused = res.status !== 429 && (res.status === 401 || res.status === 403 || /missing_permissions|quota_exceeded|not_available|paid_plan/i.test(errText))
    if (!refused) throw new Error(`HTTP ${res.status} from ElevenLabs POST /v1/music: ${errText}`)
    if (!musicRefused) {
      musicRefused = `HTTP ${res.status}: ${errText}`
      console.error(`[WARN] Music API refused this key (${musicRefused}). Falling back to looping sound-generation for music.`)
    }
  }
  return generateSound(job, job.fallback)
}

function generate(job) {
  return job.group === 'music' ? generateMusic(job) : generateSound(job, job.text)
}

// Credits left on the account, or null when the key cannot read the subscription.
async function creditsRemaining() {
  try {
    const res = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': elevenLabsApiKey } })
    if (!res.ok) return null
    const sub = await res.json()
    if (typeof sub.character_limit !== 'number' || typeof sub.character_count !== 'number') return null
    return sub.character_limit - sub.character_count
  } catch {
    return null
  }
}

const esc = (v) => String(v).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])

// The audition page is plain static HTML with the clip list baked in.
function renderSoundsHtml(baseUrl, version, clips, meta, measured = {}) {
  const card = (job) => {
    const m = meta[job.name] ?? {}
    const url = `${baseUrl}/${job.name}.mp3?v=${encodeURIComponent(version)}`
    return `    <article>
      <h3>${esc(job.name)} <small>${esc(m.api ?? 'sound-generation')}${m.seconds ? `, ${esc(m.seconds)} s requested` : ''}</small></h3>
      <p class="where">${esc(job.where)}</p>
      <audio controls preload="none"${job.group === 'music' ? ' loop' : ''} src="${esc(url)}"></audio>
      ${measured[job.name] ? `<p class="measured">${esc(measured[job.name])}</p>
      ` : ''}<p class="prompt">${esc(m.prompt ?? (job.name in meta ? job.text : 'Prompt not recorded for this clip (made before prompts were saved).'))}</p>
    </article>`
  }
  const section = (title, note, group) => {
    const jobs = ALL_JOBS.filter((j) => j.group === group && clips.includes(j.name)).sort((x, y) => x.name.localeCompare(y.name) * (group === 'music' ? 1 : 0))
    return `  <section>
    <h2>${esc(title)}</h2>
    <p class="note">${esc(note)}</p>
${jobs.map(card).join('\n')}
  </section>`
  }
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hanzi Road: sound audition</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 760px; margin: 0 auto; padding: 24px 16px 64px; background: #f6f1e7; color: #1f1b16; }
  h1 { margin: 0 0 4px; }
  h2 { margin: 40px 0 4px; border-bottom: 2px solid #b03a2e; padding-bottom: 4px; }
  h3 { margin: 0; font: 600 17px ui-monospace, monospace; }
  h3 small { font: 400 12px system-ui, sans-serif; opacity: .65; margin-left: 6px; }
  article { background: #fffdf8; border: 1px solid #d9cfbd; border-radius: 8px; padding: 12px 14px; margin: 12px 0; }
  audio { width: 100%; margin: 8px 0 4px; }
  .where { margin: 2px 0 0; }
  .prompt, .note { font-size: 13px; opacity: .75; margin: 4px 0 0; }
  .measured { font: 12px ui-monospace, monospace; margin: 4px 0 0; }
  @media (prefers-color-scheme: dark) {
    body { background: #1a1714; color: #ece4d6; }
    article { background: #25211c; border-color: #40382e; }
  }
</style>
</head>
<body>
  <h1>Hanzi Road: sound audition</h1>
  <p class="note">Every generated clip, where it plays, and the prompt that made it. Generated ${esc(new Date().toISOString())} (version ${esc(version)}). Generated by scripts/gen-sfx.mjs; do not edit by hand.</p>
${section('Bow candidates', 'The sound for finishing a character. Candidate 1 is wired in; to switch, change CHARACTER_COMPLETE_CLIP in src/lib/audio.ts.', 'bow')}
${section('Music', 'Looped with a cross-fade in the game, and much quieter there than on this page. Each track has a second take named -alt: the game plays the one without -alt.', 'music')}
${section('Effects', 'One-shot effects.', 'effects')}
</body>
</html>
`
}

async function listExisting(supabase) {
  const { data, error } = await supabase.storage.from(BUCKET_NAME).list(FOLDER, { limit: 1000 })
  if (error) throw new FatalError(`Failed to list ${BUCKET_NAME}/${FOLDER}: ${error.message}`)
  return new Set((data ?? []).map((item) => item?.name).filter(Boolean))
}

async function main() {
  const supabaseUrl = await resolveSupabaseUrl()
  const baseUrl = `${supabaseUrl}/storage/v1/object/public/${BUCKET_NAME}/${FOLDER}`
  const supabase = createClient(supabaseUrl, await fetchServiceKeyInMemory(), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const existing = await listExisting(supabase)
  let previous = {}
  try {
    previous = JSON.parse(await readFile(MANIFEST_PATH, 'utf8'))
  } catch {
    // first run
  }
  const meta = { ...(previous.meta ?? {}) }
  const creditsBefore = await creditsRemaining()

  const present = new Set(ALL_JOBS.filter((j) => existing.has(`${j.name}.mp3`)).map((j) => j.name))
  let generated = 0
  let skipped = 0
  let failed = 0
  let fatal = null

  const queue = ALL_JOBS.filter((j) => {
    if (only && !only.has(j.name)) return false
    if (!only && !force && present.has(j.name)) {
      console.log(`[SKIP] ${j.name}.mp3 (already exists)`)
      skipped++
      return false
    }
    return true
  })

  const worker = async () => {
    while (queue.length > 0 && !fatal) {
      const job = queue.shift()
      const fileName = `${job.name}.mp3`
      try {
        const { bytes, cost, api, prompt, seconds } = await generate(job)
        const { error } = await supabase.storage.from(BUCKET_NAME).upload(`${FOLDER}/${fileName}`, bytes, {
          contentType: 'audio/mpeg',
          // Clips can be regenerated under the same name, so keep the cache short.
          cacheControl: '3600',
          upsert: true,
        })
        if (error) throw new Error(`Storage upload failed: ${error.message}`)
        meta[job.name] = { api, prompt, seconds }
        console.log(`[OK]   ${fileName} (${api}, ${seconds}s requested, ${bytes.byteLength} bytes${cost === null ? '' : `, ${cost} credits`})`)
        present.add(job.name)
        generated++
      } catch (err) {
        failed++
        const msg = err instanceof Error ? err.message : String(err)
        console.error(`[FAIL] ${fileName}: ${msg}`)
        if (err instanceof FatalError) fatal = err
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))

  const clips = JOBS.map((j) => j.name).filter((n) => present.has(n))
  const alternates = ALT_JOBS.map((j) => j.name).filter((n) => present.has(n))
  for (const name of Object.keys(meta)) if (!clips.includes(name) && !alternates.includes(name)) delete meta[name]
  // The version changes on every run that uploads something, so browsers refetch regenerated clips.
  const version = generated > 0 || !previous.version ? Date.now().toString(36) : previous.version
  await writeFile(MANIFEST_PATH, `${JSON.stringify({ baseUrl, version, clips, alternates, meta, ...(previous.measured ? { measured: previous.measured } : {}) }, null, 2)}\n`, 'utf8')
  await writeFile(SOUNDS_HTML_PATH, renderSoundsHtml(baseUrl, version, [...clips, ...alternates], meta, previous.measured ?? {}), 'utf8')

  const creditsAfter = await creditsRemaining()
  const balance =
    creditsBefore !== null && creditsAfter !== null
      ? ` Account balance fell by ${creditsBefore - creditsAfter} credits (${creditsAfter} left).`
      : ' Account balance not readable with this key.'
  console.log(
    `\nSummary: ${generated} uploaded, ${skipped} skipped, ${failed} failed, ` +
      `${clips.length}/${JOBS.length} clips written to src/game/sfx-manifest.json (version ${version}), public/sounds.html rewritten.` +
      (creditsReported ? ` Credits reported by response headers this run: ${creditsUsed}.` : ' No per-request credit cost reported.') +
      balance,
  )
  if (musicRefused) console.error(`Music API was refused (${musicRefused}); music was generated with looping sound-generation instead.`)
  if (fatal) {
    console.error('Stopped early: the ElevenLabs key was refused. If the message above names a missing permission, enable it on the API key (Sound Effects / sound_generation) and re-run.')
  }
  if (failed > 0) process.exit(1)
}

main().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
