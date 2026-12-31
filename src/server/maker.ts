// Images made from a description: by ChatGPT, through the Codex app and the person's own sign-in, or by OpenAI's or
// Google's API with a key from Settings. From Media Stitch Web. None is required: without one, asking says what to set up.

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import type { Settings } from './settings.ts'
import { clearness, cutout, decode, encode, shrink, trim } from './png.ts'

export const SHAPES = { square: [1024, 1024], portrait: [1024, 1536], landscape: [1536, 1024] } as const
export type Shape = keyof typeof SHAPES
export interface Asked { prompt: string; shape?: Shape; /** Cut out, with nothing behind it. */ clear?: boolean; /** A frame to be 9-sliced. */ slice?: boolean; /** The longer side, in pixels. */ size?: number; text?: boolean; /** Images to follow the look of. */ like?: string[]; draft?: boolean }
export type Maker = 'chatgpt' | 'openai' | 'gemini'
type Ready = { ready: boolean; note: string }
export interface MakerStatus { chatgpt: Ready; openai: Ready; gemini: Ready; using: Maker | null; why: string }

const WIN = process.platform === 'win32'
const PATH = [process.env.PATH ?? '', ...(WIN ? [] : ['/opt/homebrew/bin', '/usr/local/bin', join(homedir(), '.local/bin')])].join(delimiter)
/** npm's codex.cmd on Windows needs a shell, which would read the prompt as commands. Its script is run with Node instead. */
function command(): [string, string[]] {
  if (process.env.RBXUI_CODEX) return [process.env.RBXUI_CODEX, []]
  // codex-retry, where it is installed, tries other models when the default one is busy.
  const retry = join(homedir(), '.local/bin/codex-retry'); if (!WIN) return existsSync(retry) ? [retry, []] : ['codex', []]
  for (const dir of PATH.split(delimiter)) { const script = join(dir, 'node_modules', '@openai', 'codex', 'bin', 'codex.js'); if (dir && existsSync(join(dir, 'codex.cmd')) && existsSync(script)) return [process.execPath, [script]] }
  return ['codex', []]
}
const running = new Set<ReturnType<typeof spawn>>()
/** Stops it and whatever it started. */
function stop(p: ReturnType<typeof spawn>) {
  if (p.pid === undefined || p.exitCode !== null) return
  if (WIN) spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); else try { process.kill(-p.pid, 'SIGTERM') } catch { p.kill('SIGTERM') }
}
export const stopAll = () => { for (const p of running) stop(p) }
const run = (cmd: string, args: string[], seconds: number, cwd?: string) => new Promise<{ code: number | null; out: string }>(done => {
  let out = ''; const p = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: !WIN, env: { ...process.env, PATH } })
  running.add(p); const timer = setTimeout(() => stop(p), seconds * 1000), end = (code: number | null) => { clearTimeout(timer); running.delete(p); done({ code, out }) }
  const add = (d: Buffer) => { out = (out + d).slice(-20_000) }
  p.stdout.on('data', add); p.stderr.on('data', add); p.on('error', e => { out = e.message; end(null) }); p.on('close', end)
})

let codexSeen: { at: number; ready: boolean; note: string } | null = null
async function codex(again: boolean) {
  if (!again && codexSeen && Date.now() - codexSeen.at < 60_000) return codexSeen
  const [cmd, pre] = command(), r = await run(cmd.endsWith('codex-retry') ? 'codex' : cmd, [...pre, 'login', 'status'], 15), ready = r.code === 0 && /chatgpt/i.test(r.out)
  const note = r.code === null ? 'Codex is not installed. Install it (npm install -g @openai/codex), then run codex login and sign in with ChatGPT.'
    : ready ? 'Signed in through Codex. Images count toward your ChatGPT plan’s image limit.'
    : /api key/i.test(r.out) ? 'Codex is signed in with an API key, not ChatGPT. Run codex login and choose Sign in with ChatGPT, or add the key below.'
    : 'Codex is installed but not signed in. Run codex login in a terminal and sign in with ChatGPT.'
  return (codexSeen = { at: Date.now(), ready, note })
}
export async function makerStatus(s: Settings, again = false): Promise<MakerStatus> {
  const c = await codex(again), k = s.openaiKey, g = s.geminiKey, chatgpt = { ready: c.ready, note: c.note }
  const openai = { ready: !!k, note: k ? `Key ending ${k.slice(-4)}. OpenAI bills each image to it.` : 'No key. Make one at platform.openai.com under API keys.' }
  const gemini = { ready: !!g, note: g ? `Key ending ${g.slice(-4)}. Google bills each image to it.` : 'No key. Make one at aistudio.google.com. Its project needs billing turned on.' }
  const all = { chatgpt, openai, gemini }, want = s.now.images, using = want === 'off' ? null : (want === 'auto' ? ['chatgpt', 'openai', 'gemini'] as const : [want]).find(m => all[m].ready) ?? null
  const why = using ? '' : want === 'off' ? 'Image generation is turned off in Settings.' : want !== 'auto' ? all[want].note : 'Nothing is set up to generate images. In Settings, sign in to ChatGPT through Codex, or add an OpenAI or Gemini API key.'
  return { ...all, using, why }
}

