// Records the editor for the README: a script moves a drawn cursor, and every frame is a screenshot of a clock that only
// goes on between frames, so nothing stutters however slow the capture is. Needs Chrome and ffmpeg.

import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
/** Runs in the page before anything else. */
const CLOCK = `(() => {
  const raf = window.requestAnimationFrame.bind(window), start = performance.now.bind(performance); let now = start(), n = 0, live = true, last = now, list = new Map()
  performance.now = () => now
  window.requestAnimationFrame = f => { list.set(++n, f); return n }; window.cancelAnimationFrame = i => list.delete(i)
  const step = ms => { now += ms; const l = [...list.values()]; list = new Map(); for (const f of l) try { f(now) } catch (e) { console.error(e) } }
  const loop = () => { const t = start(); if (live) step(t - last); last = t; raf(loop) }; raf(loop)
  window.__hold = () => { live = false }; window.__step = ms => { step(ms); return new Promise(ok => raf(() => ok(0))) }
  let c, was = null
  window.__cursor = (x, y, down) => {
    if (!c) { c = document.createElement('div'); c.popover = 'manual'; c.style.cssText = 'position:fixed;margin:0;padding:0;border:0;background:none;overflow:visible;width:28px;height:28px;pointer-events:none;inset:auto'; c.innerHTML = '<svg width="28" height="28" viewBox="0 0 28 28" style="display:block;filter:drop-shadow(0 2px 3px #0009);transform-origin:3px 2px"><path d="M3 2v19.500l5.300-5 3.400 7.700 3.600-1.600-3.400-7.500h7.300z" fill="#fff" stroke="#111" stroke-width="1.600" stroke-linejoin="round"/></svg>'; document.body.append(c) }
    const top = document.querySelectorAll('dialog[open]').length; if (top !== was) { was = top; try { c.hidePopover() } catch {} c.showPopover() }
    if (window.__finger) { c.innerHTML = '<i style="display:block;width:44px;height:44px;border-radius:50%;background:#ffffff59;box-shadow:0 0 0 2px #fff,0 3px 12px #0008"></i>'; c.style.left = x - 22 + 'px'; c.style.top = y - 22 + 'px'; c.style.opacity = down ? 1 : .55; c.firstChild.style.scale = down ? .72 : 1; return }
    c.style.left = x - 3 + 'px'; c.style.top = y - 2 + 'px'; c.firstChild.style.scale = down ? .84 : 1
  }
})()`

export interface Look { w: number; h: number; /** Pixels to a CSS pixel in the video. */ scale: number; /** And in the page: more, so that a close look is sharp. */ sharp?: number; fps: number; /** A finger in place of the arrow, on a page the size of a phone. */ touch?: boolean }
type P = [number, number]; type Box = [number, number, number, number]
const ease = (t: number) => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, sleep = (ms: number) => new Promise(ok => setTimeout(ok, ms))

