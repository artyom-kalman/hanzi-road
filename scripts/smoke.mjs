#!/usr/bin/env node
// Headless Chromium CDP smoke test for Hanzi Road.
// Usage: node scripts/smoke.mjs [baseUrl] [--online]
// When baseUrl is omitted, builds into a temporary directory and runs a temporary
// Vite preview server automatically, cleaning up both on exit.

import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

const ROOT_DIR = path.resolve(import.meta.dirname, '..')
const VITE_BIN = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js')
const CHROMIUM_BIN = process.env.CHROMIUM_PATH || '/usr/bin/chromium'
const STEP_TIMEOUT_MS = 15_000
const MIN_MAP_IDLE_FPS = 45

function parseArgs(argv) {
  let baseUrl = null
  let online = false
  for (const arg of argv) {
    if (arg === '--online') {
      online = true
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/smoke.mjs [baseUrl] [--online]')
      process.exit(0)
    } else if (!arg.startsWith('-')) {
      baseUrl = arg.replace(/\/+$/, '')
    }
  }
  return { baseUrl, online }
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      srv.close(() => resolve(port))
    })
  })
}

async function waitForHttp(url, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs
  let lastErr = null
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url)
      if (res.ok) return
      lastErr = new Error(`HTTP ${res.status}`)
    } catch (err) {
      lastErr = err
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error(`Preview server at ${url} did not become ready within ${timeoutMs}ms (${lastErr?.message ?? 'no response'})`)
}