/** The color behind a frame, which is cut away afterwards: one the frame is not likely to have. */
const KEY = (prompt: string) => /pink|magenta|purple|violet|neon/i.test(prompt) ? 'pure green (#00FF00)' : 'pure magenta (#FF00FF)'

/** One image, ready to use: cut out, trimmed and made small enough if that was asked. */
export async function make(s: Settings, a: Asked): Promise<{ png: Buffer; by: string; note?: string }> {
  const st = await makerStatus(s); if (!st.using) throw new Error(st.why)
  const shape = a.shape ?? 'square', [w, h] = SHAPES[shape]
  const prompt = [a.prompt.trim().replace(/[.\s]*$/, '.'), a.slice ? `It is one empty UI frame made to be 9-sliced, seen perfectly straight on, with nothing in it. All four corners match, and all of their decoration stays within the outer fifth. Between the corners each edge is one plain straight band, the same from end to end, with no ornament, gem, notch or highlight in the middle. The center is one flat, solid color with no texture, gradient or pattern. The frame nearly fills the image, ${st.using === 'gemini' ? 'on a genuinely transparent background, with no shadow and no glow outside it.' : `on a perfectly flat, solid ${KEY(a.prompt)} backdrop that goes to every edge: not transparent, no shadow, no glow. That color is nowhere in the frame.`}` : a.clear ? 'One subject, whole and centered, on a genuinely transparent background: no backdrop, no floor, no cast shadow, no checkerboard drawn in.' : '',
    a.text ? 'Only the lettering asked for.' : 'No text, letters or numbers.', 'Wholly original: no logos, brand names or watermark.', `${shape}, ${w}x${h}.`].filter(Boolean).join(' ')
  // Gemini cuts a frame out itself. The others are given a backdrop, which is cut away here.
  const asked = a.slice ? { ...a, clear: st.using === 'gemini' } : a
  const got = st.using === 'openai' ? await viaAPI(s.openaiKey, prompt, `${w}x${h}`, asked) : st.using === 'gemini' ? await viaGemini(s.geminiKey, prompt, asked) : await viaChatGPT(prompt, a)
  let r = decode(got); if (!r) return { png: got, by: st.using }
  if (a.slice) r = cutout(r) ?? r
  const cut = clearness(r) > 0.02
  if (cut && a.clear) r = trim(r)
  return { png: encode(shrink(r, a.size ?? 1024)), by: st.using, ...(a.clear && !cut ? { note: 'It came back with a background, not cut out. Look at it, and make it again if that matters.' } : {}) }
}