export async function open(url: string, look: Look) {
  const profile = mkdtempSync(join(tmpdir(), 'rbxui-rec-')), chrome = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const base = await new Promise<string>((ok, no) => { let s = ''; chrome.stderr.on('data', d => { s += d; const m = /ws:\/\/([\d.:]+)\//.exec(s); if (m) ok(`http://${m[1]}`) }); setTimeout(() => no(new Error('Chrome did not start')), 15000) })
  const tab = (await (await fetch(`${base}/json`)).json() as any[]).find(t => t.type === 'page'), ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(ok => { ws.onopen = ok })
  let n = 0; const waiting = new Map<number, [(v: any) => void, (e: Error) => void]>()
  ws.onmessage = e => { const m = JSON.parse(String(e.data)), w = waiting.get(m.id); if (!w) { if (m.method === 'Runtime.exceptionThrown') console.error('page:', m.params.exceptionDetails.exception?.description?.slice(0, 300)); return } waiting.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result) }
  const cdp = (method: string, params: object = {}) => new Promise<any>((ok, no) => { waiting.set(++n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params })) })
  const js = async (expression: string) => { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'the page failed'); return r.result.value }
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: look.w, height: look.h, deviceScaleFactor: look.sharp ?? look.scale, mobile: !!look.touch })
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.__finger = ${!!look.touch}; ${CLOCK}` }); await cdp('Page.navigate', { url })
  for (let i = 0; i < 80 && !await js(`document.readyState === 'complete' && !document.getElementById('boot')`).catch(() => false); i++) await sleep(150)
  await sleep(1200)

  let at: P = [look.w * 0.62, look.h * 0.9], down = false, film: ReturnType<typeof spawn> | null = null, frames = 0
  const full: Box = [0, 0, look.w, look.h]; let cam = full, from = full, to = full, turn = 0, turns = 0
  const shot = async (type: 'jpeg' | 'png' = 'png') => Buffer.from((await cdp('Page.captureScreenshot', { format: type, ...(type === 'jpeg' ? { quality: 96 } : {}), clip: { x: cam[0], y: cam[1], width: cam[2], height: cam[3], scale: look.w / cam[2] * look.scale / (look.sharp ?? look.scale) } })).data, 'base64')
  const mouse = (type: string, extra: object = {}) => cdp('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: down || type !== 'mouseMoved' ? 'left' : 'none', buttons: down ? 1 : 0, ...extra })
  const frame = async () => { if (turn < turns) { const k = ease(++turn / turns); cam = from.map((v, i) => v + (to[i]! - v) * k) as Box } await js(`__cursor(${at[0]},${at[1]},${down})`); await js(`__step(${1000 / look.fps})`); if (film) { const b = await shot('jpeg'); if (!film.stdin!.write(b)) await new Promise(ok => film!.stdin!.once('drain', ok)); frames++ } }
  const api = {
    js, shot, cdp, save: async (path: string) => writeFileSync(path, await shot()), seconds: () => frames / look.fps,
    /** The middle of what a selector finds, or of the nth button with this text. */
    find: async (what: string): Promise<P> => { const p = await js(`(() => { const e = ${what.startsWith('=') ? `[...document.querySelectorAll('button, label, option')].filter(b => b.offsetParent && b.textContent.trim() === ${JSON.stringify(what.slice(1))}).at(-1)` : `document.querySelector(${JSON.stringify(what)})`}; if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`); if (!p) throw new Error(`Nothing is ${what}`); return p },
    /** Where an element of the UI is on the canvas, by its path. Only with the page straight from src, as before a build. */
    on: async (path: string): Promise<P> => { const p = await js(`(async () => { const [v, s, a] = await Promise.all(['view', 'state'].map(m => import('/src/web/' + m + '.ts')).concat(import('/src/core/agent.ts'))), n = a.find(s.app.doc, ${JSON.stringify(path)}), b = v.boxOf(n.id), r = document.getElementById('stage').getBoundingClientRect(); return b && [r.left + v.camera.x + (b.x + b.w / 2) * v.camera.z, r.top + v.camera.y + (b.y + b.h / 2) * v.camera.z] })()`); if (!p) throw new Error(`${path} is not showing`); return p },
    film: async (path: string) => { await js('__hold()'); film = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(look.fps), '-i', '-', '-vf', `scale=${Math.round(look.w * look.scale)}:${Math.round(look.h * look.scale)}`, '-c:v', 'libx264', '-crf', '14', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path], { stdio: ['pipe', 'inherit', 'inherit'] }) },
    wait: async (seconds: number) => { for (let i = 0; i < Math.round(seconds * look.fps); i++) await frame() },
    /** Moves the camera to a part of the page, while whatever comes next goes on. The whole page without one. */
    look: (x?: number, y?: number, width = look.w / 2, seconds = 0.9) => { const h = width * look.h / look.w; from = cam; to = x === undefined || y === undefined ? full : [Math.min(Math.max(0, x - width / 2), look.w - width), Math.min(Math.max(0, y - h / 2), look.h - h), width, h]; turn = 0; turns = Math.round(seconds * look.fps) },
    /** Lets the server and pictures catch up, off camera. */
    settle: async (ms = 350) => { await sleep(ms); await js('__step(0)') },
    move: async (to: P | string, seconds = 0.6) => { const b = typeof to === 'string' ? await api.find(to) : to, a = at, n = Math.max(1, Math.round(seconds * look.fps)); for (let i = 1; i <= n; i++) { const k = ease(i / n); at = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; await mouse('mouseMoved'); await frame() } },
    /** `held` is a modifier: 4 for ⌘. */
    press: async (count = 1, held = 0) => { down = true; await mouse('mousePressed', { clickCount: count, modifiers: held }); await frame(); await frame(); await frame(); await mouse('mouseReleased', { clickCount: count, buttons: 0, modifiers: held }); down = false; await frame() },
    click: async (to: P | string, seconds = 0.6, held = 0) => { await api.move(to, seconds); await frame(); await api.press(1, held) },
    drag: async (to: P, seconds = 0.8) => { down = true; await mouse('mousePressed', { clickCount: 1 }); await api.move(to, seconds); await mouse('mouseReleased', { clickCount: 1, buttons: 0 }); down = false; await frame() },
    key: async (key: string, code = key, vk = 0) => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, ...(key.length === 1 ? { text: key } : {}) }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk }) },
    type: async (text: string, seconds = 0.05) => { for (const c of text) { await cdp('Input.insertText', { text: c }); await api.wait(seconds) } },
    cut: async () => { if (!film) return; const f = film; film = null; await new Promise(ok => { f.on('close', ok); f.stdin!.end() }) },
    close: async () => { await api.cut(); ws.close(); chrome.stderr.destroy(); chrome.kill(); chrome.unref(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }) },
  }
  return api
}