function detectSupabaseHosts() {
  const hosts = new Set(['*.supabase.co'])
  try {
    const envRaw = readFileSync(path.join(ROOT_DIR, '.env.local'), 'utf8')
    const m = envRaw.match(/^\s*VITE_SUPABASE_URL\s*=\s*(.+)$/m)
    if (m) {
      const u = new URL(m[1].trim().replace(/^["']|["']$/g, ''))
      hosts.add(u.host)
    }
  } catch {
    // ignore missing .env.local
  }
  try {
    const manifest = JSON.parse(readFileSync(path.join(ROOT_DIR, 'src/game/audio-manifest.json'), 'utf8'))
    if (/^https?:/.test(manifest?.baseUrl ?? '')) hosts.add(new URL(manifest.baseUrl).host)
  } catch {
    // ignore
  }
  return [...hosts]
}

async function waitForDevTools(port, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs
  let lastErr = null
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`)
      if (res.ok) {
        const targets = await res.json()
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
        if (page) return page.webSocketDebuggerUrl
      }
    } catch (err) {
      lastErr = err
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error(`Chromium CDP did not become ready within ${timeoutMs}ms (${lastErr?.message ?? 'no page target'})`)
}

class CDPClient {
  constructor(ws) {
    this.ws = ws
    this.nextId = 1
    this.pending = new Map()
    this.listeners = new Map()

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data))
      if (msg.id) {
        const entry = this.pending.get(msg.id)
        if (!entry) return
        this.pending.delete(msg.id)
        if (msg.error) {
          entry.reject(new Error(`CDP ${entry.method}: ${msg.error.message}`))
        } else {
          entry.resolve(msg.result)
        }
      } else if (msg.method) {
        const set = this.listeners.get(msg.method)
        if (set) {
          for (const fn of set) fn(msg.params)
        }
      }
    })

    ws.addEventListener('close', () => {
      for (const [, entry] of this.pending) {
        entry.reject(new Error(`CDP WebSocket closed while awaiting ${entry.method}`))
      }
      this.pending.clear()
    })
  }

  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', (e) => reject(new Error(`WebSocket error: ${e.message ?? 'failed'}`)), { once: true })
    })
    return new CDPClient(ws)
  }

  send(method, params = {}) {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  on(method, fn) {
    let set = this.listeners.get(method)
    if (!set) {
      set = new Set()
      this.listeners.set(method, set)
    }
    set.add(fn)
    return () => set.delete(fn)
  }

  close() {
    try {
      this.ws.close()
    } catch {
      // ignore
    }
  }
}

async function evalJs(cdp, expression) {
  const res = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  if (res.exceptionDetails) {
    const text = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Evaluation failed'
    throw new Error(text)
  }
  return res.result?.value
}

async function waitFor(cdp, stepName, predicateExpr, timeoutMs = STEP_TIMEOUT_MS, pollMs = 80) {
  const deadline = Date.now() + timeoutMs
  let lastVal = null
  while (Date.now() < deadline) {
    lastVal = await evalJs(cdp, predicateExpr)
    if (lastVal) return lastVal
    await new Promise((r) => setTimeout(r, pollMs))
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${stepName} (last value: ${JSON.stringify(lastVal)})`)
}

async function getMetrics(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics')
  const map = Object.fromEntries(metrics.map((m) => [m.name, m.value]))
  return {
    jsHeapUsedMB: (map.JSHeapUsedSize ?? 0) / (1024 * 1024),
    nodes: map.Nodes ?? 0,
  }
}

async function navigate(cdp, url) {
  const loadPromise = new Promise((resolve) => {
    const off = cdp.on('Page.loadEventFired', () => {
      off()
      resolve()
    })
  })
  const nav = await cdp.send('Page.navigate', { url })
  if (nav.errorText) {
    throw new Error(`Navigation to ${url} failed: ${nav.errorText}`)
  }
  await Promise.race([
    loadPromise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Page load timed out for ${url}`)), STEP_TIMEOUT_MS)),
  ])
}

async function killProcess(child) {
  if (!child || child.exitCode !== null || !child.pid) return
  try {
    process.kill(child.pid, 'SIGTERM')
  } catch {
    return
  }
  const exited = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 2000)
    child.once('exit', () => {
      clearTimeout(timer)
      resolve(true)
    })
  })
  if (!exited) {
    try {
      process.kill(child.pid, 'SIGKILL')
    } catch {
      // already gone
    }
  }
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2))
  let baseUrl = parsed.baseUrl
  const { online } = parsed
  const tmpRoot = os.platform() === 'linux' ? '/tmp' : os.tmpdir()
  const userDataDir = mkdtempSync(path.join(tmpRoot, 'hz-smk-'))
  let tmpBuildDir = null
  let previewProc = null
  let chromium = null
  let cdp = null

  const cleanup = async () => {
    cdp?.close()
    await killProcess(chromium)
    await killProcess(previewProc)
    for (const dir of [userDataDir, tmpBuildDir]) {
      if (!dir) continue
      try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
      } catch {
        // ignore temp dir cleanup race
      }
    }
  }

  const onSignal = async () => {
    await cleanup()
    process.exit(130)
  }
  process.once('SIGINT', onSignal)
  process.once('SIGTERM', onSignal)

  let currentStep = 'launch'
  const failures = []
  const reqUrls = new Map()
  const timings = {}

  try {
    if (!baseUrl) {
      currentStep = 'build'
      tmpBuildDir = mkdtempSync(path.join(tmpRoot, 'hz-smk-dist-'))
      const buildRes = spawnSync(
        process.execPath,
        [VITE_BIN, 'build', '--outDir', tmpBuildDir],
        { cwd: ROOT_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      )
      if (buildRes.status !== 0) {
        throw new Error(`Temporary Vite build failed:\n${buildRes.stderr || buildRes.stdout}`)
      }

      currentStep = 'preview'
      const previewPort = await getFreePort()
      previewProc = spawn(
        process.execPath,
        [VITE_BIN, 'preview', '--outDir', tmpBuildDir, '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort', '--bypass-lock'],
        { cwd: ROOT_DIR, stdio: ['ignore', 'pipe', 'pipe'] },
      )
      let previewLog = ''
      previewProc.stdout.on('data', (d) => { previewLog += String(d) })
      previewProc.stderr.on('data', (d) => { previewLog += String(d) })
      baseUrl = `http://127.0.0.1:${previewPort}`
      try {
        await waitForHttp(`${baseUrl}/`, 15_000)
      } catch (err) {
        throw new Error(`${err.message}${previewLog ? `\n${previewLog.trim()}` : ''}`)
      }
    }

    currentStep = 'launch'
    const appOrigin = new URL(baseUrl).origin
    const port = await getFreePort()
    chromium = spawn(
      CHROMIUM_BIN,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--no-first-run',
        '--no-default-browser-check',
        '--autoplay-policy=no-user-gesture-required',
        '--window-size=1280,800',
        `--remote-debugging-port=${port}`,
        `--user-data-dir=${userDataDir}`,
        'about:blank',
      ],
      {
        stdio: ['ignore', 'ignore', 'pipe'],
        env: { ...process.env, TMPDIR: tmpRoot, XDG_RUNTIME_DIR: userDataDir },
      },
    )

    let stderrBuf = ''
    chromium.stderr.on('data', (chunk) => {
      stderrBuf += String(chunk)
    })

    const wsUrl = await waitForDevTools(port)
    cdp = await CDPClient.connect(wsUrl)

    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')
    await cdp.send('Network.enable')
    await cdp.send('Performance.enable')

    if (!online) {
      const hosts = detectSupabaseHosts()
      const blockedUrls = hosts.flatMap((h) => [`*://${h}/*`, `wss://${h}/*`])
      await cdp.send('Network.setBlockedURLs', { urls: blockedUrls })
    }

    cdp.on('Runtime.exceptionThrown', (params) => {
      const desc =
        params.exceptionDetails?.exception?.description ||
        params.exceptionDetails?.text ||
        'Uncaught page error'
      failures.push({ step: currentStep, reason: `Uncaught page error: ${desc}` })
    })

    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const msg = (params.args || []).map((a) => a.description ?? a.value ?? a.type).join(' ')
        failures.push({ step: currentStep, reason: `Console error: ${msg}` })
      }
    })

    cdp.on('Network.requestWillBeSent', (params) => {
      reqUrls.set(params.requestId, params.request.url)
    })

    cdp.on('Network.responseReceived', (params) => {
      const url = params.response?.url || reqUrls.get(params.requestId) || ''
      if (url.startsWith(appOrigin) && params.response.status >= 400) {
        failures.push({
          step: currentStep,
          reason: `App asset HTTP ${params.response.status}: ${url}`,
        })
      }
    })

    cdp.on('Network.loadingFailed', (params) => {
      const url = reqUrls.get(params.requestId) || ''
      if (!url.startsWith(appOrigin)) return
      if (params.canceled || params.blockedReason === 'inspector') return
      failures.push({
        step: currentStep,
        reason: `App asset failed (${params.errorText || 'unknown'}): ${url}`,
      })
    })

    const assertNoErrors = () => {
      if (failures.length > 0) {
        const first = failures[0]
        throw new Error(`[${first.step}] ${first.reason}`)
      }
    }

    // Step 1: Title screen -> Begin -> Map + idle FPS check
    currentStep = 'title'
    const titleStart = performance.now()
    await navigate(cdp, `${baseUrl}/`)
    await waitFor(
      cdp,
      'title screen begin button',
      `(() => {
        const btn = document.querySelector('.pt-btn, .title-begin');
        if (!btn) return false;
        const r = btn.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })()`,
    )
    timings.titleLoadMs = performance.now() - titleStart
    timings.titleHeapMB = (await getMetrics(cdp)).jsHeapUsedMB
    assertNoErrors()

    currentStep = 'map'
    const mapStart = performance.now()
    await evalJs(cdp, `document.querySelector('.pt-btn, .title-begin').click()`)
    const mapInfo = await waitFor(
      cdp,
      'map screen with city nodes',
      `(() => {
        const svg = document.querySelector('.map-svg');
        const nodes = document.querySelectorAll('.map-node');
        if (!svg || nodes.length < 10) return false;
        const r = svg.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
        return {
          nodeCount: nodes.length,
          domNodes: document.querySelectorAll('*').length,
        };
      })()`,
    )
    timings.mapInteractiveMs = performance.now() - mapStart

    // Wait for the ink-wipe transition and static backdrop bake to settle before measuring idle FPS.
    await new Promise((r) => setTimeout(r, 700))
    const mapFps = await evalJs(
      cdp,
      `new Promise((resolve) => {
        const frames = [];
        let start = null;
        function tick(now) {
          if (start === null) start = now;
          frames.push(now);
          if (now - start >= 1500) {
            const elapsed = (frames[frames.length - 1] - frames[0]) / 1000;
            const count = frames.length - 1;
            resolve({ fps: elapsed > 0 ? count / elapsed : 0, frames: count });
          } else {
            requestAnimationFrame(tick);
          }
        }
        requestAnimationFrame(tick);
      })`,
    )
    timings.mapIdleFps = mapFps.fps
    if (mapFps.fps < MIN_MAP_IDLE_FPS) {
      throw new Error(`Map idle FPS ${mapFps.fps.toFixed(1)} is below minimum ${MIN_MAP_IDLE_FPS} fps`)
    }

    const mapMetrics = await getMetrics(cdp)
    timings.mapHeapMB = mapMetrics.jsHeapUsedMB
    timings.mapDomNodes = mapInfo.domNodes
    timings.mapCityNodes = mapInfo.nodeCount
    assertNoErrors()

    // Step 2: Level deep link -> stroke data loaded -> Trace step -> draw first stroke with real mouse events
    currentStep = 'level'
    await navigate(cdp, `${baseUrl}/?screen=level:tian`)
    const levelInfo = await waitFor(
      cdp,
      'level screen and hanzi-writer stroke data',
      `(() => {
        if (document.querySelector('.level-fallback-char')) {
          return { failed: true };
        }
        const screen = document.querySelector('.level-screen');
        const writerSvg = document.querySelector('.level-writer svg');
        if (!screen || !writerSvg) return false;
        const paths = writerSvg.querySelectorAll('path');
        if (paths.length === 0) return false;
        return { failed: false, strokePaths: paths.length };
      })()`,
    )
    if (levelInfo.failed) {
      throw new Error('hanzi-writer fell back to text glyph; stroke data failed to load')
    }

    currentStep = 'level-trace'
    // Advance from Meet to Trace
    await waitFor(
      cdp,
      'level Meet "Write it" button',
      `(() => {
        const btns = [...document.querySelectorAll('.level-meet button')];
        const btn = btns.find((b) => /write it/i.test(b.textContent || ''));
        if (!btn) return false;
        const r = btn.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })()`,
    )
    await evalJs(
      cdp,
      `(() => {
        const btn = [...document.querySelectorAll('.level-meet button')].find((b) => /write it/i.test(b.textContent || ''));
        btn.click();
      })()`,
    )

    await waitFor(
      cdp,
      'level trace step with stroke 1 ready',
      `(() => {
        if (document.querySelector('.level-trace .level-fallback-char')) return { failed: true };
        const meta = document.querySelector('.level-trace-meta')?.textContent || '';
        const match = meta.match(/Stroke\\s+(\\d+)\\s*\\/\\s*(\\d+)/);
        if (!match || Number(match[1]) !== 1) return false;
        const svg = document.querySelector('.level-trace .level-writer svg');
        return !!svg && !!svg.querySelector('path[clip-path]');
      })()`,
    )
    // Let the Trace step entrance transition settle, then scroll the canvas into view and sample stroke 1.
    await new Promise((r) => setTimeout(r, 400))
    const traceStrokePts = await evalJs(
      cdp,
      `(() => {
        if (document.querySelector('.level-trace .level-fallback-char')) return { failed: true };
        const meta = document.querySelector('.level-trace-meta')?.textContent || '';
        const match = meta.match(/Stroke\\s+(\\d+)\\s*\\/\\s*(\\d+)/);
        const svg = document.querySelector('.level-trace .level-writer svg');
        if (!svg || !match) return { failed: true };
        svg.scrollIntoView({ block: 'center', behavior: 'instant' });
        const medianPath = svg.querySelector('path[clip-path]');
        if (!medianPath) return { failed: true };
        const len = medianPath.getTotalLength();
        const ctm = medianPath.getScreenCTM();
        if (!ctm || !Number.isFinite(len) || len <= 0) return { failed: true };
        const pts = [];
        const samples = 12;
        // Skip hanzi-writer's extendStart() lead-in at the start of the clip-masked animation path.
        for (let i = 0; i <= samples; i++) {
          const frac = 0.2 + (0.78 * i) / samples;
          const p = medianPath.getPointAtLength(len * frac).matrixTransform(ctm);
          pts.push({ x: p.x, y: p.y });
        }
        return { failed: false, total: Number(match[2]), pts };
      })()`,
    )
    if (traceStrokePts.failed) {
      throw new Error('hanzi-writer failed on Trace step')
    }

    // Draw stroke 1 along its exact rendered median path using real CDP mouse events.
    const pts = traceStrokePts.pts
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: pts[0].x,
      y: pts[0].y,
      button: 'none',
      buttons: 0,
    })
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: pts[0].x,
      y: pts[0].y,
      button: 'left',
      buttons: 1,
      clickCount: 1,
    })
    for (let i = 1; i < pts.length; i++) {
      await new Promise((r) => setTimeout(r, 12))
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: pts[i].x,
        y: pts[i].y,
        button: 'left',
        buttons: 1,
      })
    }
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: pts[pts.length - 1].x,
      y: pts[pts.length - 1].y,
      button: 'left',
      buttons: 0,
      clickCount: 1,
    })

    const afterTrace = await waitFor(
      cdp,
      'stroke counter to advance past Stroke 1',
      `(() => {
        const meta = document.querySelector('.level-trace-meta')?.textContent || '';
        const match = meta.match(/Stroke\\s+(\\d+)\\s*\\/\\s*(\\d+)/);
        if (!match) return false;
        const cur = Number(match[1]);
        const total = Number(match[2]);
        return cur >= 2 ? { cur, total, meta: meta.trim() } : false;
      })()`,
      5000,
    )

    timings.levelHeapMB = (await getMetrics(cdp)).jsHeapUsedMB
    timings.levelStrokePaths = levelInfo.strokePaths
    timings.levelTraceStroke = `${afterTrace.cur}/${afterTrace.total}`
    assertNoErrors()

    // Step 3: Boss deep link -> Begin -> Answer question -> Fight running
    currentStep = 'boss'
    await navigate(cdp, `${baseUrl}/?screen=boss:capitals`)
    await waitFor(
      cdp,
      'boss intro screen and Begin button',
      `(() => {
        const btn = document.querySelector('.boss-btn-begin');
        return !!btn && !btn.disabled;
      })()`,
    )
    await evalJs(cdp, `document.querySelector('.boss-btn-begin').click()`)
    const beforeAnswer = await waitFor(
      cdp,
      'boss fight options',
      `(() => {
        const fight = document.querySelector('.boss-fight');
        const opts = document.querySelectorAll('.boss-option');
        const hp = document.querySelector('.boss-hp-text')?.textContent?.trim();
        const timer = document.querySelector('.boss-timer-text')?.textContent?.trim();
        if (!fight || opts.length < 2 || !hp || !timer) return false;
        return { hp, timer, optionCount: opts.length };
      })()`,
    )
    await evalJs(cdp, `document.querySelector('.boss-option').click()`)
    const afterAnswer = await waitFor(
      cdp,
      'boss answer feedback',
      `(() => {
        const correct = document.querySelector('.boss-option-correct');
        const wrong = document.querySelector('.boss-option-wrong');
        if (!correct && !wrong) return false;
        return {
          hp: document.querySelector('.boss-hp-text')?.textContent?.trim(),
          score: document.querySelector('.boss-score')?.textContent?.trim(),
          heartsLost: document.querySelectorAll('.boss-heart-lost').length,
          answeredCorrectly: !wrong,
        };
      })()`,
    )
    // Wait for feedback pause to clear and confirm next question is active (fight still running)
    await waitFor(
      cdp,
      'next boss question after answer feedback',
      `(() => {
        const fight = document.querySelector('.boss-fight');
        const opt = document.querySelector('.boss-option');
        return !!fight && !!opt && !opt.disabled;
      })()`,
    )
    timings.bossHeapMB = (await getMetrics(cdp)).jsHeapUsedMB
    assertNoErrors()

    // Print timing table
    console.log(`\nSmoke test PASSED (${baseUrl}, mode: ${online ? 'online' : 'offline/supabase-blocked'})`)
    console.log('------------------------------------------------------------')
    console.log(`Title load time          : ${timings.titleLoadMs.toFixed(0)} ms`)
    console.log(`Time to interactive map  : ${timings.mapInteractiveMs.toFixed(0)} ms`)
    console.log(`Map idle frame rate      : ${timings.mapIdleFps.toFixed(1)} fps (min ${MIN_MAP_IDLE_FPS} fps)`)
    console.log(`JS heap (after title)    : ${timings.titleHeapMB.toFixed(2)} MB`)
    console.log(`JS heap (after map)      : ${timings.mapHeapMB.toFixed(2)} MB`)
    console.log(`JS heap (after level)    : ${timings.levelHeapMB.toFixed(2)} MB (stroke paths: ${timings.levelStrokePaths}, trace: ${timings.levelTraceStroke})`)
    console.log(`JS heap (after boss)     : ${timings.bossHeapMB.toFixed(2)} MB (HP: ${beforeAnswer.hp} -> ${afterAnswer.hp}, score: ${afterAnswer.score})`)
    console.log(`Map DOM nodes            : ${timings.mapDomNodes} (city/boss nodes: ${timings.mapCityNodes})`)
    console.log('------------------------------------------------------------')

    if (stderrBuf && process.env.SMOKE_DEBUG) {
      console.error(stderrBuf)
    }
  } catch (err) {
    console.error(`\nSmoke test FAILED at step "${currentStep}": ${err instanceof Error ? err.message : String(err)}`)
    if (failures.length > 0) {
      console.error('Recorded page/network errors:')
      for (const f of failures) {
        console.error(`  - [${f.step}] ${f.reason}`)
      }
    }
    process.exitCode = 1
  } finally {
    await cleanup()
  }
}

await main()