async function viaAPI(key: string, prompt: string, size: string, a: Asked): Promise<Buffer> {
  // gpt-image-1.5 is the one that can leave the background clear.
  const model = process.env.RBXUI_IMAGE_MODEL || 'gpt-image-1.5', quality = a.draft ? 'low' : 'high', background = a.clear ? 'transparent' : 'opaque'
  let body: FormData | string, path = 'generations'
  if (a.like?.length) { const f = new FormData(); for (const [k, v] of Object.entries({ model, size, quality, background, output_format: 'png', prompt: `Match the style of the images given. ${prompt}` })) f.set(k, v); for (const p of a.like) f.append('image[]', new Blob([await readFile(p) as BlobPart], { type: p.endsWith('.jpg') ? 'image/jpeg' : 'image/png' }), p.endsWith('.jpg') ? 'like.jpg' : 'like.png'); body = f; path = 'edits' }
  else body = JSON.stringify({ model, prompt, size, quality, background, output_format: 'png', n: 1 })
  const r = await fetch(`https://api.openai.com/v1/images/${path}`, { method: 'POST', headers: { authorization: `Bearer ${key}`, ...(typeof body === 'string' ? { 'content-type': 'application/json' } : {}) }, body, signal: AbortSignal.timeout(300_000) })
  const j: any = await r.json().catch(() => ({})); if (!r.ok) throw new Error(r.status === 401 ? 'OpenAI turned the key down. Check it in Settings.' : `OpenAI said: ${j?.error?.message ?? r.statusText}`)
  const b64 = j?.data?.[0]?.b64_json; if (!b64) throw new Error('OpenAI sent back no image'); return Buffer.from(b64, 'base64')
}
/** Nano Banana 3 is the Gemini model that can leave the background clear. Google is asked not to keep the request. */
async function viaGemini(key: string, prompt: string, a: Asked): Promise<Buffer> {
  const like = await Promise.all((a.like ?? []).map(async p => ({ type: 'image', mime_type: p.endsWith('.jpg') ? 'image/jpeg' : 'image/png', data: (await readFile(p)).toString('base64') })))
  const body = { model: process.env.RBXUI_GEMINI_MODEL || 'gemini-nano-banana-3', store: false, input: [...like, { type: 'text', text: like.length ? `Match the style of the images given. ${prompt}` : prompt }],
    response_format: { type: 'image', mime_type: 'image/png', background: a.clear ? 'transparent' : 'opaque', aspect_ratio: { square: '1:1', portrait: '2:3', landscape: '3:2' }[a.shape ?? 'square'], image_size: '1K' }, ...(a.draft ? { generation_config: { thinking_level: 'minimal' } } : {}) }
  const r = await fetch(`${process.env.RBXUI_GEMINI_API ?? 'https://generativelanguage.googleapis.com'}/v1beta/interactions`, { method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json', 'api-revision': '2026-05-20' }, body: JSON.stringify(body), signal: AbortSignal.timeout(300_000) })
  const j: any = await r.json().catch(() => ({})), said = String(j?.error?.message ?? r.statusText)
  if (!r.ok) throw new Error(/api.?key/i.test(said) || r.status === 401 ? 'Google turned the key down. Check it in Settings.' : r.status === 429 && /free tier/i.test(said) ? 'This Gemini key is on Google’s free tier, which makes no images. Turn on billing for its project at aistudio.google.com, then try again.' : r.status === 429 ? `Google’s limit for this key was reached, or its project has no billing. Limits are at aistudio.google.com. Google said: ${said.slice(0, 300)}` : `Google said: ${said.slice(0, 300)}`)
  const out = (j?.steps ?? []).filter((x: any) => x.type === 'model_output').flatMap((x: any) => x.content ?? []), b64 = out.find((c: any) => c.type === 'image')?.data
  if (!b64) throw new Error(`Gemini sent back no image${out.find((c: any) => c.type === 'text')?.text ? `: ${out.find((c: any) => c.type === 'text').text.slice(0, 200)}` : '. It may have refused the description'}`)
  return Buffer.from(b64, 'base64')
}
/** ChatGPT's image tool, run by Codex in a folder of its own, from which the image is collected. */
async function viaChatGPT(prompt: string, a: Asked): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), 'rbxui-image-'))
  try {
    const [cmd, pre] = command(), like = a.like ?? []
    const r = await run(cmd, [...pre, 'exec', '--skip-git-repo-check', '--ephemeral', '-s', 'workspace-write', ...like.flatMap(p => ['-i', p]), '--', `Use $imagegen to generate ONE image${like.length ? ', matching the style of the attached images' : ''}: ${prompt} Copy the PNG as it is, with its alpha, into the current directory as picture.png`], 600, dir)
    const all = await readdir(dir), png = all.find(f => f === 'picture.png') ?? all.find(f => f.toLowerCase().endsWith('.png'))
    if (png) return await readFile(join(dir, png))
    if (/too many requests|429|usage limit|rate limit/i.test(r.out)) throw new Error('ChatGPT is busy or its image limit was reached. Try again in a few minutes, or add an OpenAI or Gemini API key in Settings.')
    if (/not logged in|not signed in|codex login|log in again|session (has )?expired/i.test(r.out)) { codexSeen = null; throw new Error('Codex is no longer signed in to ChatGPT. Run codex login in a terminal.') }
    throw new Error(`ChatGPT made no image: ${r.out.trim().split('\n').slice(-3).join(' ').slice(0, 300) || 'it took too long'}`)
  } finally { await rm(dir, { recursive: true, force: true }) }
}
