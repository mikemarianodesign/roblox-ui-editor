// The canvas: the design on a device, and what is done to it with a pointer.

import { flowOf, reorder, shown, type Doc, type Edit } from '../core/edits.ts'
import { layoutScreen, painted, TOPBAR, type Area, type Box, FONT, screenArea } from '../core/layout.ts'
import { resolve, staged, STAGE, type Look, type View } from '../core/resolve.ts'
import { peeked, Player, shows } from '../core/live.ts'
import { lasts, pulse, waits, type Emitting } from '../core/particles.ts'
import { get, isButton, isGui, isEmitter, isImage, isText, SHORTCUTS, type FontFace, type Node, type UDim2, type Value, type Vec2 } from '../core/model.ts'
import { inputOf, modals, overControls, reveal, Selection, stops, touchControls, type Input, type Way } from '../core/input.ts'
import { localId } from '../core/images.ts'
import { review, scrolls, topbar } from '../core/review.ts'
import { DEVICE, type Device } from '../core/devices.ts'
import { draw, fly, STILL, type Images } from '../render/draw.ts'
import { fontsOf } from '../core/rich.ts'
import { cssFont, hasFont, loadFont, measure } from '../render/fonts.ts'
import { above, app, whole, chosen, commit, node, opens, parent, preview, refresh, rewind, screens, seen as file, select, single, tops, view, watch } from './state.ts'
import { home, insert, make, setAll } from './actions.ts'
import { canvasTag } from './code.ts'
import { $, toast } from './ui.ts'

type P = { x: number; y: number }
const stage = $('stage'), canvas = $<HTMLCanvasElement>('canvas'), over = document.getElementById('overlay') as unknown as SVGSVGElement, words = $<HTMLTextAreaElement>('words')
export const camera = { x: 0, y: 0, z: 1, fitted: true }

// MARK: where everything is

interface Seen { box: Box; /** What clips it, if something does. */ clip: Area | null; /** To the device's pixels, from this one's own (with its turn) and from its parent's. */ m: DOMMatrix; pm: DOMMatrix }
let seen = new Map<string, Seen>(), roots: Box[] = []
export const boxOf = (id: string) => seen.get(id)?.box
const turned = (b: Box, m: DOMMatrix) => { const r = get<number>(b.node, 'Rotation') ?? 0; return r ? m.multiply(new DOMMatrix().translate(b.x + b.w / 2, b.y + b.h / 2).rotate(r).translate(-b.x - b.w / 2, -b.y - b.h / 2)) : m }
function place() {
  ({ roots, seen } = laid(play ? play.trees : peeked(screens(), app.peek), view()))
}
function laid(screens: Node[], v: View) {
  const seen = new Map<string, Seen>(), roots = screens.filter(s => s.props?.Enabled !== false).map((s, i) => ({ s, i })).sort((a, b) => (get<number>(a.s, 'DisplayOrder') - get<number>(b.s, 'DisplayOrder')) || a.i - b.i).map(x => layoutScreen(x.s, v.w, v.h, v.insets, measure))
  const walk = (b: Box, pm: DOMMatrix, clip: Area | null) => {
    const m = b.node.class === 'ScreenGui' ? pm : turned(b, pm); seen.set(b.node.id!, { box: b, m, pm, clip })
    if ((get(b.node, 'ClipsDescendants') || b.node.class === 'CanvasGroup') && m.b === 0) { const q = clip ?? b, x = Math.max(q.x, b.x), y = Math.max(q.y, b.y); clip = { x, y, w: Math.max(0, Math.min(q.x + q.w, b.x + b.w) - x), h: Math.max(0, Math.min(q.y + q.h, b.y + b.h) - y) } }
    for (const c of b.children) walk(c, m, clip)
  }
  for (const r of roots) walk(r, new DOMMatrix(), null)
  return { roots, seen }
}
const to = (m: DOMMatrix, p: P): P => { const q = m.transformPoint(p); return { x: q.x, y: q.y } }
const holds = (b: Area, p: P, by = 0) => p.x >= b.x - by && p.y >= b.y - by && p.x <= b.x + b.w + by && p.y <= b.y + b.h + by
const empty = (n: Node) => !isText(n) && !(isImage(n) && get(n, 'Image')) && get<number>(n, 'BackgroundTransparency') >= 1 && !n.children?.some(c => c.class === 'UIStroke' || c.class === 'UIShadow')

/** From the screen down to what shows at this point. A frame with nothing to see lets a click through. */
function hit(b: Box, p: P, any = false): Box[] | null {
  if (b.node.locked) return null
  const top = b.node.class === 'ScreenGui', inside = holds(b, to(seen.get(b.node.id!)!.m.inverse(), p))
  if (!top && !inside && get(b.node, 'ClipsDescendants') && !get(b.node, 'Rotation')) return null
  for (const c of painted(b).reverse()) { const r = hit(c, p, any); if (r) return [b, ...r] }
  return !top && inside && (any || !empty(b.node) || app.selected.has(b.node.id!)) ? [b] : null
}
const path = (p: P, any = false) => { for (const r of [...roots].reverse()) { const h = hit(r, p, any); if (h) return h.map(b => b.node) } return null }
/** A click takes the outermost element, or one beside or inside what is selected; a double click goes one in. */
function pick(p: P, deep = false, further = false): Node | undefined {
  const h = path(p); if (!h) return
  if (deep) return h.at(-1)
  const s = single(), inside = new Set(s ? [s, ...above(s.id!)] : [])
  let i = 1
  while (i + 1 < h.length && inside.has(h[i]!) && h[i] !== s) i++
  if (further && h[i] === s && i + 1 < h.length) i++
  return h[i]
}

// MARK: images and fonts, fetched as they are met

const images: Images = new Map()
export const imageUrl = (v: string): string | null => { if (v === SPARKLES) return '/src/particles/Sparkle.png'; const own = localId(v); if (own) return `/api/picture?id=${own}`; const id = /^(?:rbxassetid:\/\/|https?:\/\/(?:www\.)?roblox\.com\/asset\/?\?id=)?(\d+)$/.exec(v.trim())?.[1]; return id ? `/api/image?id=${id}` : v.startsWith('rbxasset://') ? v.replace('rbxasset://', '/rbxcontent/') : null }
const coming = new Map<string, Promise<void>>()
/** What Roblox shows without a texture, in a format that browsers do not read: something like it. */
const SPARKLES = 'rbxasset://textures/particles/sparkles_main.dds'
/** Get an image, once. It resolves either way: what is missing is drawn as missing. */
function fetchPicture(v: string): Promise<void> {
  const have = coming.get(v); if (have) return have
  const u = imageUrl(v), p = !u ? Promise.resolve(void missing.add(v)) : new Promise<void>(ok => { const i = new Image(); i.onload = () => { images.set(v, i); missing.delete(v); refresh(); ok() }; i.onerror = () => { if (!missing.has(v)) toast(localId(v) ? 'An image this file uses is not in Images any more' : `There is no image to show for ${v}`); missing.add(v); refresh(); ok() }; i.src = u })
  coming.set(v, p); return p
}
const fetchFont = (f: FontFace) => { const k = JSON.stringify(f), have = coming.get(k); if (have) return have; const p = loadFont(f).then(note => { refresh(); if (note) toast(note) }, e => toast((e as Error).message)); coming.set(k, p); return p }
/** The fonts and images of these that are not here yet. */
function needed(n: Node): Promise<void>[] {
  const v = isImage(n) ? get<string>(n, 'Image') : isEmitter(n) ? get<string>(n, 'TextureContent') : ''
  return [...(isText(n) ? fontsOf(n).filter(f => !hasFont(f)).map(fetchFont) : []), ...(v && !images.has(v) ? [fetchPicture(v)] : []), ...(n.children ?? []).flatMap(needed)]
}
const missing = new Set<string>()
export const picture = (v: string) => images.get(v)

// MARK: drawing

function fit() { const v = view(), r = stage.getBoundingClientRect(), z = Math.min((r.width - 64) / v.w, (r.height - 170) / v.h, 2); camera.z = Math.max(0.05, z); camera.x = (r.width - v.w * camera.z) / 2; camera.y = (r.height - 20 - v.h * camera.z) / 2; camera.fitted = true }
export function zoomTo(z: number | 'fit' | 'selection', at?: P) {
  if (z === 'fit') { fit(); return refresh() }
  if (z === 'selection') { // what is being worked on, clear of the bars above and below the canvas
    place(); const all = play ? [] : [...app.selected].flatMap(id => boxOf(id) ?? []); if (!all.length) { fit(); return refresh() }
    const x = Math.min(...all.map(b => b.x)), y = Math.min(...all.map(b => b.y)), b = { x, y, w: Math.max(...all.map(b => b.x + b.w)) - x, h: Math.max(...all.map(b => b.y + b.h)) - y }
    const r = stage.getBoundingClientRect(), top = 56, room = Math.max(40, r.height - top - 84), k = Math.max(0.05, Math.min((r.width - 48) / Math.max(1, b.w), room / Math.max(1, b.h), 1))
    camera.z = k; camera.x = r.width / 2 - (b.x + b.w / 2) * k; camera.y = top + room / 2 - (b.y + b.h / 2) * k; camera.fitted = false; return refresh()
  }
  z = Math.max(0.05, Math.min(16, z)); const r = stage.getBoundingClientRect(), p = at ?? { x: r.width / 2, y: r.height / 2 }, k = z / camera.z
  camera.x = p.x - (p.x - camera.x) * k; camera.y = p.y - (p.y - camera.y) * k; camera.z = z; camera.fitted = false; refresh()
}
let guides: [P, P][] = [], marquee: Area | null = null, drop: Area | null = null, hover: string | null = null

function paint() {
  if (!app.name) return
  if (play && play.file !== app.name) stop()
  let more = false; if (play) { const v = view(), key = `${v.w} ${v.h} ${v.input}`; if (play.on !== key) { if (play.on) play.player.settle(); play.on = key } const f = play.player.frame(performance.now() / 1000); play.trees = f.trees; more = f.moving }
  (play ? play.trees : screens()).forEach(needed)
  if (camera.fitted) fit()
  place()
  const r = stage.getBoundingClientRect(), d = devicePixelRatio, W = Math.round(r.width * d), H = Math.round(r.height * d), v = view()
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
  const c = canvas.getContext('2d')!, z = camera.z
  c.resetTransform(); c.clearRect(0, 0, W, H); c.setTransform(d * z, 0, 0, d * z, d * camera.x, d * camera.y)
  c.save(); c.beginPath(); c.rect(0, 0, v.w, v.h)
  c.fillStyle = '#74879b'; c.fill(); c.clip()
  world(c, v); flying = false
  const pad = !app.component && v.input === 'Touch' && (app.safe || play)
  draw(c, pad ? roots.filter(r => !overControls(r.node)) : roots, images, emitting)
  if (pad) { controls(c, v, play?.stick, play?.jump); draw(c, roots.filter(r => overControls(r.node)), images, emitting) }
  for (const s of seen.values()) if (isImage(s.box.node) && !images.has(get(s.box.node, 'Image'))) blank(c, s, z)
  if (app.safe && !app.component) safe(c, z, v)
  const chosen_ = gamepad() && play?.pad.at && seen.get(play.pad.at); if (chosen_) ring(c, chosen_)
  c.restore()
  marks()
  if (play) { if (gamepad()) follows(play); else play.pad.at = null }
  if (more || flying) again()
}
// MARK: particles

/** Whether any particle still moves, so that the next frame has to be drawn. */
let flying = false
/** While editing, only the emitters of what is selected move: when each was last changed or set off, and as what. */
const tried = new Map<string, { as: string; at: number }>(), begun = new Map<string, number>()
/** Set a burst off on the canvas, to look at it. */
export function tryBurst(...ids: string[]) { const at = performance.now() / 1000; for (const id of ids) { const n = node(id); if (n) tried.set(id, { as: JSON.stringify(n.props), at }) } refresh() }
function emitting(n: Node): Emitting {
  const now = performance.now() / 1000, id = n.id!, on = get<boolean>(n, 'Enabled') && get<number>(n, 'Rate') > 0
  const air = (bursts: Emitting['bursts'], since: number): Emitting => { if (on || bursts.some(b => now - b.at < lasts(n) + pulse(b.count))) flying = true; return { now, since, bursts } }
  if (play) { if (!begun.has(id)) begun.set(id, now); return air(play.player.bursts(id), begun.get(id)!) }
  begun.clear(); if (!chosen().some(c => c.children?.some(m => m.id === id))) return STILL()
  if (on) return air([], -Infinity)
  // Another setting is seen right away.
  const as = JSON.stringify(n.props), had = tried.get(id); if (had?.as !== as) tried.set(id, { as, at: now }); const t = tried.get(id)!
  return air([{ at: t.at + (whole(id)?.burst?.delay ?? 0), count: whole(id)?.burst?.count ?? 16 }], now)
}
/** The textures of the presets, by name. */
const textures = new Map<string, Promise<HTMLImageElement>>()
export const texture = (name: string) => { let p = textures.get(name); if (!p) textures.set(name, p = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(`${name} could not be read`)); i.src = `/src/particles/${name}.png` })); return p }
/** Emitters as they move, small, with the names of textures for images. It goes on for as long as the canvas is on the page, and rests while it is out of sight. */
export async function trailer(c: HTMLCanvasElement, all: Node[], w: number, h: number, big = false) {
  const d = Math.min(2, devicePixelRatio), nodes = all.map((n, i) => ({ ...n, id: `${n.name} ${i}` })), art = new Map<string, HTMLImageElement>(); for (const n of nodes) { const t = get<string>(n, 'TextureContent'); art.set(t, await texture(t)) }
  const x = c.getContext('2d')!, from = performance.now() / 1000, bursts = nodes.some(n => n.burst), z = big ? h / 620 : bursts ? 0.5 : 0.62, loop = big ? 2.6 : 1.6; c.width = w * d; c.height = h * d; let seen = true; new IntersectionObserver(e => { seen = e.at(-1)!.isIntersecting }).observe(c)
  const at = big ? bursts ? { w: 180, h: 180, y: 220 } : { w: 330, h: 90, y: 330 } : { w: w / z * 0.6, h: h / z * 0.4, y: h / z * (bursts ? 0.42 : 0.3) }
  const box = { node: { class: 'Frame', id: 'f', props: { BackgroundTransparency: 1, BorderSizePixel: 0 }, children: nodes }, x: (w / z - at.w) / 2, ...at, k: 1, pk: 1, children: [] } as unknown as Box
  const go = () => {
    if (!c.isConnected) return; requestAnimationFrame(go); if (!seen) return
    const now = performance.now() / 1000, t = from + Math.floor((now - from) / loop) * loop; x.setTransform(d * z, 0, 0, d * z, 0, 0); x.clearRect(0, 0, w / z, h / z)
    if (big) { x.fillStyle = '#3a4170'; x.beginPath(); x.roundRect(box.x, box.y, box.w, box.h, 20); x.fill() }
    fly(x, box, art, n => ({ now, since: big && bursts ? t : -Infinity, bursts: n.burst ? (big ? [t] : [t - loop, t]).map(at => ({ at: at + (n.burst!.delay ?? 0), count: n.burst!.count })) : [] }))
  }
  requestAnimationFrame(go)
}
/** Something like a game behind it. */
function world(c: CanvasRenderingContext2D, v: { w: number; h: number }) { const g = c.createLinearGradient(0, 0, 0, v.h); g.addColorStop(0, '#7f9cbd'); g.addColorStop(0.55, '#a9bccb'); g.addColorStop(0.56, '#6d8a68'); g.addColorStop(1, '#4f6a4f'); c.fillStyle = g; c.fillRect(0, 0, v.w, v.h) }
/** Where an image goes, while it has none. Not part of the design. */
function blank(c: CanvasRenderingContext2D, s: Seen, z: number) {
  const b = s.box; c.save(); if (s.clip) { c.beginPath(); c.rect(s.clip.x, s.clip.y, s.clip.w, s.clip.h); c.clip() } c.transform(s.m.a, s.m.b, s.m.c, s.m.d, s.m.e, s.m.f)
  c.fillStyle = '#ffffff1f'; c.strokeStyle = '#ffffff99'; c.lineWidth = 1 / z; c.setLineDash([4 / z, 4 / z]); c.fillRect(b.x, b.y, b.w, b.h); c.strokeRect(b.x, b.y, b.w, b.h)
  c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x + b.w, b.y + b.h); c.moveTo(b.x + b.w, b.y); c.lineTo(b.x, b.y + b.h); c.globalAlpha = 0.4; c.stroke(); c.restore()
}
const SHEET = 'rbxasset://textures/ui/Input/TouchControlsSheetV2.png', RING = 'rbxasset://textures/ui/SelectionBox@2x.png'
/** Roblox's own art, which only a computer with Studio has. Without it, plain shapes do. */
const art = (v: string) => { const have = images.get(v); if (have) return have; if (!coming.has(v)) coming.set(v, new Promise<void>(ok => { const i = new Image(); i.onload = () => { images.set(v, i); refresh(); ok() }; i.onerror = () => ok(); i.src = imageUrl(v)! })); return null }
const loadArt = () => { art(SHEET); art(RING); return Promise.all([coming.get(SHEET), coming.get(RING)]) }
/** A finger that moves the character, from where it came down to where it is. */
interface Stick { from: P; to: P; big: boolean }
let black: HTMLCanvasElement | null = null
/** The thumbstick and the jump button. After the first touch, Roblox shows the thumbstick only under the finger. */
function controls(c: CanvasRenderingContext2D, v: ReturnType<typeof view>, stick?: Stick | null | false, jump = false) {
  const t = touchControls(v), sheet = art(SHEET), dot = (p: P, d: number, a: number, color: string) => { c.globalAlpha = a; c.fillStyle = color; c.beginPath(); c.arc(p.x, p.y, d / 2, 0, 7); c.fill(); c.globalAlpha = 1 }
  c.save(); c.imageSmoothingQuality = 'high'
  if (sheet) c.drawImage(sheet, jump ? 146 : 1, 146, 144, 144, t.jump.x, t.jump.y, t.jump.w, t.jump.h)
  else { dot({ x: t.jump.x + t.jump.w / 2, y: t.jump.y + t.jump.h / 2 }, t.jump.w, jump ? 0.5 : 0.3, '#fff') }
  if (stick === undefined) {
    if (sheet) {
      if (!black) { black = document.createElement('canvas'); black.width = black.height = 144; const x = black.getContext('2d')!; x.drawImage(sheet, 1, 1, 144, 144, 0, 0, 144, 144); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#000'; x.fillRect(0, 0, 144, 144) }
      c.drawImage(black, t.ring.x, t.ring.y, t.ring.w, t.ring.h); c.drawImage(sheet, 1, 1, 144, 144, t.knob.x, t.knob.y, t.knob.w, t.knob.h)
    } else { const p = { x: t.knob.x + t.knob.w / 2, y: t.knob.y + t.knob.h / 2 }; dot(p, t.ring.w, 0.3, '#000'); dot(p, t.knob.w, 0.6, '#fff') }
  } else if (stick) {
    const dx = stick.to.x - stick.from.x, dy = stick.to.y - stick.from.y; for (const [i, a] of [0.25, 0.4, 0.55, 0.7].entries()) dot({ x: stick.from.x + dx * i / 4, y: stick.from.y + dy * i / 4 }, t.knob.w * (0.3 + i * 0.05), a, '#fff')
    dot(stick.to, t.knob.w, 0.8, '#000')
  }
  c.restore()
}
/** Roblox's ring around what a gamepad has selected, 9-sliced. */
function ring(c: CanvasRenderingContext2D, s: Seen) {
  const b = s.box, i = art(RING), o = 13, x = b.x - o, y = b.y - o, w = b.w + o * 2, h = b.h + o * 2; c.save(); c.transform(s.m.a, s.m.b, s.m.c, s.m.d, s.m.e, s.m.f)
  if (i) { const e = RING_EDGE, W = i.width, H = i.height, k = Math.min(e / 2, w / 2, h / 2), sx = [0, e, W - e, W], sy = [0, e, H - e, H], tx = [x, x + k, x + w - k, x + w], ty = [y, y + k, y + h - k, y + h]; for (let a = 0; a < 3; a++) for (let q = 0; q < 3; q++) if (a !== 1 || q !== 1) c.drawImage(i, sx[a]!, sy[q]!, sx[a + 1]! - sx[a]!, sy[q + 1]! - sy[q]!, tx[a]!, ty[q]!, tx[a + 1]! - tx[a]!, ty[q + 1]! - ty[q]!) }
  else { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.roundRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8, 6); c.stroke() }
  c.restore()
}
const RING_EDGE = 48
/** What the device and Roblox keep for themselves. */
function safe(c: CanvasRenderingContext2D, z: number, { w, h, insets: i }: ReturnType<typeof view>) {
  c.save(); c.fillStyle = '#ff5fa21c'; c.beginPath(); c.rect(0, 0, w, h); c.rect(i.left, i.top, w - i.left - i.right, h - i.top - i.bottom); c.fill('evenodd')
  c.strokeStyle = '#ff5fa2'; c.lineWidth = 1 / z; c.setLineDash([5 / z, 4 / z]); c.strokeRect(i.left, i.top + TOPBAR.height, w - i.left - i.right, h - i.top - i.bottom - TOPBAR.height); c.setLineDash([])
  // Roblox's own buttons, as they are in the running game: its logo, then the menu and the chat.
  c.save(); c.translate(i.left + 16, i.top + 12); c.fillStyle = '#121215eb'
  for (const [x, n] of [[0, 44], [52, 96]] as const) { c.beginPath(); c.roundRect(x, 0, n, 44, 22); c.fill() }
  c.fillStyle = c.strokeStyle = '#f7f7f8'; c.lineWidth = 1.5; c.lineCap = c.lineJoin = 'round'
  c.save(); c.translate(22, 22); c.rotate(Math.PI / 12); c.beginPath(); c.rect(-8.6, -8.6, 17.2, 17.2); c.rect(-2.4, -2.4, 4.8, 4.8); c.fill('evenodd'); c.restore()
  c.beginPath(); for (const [x, y, to] of [[68.25, 16, 87.75], [68.25, 22, 87.75], [68.25, 28, 87.75], [118.25, 19, 125.75], [119.75, 22, 123.5]] as const) { c.moveTo(x, y); c.lineTo(to, y) }
  c.moveTo(112.25, 13.75); for (const [x, y] of [[131.75, 13.75], [131.75, 26.6], [125.8, 27.1], [122, 30.9], [118.2, 27.1], [112.25, 26.6]] as const) c.lineTo(x, y); c.closePath(); c.stroke(); c.restore()
  if (i.left > 20) { c.fillStyle = '#000'; c.beginPath(); c.roundRect(12, h / 2 - 60, 34, 120, 17); c.fill() } else if (i.top > 20) { c.fillStyle = '#000'; c.beginPath(); c.roundRect(w / 2 - 60, 12, 120, 34, 17); c.fill() }
  c.restore()
}
const toStage = (p: P): P => ({ x: camera.x + p.x * camera.z, y: camera.y + p.y * camera.z })
const corners = (a: Area, m: DOMMatrix) => [[a.x, a.y], [a.x + a.w, a.y], [a.x + a.w, a.y + a.h], [a.x, a.y + a.h]].map(([x, y]) => toStage(to(m, { x: x!, y: y! })))
const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] as const
const poly = (ps: P[], cls: string) => `<polygon class="${cls}" points="${ps.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}"/>`

function marks() {
  let s = ''; if (play) { over.innerHTML = ''; return }
  const h = hover && !app.selected.has(hover) ? seen.get(hover) : undefined
  if (h && h.box.node.class !== 'ScreenGui') s += poly(corners(h.box, h.m), 'hover')
  for (const n of chosen()) { const t = seen.get(n.id!); if (t) s += poly(corners(t.box, t.m), 'outline') }
  const one = single(), t = one && isGui(one) ? seen.get(one.id!) : undefined
  if (t && !one!.locked && words.hidden) {
    const sizes = canSize(one!), k = corners(t.box, t.m), mid = (a: P, b: P) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), spots = [k[0]!, mid(k[0]!, k[1]!), k[1]!, mid(k[1]!, k[2]!), k[2]!, mid(k[2]!, k[3]!), k[3]!, mid(k[3]!, k[0]!)]
    const turn = Math.atan2(k[1]!.y - k[0]!.y, k[1]!.x - k[0]!.x), small = Math.min(t.box.w, t.box.h) * camera.z < 28
    if (sizes) spots.forEach((p, i) => { if (small && i % 2) return; s += `<rect class="handle" data-handle="${i}" x="${p.x - 4}" y="${p.y - 4}" width="8" height="8" rx="2" transform="rotate(${turn * 180 / Math.PI} ${p.x} ${p.y})" style="cursor:${['nwse', 'ns', 'nesw', 'ew'][(((i + Math.round(turn / (Math.PI / 4))) % 4) + 4) % 4]}-resize"/>` })
    const top = spots[1]!, knob = { x: top.x + Math.sin(turn) * 22, y: top.y - Math.cos(turn) * 22 }
    s += `<line class="stem" x1="${top.x}" y1="${top.y}" x2="${knob.x}" y2="${knob.y}"/><circle class="knob" data-knob="1" cx="${knob.x}" cy="${knob.y}" r="5"/>`
    const low = Math.max(...k.map(p => p.y)), cx = (Math.min(...k.map(p => p.x)) + Math.max(...k.map(p => p.x))) / 2, tag = `${Math.round(t.box.w)} × ${Math.round(t.box.h)}`
    s += `<rect class="tag" x="${cx - tag.length * 3.4 - 6}" y="${low + 9}" width="${tag.length * 6.8 + 12}" height="18" rx="4"/><text class="size" x="${cx}" y="${low + 22}">${tag}</text>`
    const code = app.selected.size === 1 ? canvasTag([...app.selected][0]!) : null; if (code) { const w = code.length * 6.8 + 32, x = Math.min(...k.map(p => p.x)), y = Math.min(...k.map(p => p.y)) - 24; s += `<rect class="tag code" x="${x}" y="${y}" width="${w}" height="18" rx="4"/><text class="size code" x="${x + w / 2}" y="${y + 13}">[] ${code}</text>` }
  }
  for (const [a, b] of guides) { const p = toStage(a), q = toStage(b); s += `<line class="guide" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>` }
  if (marquee) s += poly(corners(marquee, new DOMMatrix()), 'marquee')
  if (drop) s += poly(corners(drop, dropM), 'drop')
  over.innerHTML = s
}
let dropM = new DOMMatrix()
const canSize = (n: Node) => flowOf(parent(n.id!))?.class !== 'UIGridLayout'

// MARK: changing where things are

const r0 = Math.round, r4 = (v: number) => Math.round(v * 1e4) / 1e4
/** Position or Size, changed by this many pixels, in the unit the person chose. */
function shift(v: UDim2, dx: number, dy: number, a: { w: number; h: number }, pk: number): UDim2 {
  const o = [...v] as UDim2
  if (app.units === 'scale') { if (a.w) o[0] = r4(o[0] + dx / a.w); if (a.h) o[2] = r4(o[2] + dy / a.h) }
  else { if (dx) o[1] = r0(o[1] + dx / pk); if (dy) o[3] = r0(o[3] + dy / pk) }
  return o
}
/** The same place, said wholly in pixels or wholly as a share. */
export function restated(id: string, what: 'Position' | 'Size', how: 'offset' | 'scale'): UDim2 | null {
  place()
  const b = boxOf(id); if (!b) return null
  const v = get<UDim2>(b.node, what), x = v[0] * b.area.w + v[1] * b.pk, y = v[2] * b.area.h + v[3] * b.pk
  return how === 'offset' ? [0, r0(x / b.pk), 0, r0(y / b.pk)] : [b.area.w ? r4(x / b.area.w) : 0, 0, b.area.h ? r4(y / b.area.h) : 0, 0]
}
/** The size or place a layout gives its children, as their own, for when it goes. */
export function kept(n: Node, sizes: boolean, places: boolean): Edit[] {
  place()
  return shown(n).flatMap(c => {
    const b = boxOf(c.id!); if (!b) return []
    const a = get<Vec2>(c, 'AnchorPoint'), props: Record<string, Value> = {}
    if (sizes) props.Size = [0, r0(b.w / b.k), 0, r0(b.h / b.k)]
    if (places) props.Position = [0, r0((b.x - b.area.x + a[0] * b.w) / b.pk), 0, r0((b.y - b.area.y + a[1] * b.h) / b.pk)]
    return [{ op: 'set' as const, id: c.id!, props }]
  })
}
/** Bounds of what is selected in their parent's pixels, for putting a frame around it. */
export function bounds() {
  place()
  const ids = tops(app.selected).filter(id => seen.has(id)), rects = new Map<string, { x: number; y: number; ax: number; ay: number; w: number; h: number }>()
  for (const id of ids) { const b = boxOf(id)!, a = get<Vec2>(b.node, 'AnchorPoint'); rects.set(id, { x: (b.x - b.area.x) / b.pk, y: (b.y - b.area.y) / b.pk, w: b.w / b.pk, h: b.h / b.pk, ax: a[0], ay: a[1] }) }
  const all = [...rects.values()]; if (!all.length) return { box: null, rects }
  const x = Math.min(...all.map(r => r.x)), y = Math.min(...all.map(r => r.y))
  return { rects, box: { x, y, w: Math.max(...all.map(r => r.x + r.w)) - x, h: Math.max(...all.map(r => r.y + r.h)) - y } }
}

/** The nearest line of the parent and the siblings, within a few pixels on the glass. */
function snap(b: Box, others: Area[], dx: number, dy: number, pm: DOMMatrix) {
  const near = 6 / camera.z, lines = (a: Area, k: 'x' | 'y') => { const s = k === 'x' ? a.w : a.h; return [a[k], a[k] + s / 2, a[k] + s] }
  guides = []
  const best = (k: 'x' | 'y', d: number) => {
    let win: { by: number; at: number; o: Area } | null = null
    const mine = lines({ x: b.x + (k === 'x' ? d : 0), y: b.y + (k === 'y' ? d : 0), w: b.w, h: b.h }, k)
    for (const o of others) for (const l of lines(o, k)) for (const m of mine) if (Math.abs(l - m) <= near && (!win || Math.abs(l - m) < Math.abs(win.by) - 1e-6)) win = { by: l - m, at: l, o }
    return win
  }
  const X = best('x', dx), Y = best('y', dy)
  if (X) dx += X.by; if (Y) dy += Y.by
  const now = { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h }
  if (X) guides.push([to(pm, { x: X.at, y: Math.min(now.y, X.o.y) }), to(pm, { x: X.at, y: Math.max(now.y + now.h, X.o.y + X.o.h) })])
  if (Y) guides.push([to(pm, { x: Math.min(now.x, Y.o.x), y: Y.at }), to(pm, { x: Math.max(now.x + now.w, Y.o.x + Y.o.w), y: Y.at })])
  return { dx, dy }
}

const pointer = (e: { clientX: number; clientY: number }): P => { const r = stage.getBoundingClientRect(); return { x: (e.clientX - r.left - camera.x) / camera.z, y: (e.clientY - r.top - camera.y) / camera.z } }
/** Follow the pointer until it is let go. `cancel` runs instead of `end` on Escape or when the browser takes it away. */
function follow(e: PointerEvent, move: (e: PointerEvent, p: P) => void, end: (moved: boolean) => void, cancel: () => void = () => {}) {
  const from = { x: e.clientX, y: e.clientY }; let moved = false, done = false
  const quit = () => { done = true; stage.removeEventListener('pointermove', go); stage.removeEventListener('pointerup', up); stage.removeEventListener('pointercancel', no); removeEventListener('keydown', key, true); guides = []; marquee = null; drop = null }
  const go = (v: PointerEvent) => { if (v.pointerId !== e.pointerId) return; if (!moved && Math.hypot(v.clientX - from.x, v.clientY - from.y) < 4) return; moved = true; move(v, pointer(v)); refresh() }
  const up = (v: PointerEvent) => { if (v.pointerId !== e.pointerId || done) return; quit(); end(moved); refresh() }
  const no = () => { if (done) return; quit(); rewind(); cancel(); refresh() }
  const key = (k: KeyboardEvent) => { if (k.key === 'Escape') { k.stopPropagation(); k.preventDefault(); no() } }
  stage.setPointerCapture(e.pointerId)
  stage.addEventListener('pointermove', go); stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', no); addEventListener('keydown', key, true)
}

function moving(e: PointerEvent, click: () => void) {
  const ids = tops(app.selected).filter(id => seen.has(id) && !node(id)!.locked && isGui(node(id)!)), start = pointer(e)
  if (!ids.length) return follow(e, () => {}, m => { if (!m) click() })
  const at = ids.map(id => ({ id, s: seen.get(id)!, flow: flowOf(parent(id)) })), lead = at[0]!
  let edits: Edit[] = []
  if (lead.flow) {
    // In a layout, dragging changes the order. The slots are where they were when it began.
    const p = parent(lead.id)!, order = shown(p), slots = order.map(c => ({ id: c.id!, b: boxOf(c.id!) })).filter(s => s.b), inv = lead.s.pm.inverse()
    const grid = lead.flow.class === 'UIGridLayout' || get(lead.flow, 'Wraps') === true, across = get(lead.flow, 'FillDirection') === 'Horizontal'
    return follow(e, (_, q) => {
      const m = to(inv, q), dist = (b: Box) => { const x = m.x - b.x - b.w / 2, y = m.y - b.y - b.h / 2; return grid ? Math.hypot(x, y) : Math.abs(across ? x : y) }
      const near = slots.reduce((a, b) => dist(b.b!) < dist(a.b!) ? b : a), mine = slots.findIndex(s => s.id === lead.id), i = slots.indexOf(near)
      const rest = slots.filter(s => !ids.includes(s.id)), same = ids.filter(id => parent(id)?.id === p.id)
      const before = i === mine ? null : rest[Math.min(i, rest.length)]?.id ?? null
      rewind()
      if (i === mine) edits = []; else if (get(lead.flow!, 'SortOrder') === 'Name') { edits = []; toast('This layout goes by name. Set its SortOrder to LayoutOrder to put things in order.') } else edits = reorder(file(), same, parent(lead.id), before)
      if (edits.length) preview(edits)
      place(); const t = seen.get(lead.id); if (t) { drop = t.box; dropM = t.pm }
    }, m => m ? commit(edits) : click())
  }
  const others = [lead.s.box.area, ...(parent(lead.id)?.children ?? []).filter(c => !ids.includes(c.id!)).flatMap(c => boxOf(c.id!) ?? [])]
  follow(e, (v, q) => {
    const inv = lead.s.pm.inverse(), a = to(inv, start), b = to(inv, q)
    let dx = b.x - a.x, dy = b.y - a.y
    if (v.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0 }
    if (!v.metaKey && !v.ctrlKey) ({ dx, dy } = snap(lead.s.box, others, dx, dy, lead.s.pm)); else guides = []
    const g = to(lead.s.pm, { x: dx, y: dy }), o = to(lead.s.pm, { x: 0, y: 0 })
    edits = at.filter(t => !t.flow).map(t => { const i = t.s.pm.inverse(), p0 = to(i, { x: 0, y: 0 }), p1 = to(i, { x: g.x - o.x, y: g.y - o.y }), b = t.s.box; return { op: 'set', id: t.id, props: { Position: shift(get<UDim2>(b.node, 'Position'), p1.x - p0.x, p1.y - p0.y, b.area, b.pk) } } })
    preview(edits)
  }, m => m ? commit(edits) : click())
}

function sizing(e: PointerEvent, i: number) {
  const n = single()!, s = seen.get(n.id!)!, b = s.box, [hx, hy] = HANDLES[i]!, inv = s.m.inverse(), start = to(inv, pointer(e)), own = b.k / b.pk, placed = !flowOf(parent(n.id!))
  const a = get<Vec2>(n, 'AnchorPoint'), rad = (get<number>(n, 'Rotation')) * Math.PI / 180, others = [b.area, ...(parent(n.id!)?.children ?? []).filter(c => c !== n).flatMap(c => boxOf(c.id!) ?? [])]
  let edits: Edit[] = []
  follow(e, (v, q) => {
    const p = to(inv, q); let dx = p.x - start.x, dy = p.y - start.y
    if (!rad && !v.metaKey && !v.ctrlKey && placed) {
      // Only the side that is held can snap.
      const near = 6 / camera.z; guides = []
      const side = (k: 'x' | 'y', h: number, d: number) => { if (!h) return d; const dim = k === 'x' ? 'w' : 'h', edge = b[k] + (h > 0 ? b[dim] : 0) + d; let best: number | null = null; for (const o of others) for (const l of [o[k], o[k] + o[dim] / 2, o[k] + o[dim]]) if (Math.abs(l - edge) <= near && (best === null || Math.abs(l - edge) < Math.abs(best - edge))) best = l; if (best === null) return d; guides.push(k === 'x' ? [to(s.pm, { x: best, y: b.area.y }), to(s.pm, { x: best, y: b.area.y + b.area.h })] : [to(s.pm, { x: b.area.x, y: best }), to(s.pm, { x: b.area.x + b.area.w, y: best })]); return d + best - edge }
      dx = side('x', hx, dx); dy = side('y', hy, dy)
    } else guides = []
    let w = Math.max(1, b.w + hx * dx), h = Math.max(1, b.h + hy * dy)
    if (v.shiftKey && b.w && b.h) { const k = hx && hy ? Math.max(w / b.w, h / b.h) : hx ? w / b.w : h / b.h; w = b.w * k; h = b.h * k }
    const both = v.altKey ? 2 : 1; w = Math.max(1, b.w + (w - b.w) * both); h = Math.max(1, b.h + (h - b.h) * both)
    const dw = w - b.w, dh = h - b.h, size = shift(get<UDim2>(n, 'Size'), dw / own, dh / own, b.area, b.pk)
    const props: Record<string, Value> = { Size: size }
    if (placed) {
      // The other side stays where it is: the middle moves by half, along the element's own directions.
      const mx = v.altKey ? 0 : hx * dw / 2, my = v.altKey ? 0 : hy * dh / 2, cx = b.x + b.w / 2 + mx * Math.cos(rad) - my * Math.sin(rad), cy = b.y + b.h / 2 + mx * Math.sin(rad) + my * Math.cos(rad)
      props.Position = shift(get<UDim2>(n, 'Position'), cx - w / 2 + a[0] * w - (b.x + a[0] * b.w), cy - h / 2 + a[1] * h - (b.y + a[1] * b.h), b.area, b.pk)
    }
    edits = [{ op: 'set', id: n.id!, props }]; preview(edits)
  }, m => { if (m) commit(edits) })
}

function turning(e: PointerEvent) {
  const n = single()!, s = seen.get(n.id!)!, b = s.box, c = to(s.pm, { x: b.x + b.w / 2, y: b.y + b.h / 2 }), was = get<number>(n, 'Rotation'), ang = (p: P) => Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI, from = ang(pointer(e))
  let edits: Edit[] = []
  follow(e, (v, p) => { let r = was + ang(p) - from; r = ((r + 180) % 360 + 360) % 360 - 180; r = v.shiftKey ? Math.round(r / 15) * 15 : Math.abs(r - Math.round(r / 90) * 90) < 3 ? Math.round(r / 90) * 90 : Math.round(r); edits = [{ op: 'set', id: n.id!, props: { Rotation: r === -180 ? 180 : r + 0 } }]; preview(edits) }, m => { if (m) commit(edits) })
}

// MARK: playing it

interface Play { player: Player; /** The size and input it was last drawn for. */ on?: string; trees: Node[]; file: string; hover: string | null; press: string | null; pad: Selection; /** What a shortcut holds down. */ keyed?: string | null; /** Undefined until a finger has moved the character; null when none does. */ stick?: Stick | null; jump: boolean }
let play: Play | null = null, due = false
export const playing = () => !!play
const again = () => { if (due) return; due = true; requestAnimationFrame(() => { due = false; if (play || flying) paint() }) }
/** On these there is no pointer, so nothing hovers, and a drag scrolls. */
const touch = () => view().input === 'Touch', gamepad = () => view().input === 'Gamepad'
export function start() {
  const p: Play = { player: new Player(live => resolve(app.component ? staged(app.doc, app.component) : app.doc, view(), p.press ? { state: 'Press', on: new Set([p.press]) } : { state: 'Hover', on: new Set(gamepad() ? p.pad.at ? [p.pad.at] : [] : p.hover ? [p.hover] : []) }, live)), trees: [], file: app.name, hover: null, press: null, pad: new Selection(), jump: false }
  if (!words.hidden) words.blur()
  begun.clear(); useTool(null); play = p; hover = null; document.body.classList.add('playing'); refresh(); poll()
}
export function stop() { if (!play) return; play = null; stage.style.cursor = ''; document.body.classList.remove('playing'); refresh() }
/** What takes a press here, with what it is in: a button, or anything else that is Active. With `lists` also a ScrollingFrame, which scrolls without being Active. */
function under(p: P, lists = false): Box[] | null {
  const own = new Set<string>(); for (const { box: { node: n } } of seen.values()) if (n.interaction?.does === 'Slider') { own.add(n.id!); if (n.interaction.handle) own.add(n.interaction.handle) }
  const go = (b: Box): Box[] | null => {
    const top = b.node.class === 'ScreenGui', inside = holds(b, to(seen.get(b.node.id!)!.m.inverse(), p))
    if (!top && !inside && get(b.node, 'ClipsDescendants') && !get(b.node, 'Rotation')) return null
    for (const c of painted(b).reverse()) { const r = go(c); if (r) return [b, ...r] }
    return !top && inside && (get(b.node, 'Active') === true || isButton(b.node) || own.has(b.node.id!) || lists && b.node.class === 'ScrollingFrame') ? [b] : null
  }
  for (const r of [...roots].reverse()) { const h = go(r); if (h) return h } return null
}
const button = (p: P) => { const n = under(p)?.at(-1)?.node; return n && isButton(n) && get(n, 'Interactable') !== false ? n.id! : null }
const slider = (p: P) => { const n = under(p)?.at(-1)?.node; if (!n) return null; for (const { box: b } of seen.values()) if (b.node.interaction?.does === 'Slider' && (b.node === n || b.node.interaction.handle === n.id)) return b.node.id!; return null }
const scroller = (p: P) => under(p, true)?.findLast(b => b.node.class === 'ScrollingFrame' && get(b.node, 'ScrollingEnabled') && b.canvas && (b.canvas.h > b.h + 0.5 || b.canvas.w > b.w + 0.5))
function roll(b: Box, dx: number, dy: number) { const now = seen.get(b.node.id!)?.box, c = now?.canvas; if (!play || !now || !c) return; play.player.live.scroll.set(b.node.id!, [Math.max(0, Math.min(c.w - now.w, c.x + dx)) / now.k, Math.max(0, Math.min(c.h - now.h, c.y + dy)) / now.k]); again() }
function over_(id: string | null) { if (!play || play.hover === id) return; play.hover = id; stage.style.cursor = id ? 'pointer' : ''; again() }
/** A button is used, and the selection goes where the script would put it. */
function use(id: string) { play!.player.press(id, performance.now() / 1000); again() }
/** Whether this finger is on the jump button or the thumbstick, and not on something of ours over them. */
function controlled(e: PointerEvent, s: Play, p: P): boolean {
  const t = touchControls(view()), h = under(p), mine = !!h && overControls(h[0]!.node), jump = !mine && holds(t.jump, p); if (!jump && (h || !holds(t.area, p) || s.stick)) return false
  if (jump) s.jump = true; else s.stick = { from: p, to: p, big: t.big }
  again(); stage.setPointerCapture(e.pointerId)
  const move = (v: PointerEvent) => { if (v.pointerId === e.pointerId && !jump && s.stick) { s.stick = { ...s.stick, to: pointer(v) }; again() } }
  const end = (v: PointerEvent) => { if (v.pointerId !== e.pointerId) return; for (const [k, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]] as const) stage.removeEventListener(k, f); if (jump) s.jump = false; else s.stick = null; again() }
  for (const [k, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]] as const) stage.addEventListener(k, f)
  return true
}
/** The selection follows windows that open and close, and what is not there any more is not selected. */
function follows(s: Play) {
  const from = stops(roots), at = new Map(s.trees.map(t => [t.id!, t])), walk = (n: Node) => { at.set(n.id!, n); n.children?.forEach(walk) }; s.trees.forEach(walk)
  const was = s.pad.at; s.pad.settle(from, id => s.player.live.open.get(id) ?? (at.has(id) && shows(at.get(id)!)), modals(s.trees), s.trees); if (s.pad.at && !seen.has(s.pad.at)) s.pad.at = null
  if (s.pad.at !== was) again()
}
/** A key of the gamepad, or the key of the keyboard that stands for it. False if it means nothing now. */
export function padKey(k: Way | 'A' | 'B' | 'View' | (typeof SHORTCUTS)[number], down = true): boolean {
  const s = play; if (!s || !gamepad()) return false
  if (k === 'A') { const id = s.pad.at, n = id && seen.get(id)?.box.node; if (!id || !n || !isButton(n)) return true; if (down) s.press = id; else if (s.press === id) { s.press = null; use(id) } again(); return true }
  if (!down) { if (s.keyed) { s.keyed = null; s.press = null; again() } return true }
  const mine = k.startsWith('Button') || k === 'B' ? s.player.shortcut(k === 'B' ? 'ButtonB' : k) : null; if (mine) { s.press = s.keyed = mine; use(mine); return true }
  if (k.startsWith('Button')) return true
  if (k === 'View') s.pad.at = s.pad.at ? null : (s.pad.go(stops(roots), 'Down'), s.pad.at)
  else if (k === 'B') {
    const w = s.player.top() ?? (s.pad.at && stops(roots).find(x => x.id === s.pad.at)?.window); if (!w) return false
    const closes = [...seen.values()].some(({ box: { node: n } }) => n.interaction?.target === w && ['Close', 'OpenClose'].includes(n.interaction.does)); if (!closes) return true
    s.player.open(w, false, performance.now() / 1000)
  } else {
    s.pad.go(stops(roots), k as Way); const to = stops(roots).find(x => x.id === s.pad.at), list = to?.list ? seen.get(to.list)?.box : undefined; if (to && list?.canvas) { const [x, y] = reveal(list, to); if (x || y) roll(list, x, y) }
  }
  again(); return true
}
/** A real gamepad, while it plays. */
function poll() {
  const had = new Set<string>(), keys: [string, (g: Gamepad) => boolean | undefined][] = [['Up', g => g.buttons[12]?.pressed || g.axes[1]! < -0.6], ['Down', g => g.buttons[13]?.pressed || g.axes[1]! > 0.6], ['Left', g => g.buttons[14]?.pressed || g.axes[0]! < -0.6], ['Right', g => g.buttons[15]?.pressed || g.axes[0]! > 0.6], ['A', g => g.buttons[0]?.pressed], ['B', g => g.buttons[1]?.pressed], ['View', g => g.buttons[8]?.pressed], ...([['ButtonX', 2], ['ButtonY', 3], ['ButtonL1', 4], ['ButtonR1', 5], ['ButtonL2', 6], ['ButtonR2', 7], ['ButtonL3', 10], ['ButtonR3', 11]] as const).map(([k, i]): [string, (g: Gamepad) => boolean | undefined] => [k, g => g.buttons[i]?.pressed])], mine = play
  let armed = false
  const look = () => {
    if (!play || play !== mine) return
    const pads = navigator.getGamepads().filter(g => g !== null)
    for (const [k, f] of keys) { const on = pads.some(g => f(g)); if (on === had.has(k)) continue; if (on) had.add(k); else had.delete(k); if (armed) { if (on && !gamepad()) { app.input = 'Gamepad'; refresh() } padKey(k as Way, on) } }
    armed = true; requestAnimationFrame(look)
  }; look()
}
function played(e: PointerEvent) {
  const s = play!, p = pointer(e); if (gamepad()) { const id = button(p); if (id) { s.pad.at = id; again() } return }
  // A tap outside a menu that closes by itself.
  const on = (id: string) => { const t = seen.get(id); return !!t && holds(t.box, to(t.m.inverse(), p)) }; for (const m of s.player.menus()) if (!on(m.target) && !on(m.button)) { s.player.open(m.target, false, performance.now() / 1000); again() }
  if (touch() && !app.component && controlled(e, s, p)) return
  const slide = slider(p), press = slide ? null : button(p), list = touch() || e.pointerType === 'touch' ? scroller(p) : undefined; let last = p, rolled = false
  const at = (q: P) => { const t = seen.get(slide!); if (t) { s.player.slide(slide!, (to(t.m.inverse(), q).x - t.box.x) / Math.max(1, t.box.w)); again() } }
  if (slide) at(p); s.press = press; s.hover = null; again(); stage.setPointerCapture(e.pointerId)
  const move = (v: PointerEvent) => { if (v.pointerId !== e.pointerId || play !== s) return; const q = pointer(v)
    if (slide) at(q); else if (list && (rolled || Math.hypot(q.x - p.x, q.y - p.y) > 8)) { rolled = true; s.press = null; roll(list, last.x - q.x, last.y - q.y); last = q } else { const on = press && button(q) === press ? press : null; if (on !== s.press) { s.press = on; again() } } }
  const end = (v: PointerEvent) => { if (v.pointerId !== e.pointerId) return; for (const [k, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]] as const) stage.removeEventListener(k, f); if (play !== s) return
    const q = pointer(v); if (v.type === 'pointerup' && press && !rolled && button(q) === press) use(press); s.press = null; again(); requestAnimationFrame(() => over_(touch() || v.pointerType !== 'mouse' ? null : button(q))) }
  for (const [k, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]] as const) stage.addEventListener(k, f)
}

// MARK: tools

let tool: string | null = null
export function useTool(cls: string | null) { tool = cls; stage.classList.toggle('drawing', !!cls); for (const b of document.querySelectorAll<HTMLElement>('#tools [data-tool]')) b.ariaPressed = String((b.dataset.tool || null) === cls) }
export const toolNow = () => tool

function drawing(e: PointerEvent, cls: string) {
  const start = pointer(e), deep = path(start, true)?.filter(opens).at(-1), v = view()
  const into = deep ?? ground(); useTool(null)
  if (!into) return app.component ? undefined : toast('Add a screen, or show one, first')
  const s = seen.get(into.id!)!, b = s.box, inv = s.m.inverse(), i = area(into), a = to(inv, start)
  let r: Area | null = null
  dropM = s.m
  follow(e, (_, q) => { const p = to(inv, { x: Math.max(0, Math.min(v.w, q.x)), y: Math.max(0, Math.min(v.h, q.y)) }); r = { x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) }; drop = r }, () => {
    if (r && r.w * camera.z > 6 && r.h * camera.z > 6) make(cls, into, { x: (r.x - i.x) / b.k, y: (r.y - i.y) / b.k, w: r.w / b.k, h: r.h / b.k })
    else make(cls, into, { x: (a.x - i.x) / b.k, y: (a.y - i.y) / b.k })
  })
}
/** Where a container's children count from: inside its padding, moved by its scrolling. */
function area(n: Node): P {
  const b = boxOf(n.id!)!; if (b.children[0]) return b.children[0].area
  const p = n.children?.find(c => c.class === 'UIPadding'), l = (p?.props?.PaddingLeft ?? [0, 0]) as Vec2, t = (p?.props?.PaddingTop ?? [0, 0]) as Vec2
  return { x: b.x + l[0] * b.w + l[1] * b.k - (b.canvas?.x ?? 0), y: b.y + t[0] * b.h + t[1] * b.k - (b.canvas?.y ?? 0) }
}

/** A text's own box, less its padding. */
function inner(b: Box): Area { const p = b.node.children?.find(c => c.class === 'UIPadding'), u = (k: string, of: number) => { const v = (p?.props?.[k] ?? [0, 0]) as Vec2; return v[0] * of + v[1] * b.k }, l = u('PaddingLeft', b.w), t = u('PaddingTop', b.h); return { x: b.x + l, y: b.y + t, w: b.w - l - u('PaddingRight', b.w), h: b.h - t - u('PaddingBottom', b.h) } }
/** The canvas draws the text as it is typed, so the box over it only has the caret and the selection. RichText is typed with its tags, so there the box shows. */
export function editText(n: Node) {
  const id = n.id!; if (!seen.has(id) || !isText(n)) return
  const box = n.class === 'TextBox' && !get(n, 'Text'), key = box ? 'PlaceholderText' : 'Text', was = get<string>(n, key), tags = get<boolean>(n, 'RichText'), edits = (v: string) => [{ op: 'set' as const, id, props: { [key]: v } }]
  const put = () => {
    const s = seen.get(id); if (!s || words.hidden) return
    const b = s.box, m = s.m, z = camera.z, own = inner(b), size = b.text?.size ?? 16, line = size * z * get<number>(n, 'LineHeight'), c = toStage(to(m, { x: own.x + own.w / 2, y: own.y + own.h / 2 })), w = Math.max(own.w * z, 4), h = Math.max(own.h * z, line)
    const tall = Math.max(1, b.text?.lines.length ?? 1) * line, at = get<string>(n, 'TextYAlignment'), pad = tags ? 0 : Math.max(0, at === 'Top' ? 0 : at === 'Bottom' ? h - tall : (h - tall) / 2)
    Object.assign(words.style, { left: `${c.x - w / 2}px`, top: `${c.y - h / 2}px`, width: `${w}px`, height: `${h}px`, paddingTop: `${pad}px`, rotate: `${Math.atan2(m.b, m.a)}rad`, font: hasFont(get<any>(n, 'FontFace')) ? cssFont(get<any>(n, 'FontFace'), size * z) : `${size * z}px sans-serif`, lineHeight: `${line}px`, textAlign: get<string>(n, 'TextXAlignment').toLowerCase(), whiteSpace: get(n, 'TextWrapped') ? 'pre-wrap' : 'pre' })
  }
  words.value = was; words.hidden = false; words.classList.toggle('tags', tags); put(); words.focus(); words.select(); marks()
  words.oninput = () => { if (!tags) { preview(edits(words.value)); requestAnimationFrame(() => requestAnimationFrame(put)) } }
  const done = (save: boolean) => { if (words.hidden) return; words.onblur = words.oninput = null; const v = words.value; words.hidden = true; if (save && v !== was) commit(edits(v)); else { rewind(); refresh() } }
  words.onblur = () => done(true)
  words.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); done(false) } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || !e.shiftKey)) { e.preventDefault(); done(true) } }
}

// MARK: the pointer

let space = false
addEventListener('keydown', e => { if (e.code === 'Space' && !(e.target as Element).closest?.('input, textarea, select, button, dialog')) { space = true; document.body.classList.add('hand'); e.preventDefault() } })
addEventListener('keyup', e => { if (e.code === 'Space') { space = false; document.body.classList.remove('hand') } })
addEventListener('blur', () => { space = false; document.body.classList.remove('hand') })

const touches = new Map<number, PointerEvent>()
stage.addEventListener('pointerdown', e => {
  if ((e.target as Element).closest('#tools, #variant, #playbar, #words, #toast')) return
  if (e.pointerType === 'touch') { touches.set(e.pointerId, e); if (touches.size === 2 && !play) return pinch() }
  ;(document.activeElement as HTMLElement | null)?.blur()
  if (e.button === 1 || space) { e.preventDefault(); const x = camera.x - e.clientX, y = camera.y - e.clientY; document.body.classList.add('panning'); const off = () => document.body.classList.remove('panning'); return follow(e, v => { camera.x = x + v.clientX; camera.y = y + v.clientY; camera.fitted = false }, off, off) }
  if (e.button !== 0 || !app.name) return
  if (play) return played(e)
  place() // The last change may not have been painted yet.
  if (tool) return drawing(e, tool)
  const t = e.target as SVGElement
  if (t.dataset.handle) return sizing(e, Number(t.dataset.handle))
  if (t.dataset.knob) return turning(e)
  const p = pointer(e), n = pick(p, e.metaKey || e.ctrlKey)
  if (n && e.shiftKey) { const s = new Set(app.selected); if (s.has(n.id!)) s.delete(n.id!); else s.add(n.id!); return select(s) }
  // What is selected can be dragged from anywhere on it, even where something else is on top.
  const held = [...app.selected].some(id => { const s = seen.get(id); return s && s.box.node.class !== 'ScreenGui' && holds(s.box, to(s.m.inverse(), p)) })
  if (n && !held) { select([n.id!]); return moving(e, () => {}) }
  if (held) return moving(e, () => { select(n ? [n.id!] : []) })
  const had = e.shiftKey ? [...app.selected] : []; select(had)
  follow(e, (_, q) => {
    marquee = { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(p.x - q.x), h: Math.abs(p.y - q.y) }; const m = marquee
    const touched = roots.flatMap(r => r.children).filter(b => { if (b.node.locked) return false; const k = corners(b, seen.get(b.node.id!)!.m).map(c => ({ x: (c.x - camera.x) / camera.z, y: (c.y - camera.y) / camera.z })), x = k.map(c => c.x), y = k.map(c => c.y); return Math.min(...x) >= m.x && Math.min(...y) >= m.y && Math.max(...x) <= m.x + m.w && Math.max(...y) <= m.y + m.h })
    select([...had, ...touched.map(b => b.node.id!)])
  }, () => {})
})
for (const k of ['pointerup', 'pointercancel'] as const) addEventListener(k, e => { touches.delete(e.pointerId) }, true)
function pinch() {
  const [a, b] = [...touches.values()] as [PointerEvent, PointerEvent]; dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  let at = new Map([[a.pointerId, { x: a.clientX, y: a.clientY }], [b.pointerId, { x: b.clientX, y: b.clientY }]])
  const look = () => { const [p, q] = [...at.values()] as [P, P], r = stage.getBoundingClientRect(); return { d: Math.hypot(p.x - q.x, p.y - q.y), x: (p.x + q.x) / 2 - r.left, y: (p.y + q.y) / 2 - r.top } }
  const move = (e: PointerEvent) => { if (!at.has(e.pointerId)) return; const was = look(); at = new Map(at).set(e.pointerId, { x: e.clientX, y: e.clientY }); const now = look(); camera.x += now.x - was.x; camera.y += now.y - was.y; zoomTo(camera.z * now.d / Math.max(1, was.d), now) }
  const end = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end) }
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end)
}
stage.addEventListener('pointermove', e => { if (play) { if (!e.buttons && e.pointerType === 'mouse') over_(touch() || gamepad() ? null : button(pointer(e))); return } if (e.buttons || e.pointerType !== 'mouse' || tool) return; const id = (e.target as Element).closest('#tools, #variant') ? null : pick(pointer(e), e.metaKey || e.ctrlKey)?.id ?? null; if (id !== hover) { hover = id; marks() } })
stage.addEventListener('pointerleave', () => { over_(null); if (hover) { hover = null; marks() } })
stage.addEventListener('dblclick', e => {
  if ((e.target as Element).closest('#tools, #variant, #playbar, #words') || play) return
  place(); const s = single(), n = pick(pointer(e), false, true); if (!n) return
  if (n === s) { if (isText(n)) editText(n) } else { select([n.id!]) }
})
stage.addEventListener('wheel', e => {
  if ((e.target as Element).closest('#tools, #variant, #playbar')) return
  e.preventDefault(); const r = stage.getBoundingClientRect(), at = { x: e.clientX - r.left, y: e.clientY - r.top }
  if (e.ctrlKey || e.metaKey) return zoomTo(camera.z * Math.exp(-(e.ctrlKey ? Math.max(-25, Math.min(25, e.deltaY)) * 0.01 : e.deltaY * 0.003)), at) // a pinch comes in small steps, a mouse wheel with Ctrl in steps of 100
  if (play) { const s = scroller(pointer(e)); if (s) return roll(s, e.deltaX / camera.z, e.deltaY / camera.z) }
  // Over a selected scrolling frame, the wheel scrolls that.
  const n = single(), s = n?.class === 'ScrollingFrame' ? seen.get(n.id!) : undefined
  if (s?.box.canvas && holds(s.box, to(s.m.inverse(), pointer(e)))) { const c = s.box.canvas; scrolled(n!, [Math.max(0, Math.min(c.w - s.box.w, c.x + e.deltaX / camera.z)) / s.box.k, Math.max(0, Math.min(c.h - s.box.h, c.y + e.deltaY / camera.z)) / s.box.k]); return }
  camera.x -= e.deltaX; camera.y -= e.deltaY; camera.fitted = false; refresh()
}, { passive: false })
/** Many small turns of the wheel are one change. */
let scrollEnd = 0
function scrolled(n: Node, to: Vec2) { const e = setAll({ CanvasPosition: to.map(r0) }, [n]); preview(e); clearTimeout(scrollEnd); scrollEnd = window.setTimeout(() => commit(e), 300) }

export function nudge(dx: number, dy: number) {
  place()
  commit(tops(app.selected).flatMap(id => { const s = seen.get(id); return s && isGui(s.box.node) && !s.box.node.locked && !flowOf(parent(id)) ? [{ op: 'set' as const, id, props: { Position: shift(get<UDim2>(s.box.node, 'Position'), dx * s.box.pk, dy * s.box.pk, s.box.area, s.box.pk) } }] : [] }))
}
/** Line up with the parent, or with each other when several are selected. */
export function align(k: 'x' | 'y', f: 0 | 0.5 | 1) {
  place()
  const ids = tops(app.selected).filter(id => seen.has(id) && isGui(node(id)!) && !flowOf(parent(id))); if (!ids.length) return
  const bs = ids.map(id => boxOf(id)!), dim = k === 'x' ? 'w' : 'h', together = ids.length > 1 && ids.every(id => parent(id) === parent(ids[0]!))
  const lo = Math.min(...bs.map(b => b[k])), hi = Math.max(...bs.map(b => b[k] + b[dim]))
  commit(bs.map(b => { const from = together ? lo : b.area[k], size = together ? hi - lo : b.area[dim], d = from + (size - b[dim]) * f - b[k], v = [...get<UDim2>(b.node, 'Position')] as UDim2, i = k === 'x' ? 0 : 2
    // Against the parent it is said as a share, so it holds on every screen.
    if (!together) { const an = get<Vec2>(b.node, 'AnchorPoint')[k === 'x' ? 0 : 1]; v[i] = f; v[i + 1] = r0((an - f) * b[dim] / b.pk) } else v[i + 1] = r0(v[i + 1]! + d / b.pk)
    return { op: 'set', id: b.node.id!, props: { Position: v } } }))
}

/** What something goes on when there is nothing under it: the front screen, or the component. */
const ground = () => app.component ? home() : roots.at(-1)?.node
/** Where a drop goes: into an element, at a place in its pixels. `on` is an image that one dropped on it takes the place of. */
export interface Aim { into: string; at: P; /** What a picture has to fit in, unless it goes on a whole screen. */ room?: { w: number; h: number }; on?: string }
export function aim(e: { clientX: number; clientY: number }, picture = false): Aim | null {
  place(); const p = pointer(e), way = path(p, true), into = way?.filter(opens).at(-1) ?? ground(), s = into && seen.get(into.id!); if (!s || into.id === STAGE) return null
  const i = area(into), a = to(s.m.inverse(), p), at = { x: (a.x - i.x) / s.box.k, y: (a.y - i.y) / s.box.k }, top = way?.at(-1), b = top && seen.get(top.id!)?.box, v = view()
  // Not a frame, a pattern or a background: what is dropped on those goes on top.
  const swaps = picture && b && (top.class === 'ImageLabel' || top.class === 'ImageButton') && !['Slice', 'Tile'].includes(get<string>(top, 'ScaleType')) && b.w * b.h < v.w * v.h / 4
  const room = isGui(into) && !into.children?.some(c => c.class === 'UIGridLayout') ? { room: { w: s.box.w / s.box.k, h: s.box.h / s.box.k } } : {}
  return { into: into.id!, at, ...room, ...(swaps ? { on: top.id! } : {}) }
}
/** Outline where it would go. */
export function showAim(a: Aim | null) { const s = a && seen.get(a.on ?? a.into); drop = s ? s.box : null; if (s) dropM = s.m; marks() }
/** Put an instance where it was dropped. */
export function dropComponent(id: string, e: { clientX: number; clientY: number }) { const a = aim(e); if (a) insert(id, a.at, node(a.into)) }
/** A component as it looks, small. */
export function thumb(doc: Doc, id: string, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), d = devicePixelRatio; c.width = w * d; c.height = h * d
  const list = resolve(staged(doc, id), { w: 1000, h: 700, insets: { left: 0, right: 0, top: 0, bottom: 0 } }); list.forEach(needed)
  const { roots, seen } = laid(list, { w: 1000, h: 700, insets: { left: 0, right: 0, top: 0, bottom: 0 } }), b = seen.get(id)?.box, x = c.getContext('2d')!; if (!b) return c
  const z = Math.min((w - 16) / b.w, (h - 16) / b.h, 1); x.setTransform(d * z, 0, 0, d * z, d * (w - b.w * z) / 2 - d * z * b.x, d * (h - b.h * z) / 2 - d * z * b.y); draw(x, roots, images); return c
}

/** One screen as it would be in a game, as an image. */
export async function snapshot(scale = 2): Promise<Blob> {
  const v = view(), c = document.createElement('canvas'); c.width = v.w * scale; c.height = v.h * scale; const x = c.getContext('2d')!; x.scale(scale, scale); draw(x, roots, images)
  return new Promise(ok => c.toBlob(b => ok(b!), 'image/png'))
}

/** A file as a small picture. If hardly anything shows, a screen that starts closed is what it is about. */
export async function cover(doc: Doc): Promise<string> {
  const d = DEVICE.iphone_16_pro!, v = { w: d.w, h: d.h, insets: d.land, input: inputOf(d.kind) }, count = (n: Node): number => 1 + (n.children ?? []).reduce((a, c) => a + (isGui(c) ? count(c) : 0), 0)
  const on = doc.screens.filter(s => s.props?.Enabled !== false).reduce((a, s) => a + count(s), 0), off = doc.screens.filter(s => s.props?.Enabled === false).sort((a, b) => count(b) - count(a))[0], open = off && count(off) > on ? off.id : null
  const list = resolve(open ? { ...doc, screens: doc.screens.map(s => s.id === open ? { ...s, props: { ...s.props, Enabled: true }, children: s.children?.map(c => c.motion && c.props?.Visible === false ? { ...c, props: { ...c.props, Visible: true } } : c) } : s) } : doc, v)
  await Promise.race([Promise.all([loadArt(), loadFont(FONT), ...list.flatMap(needed)]), new Promise(ok => setTimeout(ok, 8000))])
  const z = 480 / v.w, c = document.createElement('canvas'); c.width = 480; c.height = Math.round(v.h * z); const x = c.getContext('2d')!; x.scale(z, z); world(x, v); draw(x, laid(list, v).roots, images); return c.toDataURL('image/jpeg', 0.82).split(',')[1]!
}

/** For an agent: a file on a device, or one element close up, and what is wrong there. */
export async function shoot(doc: Doc, d: Device, upright: boolean, element: string | null, guides: boolean, component: string | null = null, look?: Look, presses: string[] = [], input: Input | null = null) {
  const held = input ?? inputOf(d.kind), v = upright && d.port ? { w: d.h, h: d.w, insets: d.port, input: held } : { w: d.w, h: d.h, insets: d.land, input: held }, file = component ? staged(doc, component) : doc, pad = new Selection(), player = new Player(live => resolve(file, v, look ?? (held === 'Gamepad' && pad.at ? { state: 'Hover', on: new Set([pad.at]) } : undefined), live)); let t = 0, last = 0
  const sees = () => { if (held !== 'Gamepad' || component) return; const now = player.frame(t += 100).trees, at = new Map<string, Node>(), walk = (n: Node) => { at.set(n.id!, n); n.children?.forEach(walk) }; now.forEach(walk); pad.settle(stops(laid(now, v).roots), id => !!at.get(id) && shows(at.get(id)!), modals(now), now) }; sees()
  for (const said of presses) {
    const key = (SHORTCUTS as readonly string[]).includes(said), id = key ? player.shortcut(said) ?? '' : said
    if (key && !id) { const w = player.top(); if (said === 'ButtonB' && w) { player.open(w, false, t += 100); sees(); continue } throw new Error(`${said} does nothing then on ${d.name}: no button that shows has it as its shortcut`) }
    const tree = resolve(file, v, look, player.live), way = (l: Node[]): Node[] | null => { for (const n of l) { if (n.id === id) return [n]; const r = way(n.children ?? []); if (r) return [n, ...r] } return null }, at = way(tree), n = at?.at(-1), name = n?.name ?? n?.class ?? id, off = at?.find(x => x.props?.[x.class === 'ScreenGui' ? 'Enabled' : 'Visible'] === false)
    if (!n || off) throw new Error(`${name} cannot be pressed on ${d.name}: ${off ? `${off === n ? 'it' : off.name ?? off.class} is not showing then` : 'it is not there'}`)
    if (!n.interaction && !waits(tree, new Set()).some(w => w.button === id) || !isButton(n)) throw new Error(`${name} does nothing when it is pressed: ${isButton(n) ? 'it has no interaction' : `it is a ${n.class}`}`)
    if (get(n, 'Interactable') === false) throw new Error(`${name} cannot be pressed: its Interactable is false`)
    pad.at = id; player.press(id, last = t += 100); sees()
  }
  const screens = player.frame(t + 100).trees
  await Promise.race([Promise.all([loadArt(), loadFont(FONT), ...screens.flatMap(needed)]), new Promise(ok => setTimeout(ok, 15_000))])
  const { roots, seen } = laid(screens, v)
  let a: Area = { x: 0, y: 0, w: v.w, h: v.h }
  if (element) {
    const s = seen.get(element); if (!s) throw new Error('That element does not show: it, or something it is in, has Visible or Enabled off')
    const k = [[s.box.x, s.box.y], [s.box.x + s.box.w, s.box.y], [s.box.x + s.box.w, s.box.y + s.box.h], [s.box.x, s.box.y + s.box.h]].map(([x, y]) => to(s.m, { x: x!, y: y! })), x = k.map(p => p.x), y = k.map(p => p.y), x0 = Math.min(...x) - 12, y0 = Math.min(...y) - 12
    a = { x: x0, y: y0, w: Math.max(...x) + 12 - x0, h: Math.max(...y) + 12 - y0 }
  }
  const z = Math.min(1400 / Math.max(a.w, a.h), element ? 4 : 2), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(a.w * z)); c.height = Math.max(1, Math.round(a.h * z))
  const x = c.getContext('2d')!; x.scale(z, z); x.translate(-a.x, -a.y); world(x, v)
  // What the last press set off, as it is a moment later.
  const then = last ? player.height(last) : null, at = (n: Node): Emitting => ({ ...STILL(), now: then ?? 1000, bursts: player.bursts(n.id!).filter(b => then !== null && b.at >= last) })
  const touched = guides && !component && held === 'Touch'; draw(x, touched ? roots.filter(r => !overControls(r.node)) : roots, images, at); if (touched) { controls(x, v); draw(x, roots.filter(r => overControls(r.node)), images, at) }
  for (const s of seen.values()) if (isImage(s.box.node) && !images.has(get(s.box.node, 'Image'))) blank(x, s, z)
  if (guides) safe(x, z, v)
  const chosen_ = pad.at && held === 'Gamepad' ? seen.get(pad.at) : undefined; if (chosen_) ring(x, chosen_)
  const all = review(roots, { kind: d.kind, ...v, ...(component ? { input: undefined } : {}) }, v => { const i = images.get(v) as HTMLImageElement | undefined; return i && { w: i.naturalWidth || i.width, h: i.naturalHeight || i.height } }), within = element ? new Set((function ids(b: Box): string[] { return [b.node.id!, ...b.children.flatMap(ids)] })(seen.get(element)!.box)) : null
  return { png: c.toDataURL('image/png').split(',')[1]!, problems: within ? all.filter(p => within.has(/#([\w/~-]+):/.exec(p)?.[1] ?? '')) : all, note: element ? `${Math.round(a.w - 24)} × ${Math.round(a.h - 24)} px on a screen of ${v.w} × ${v.h}` : `${v.w} × ${v.h}${roots.length ? `, a ScreenGui has ${[...new Set(roots.map(r => { const q = screenArea(get<string>(r.node, 'ScreenInsets'), v.w, v.h, v.insets); return `${Math.round(q.w)} × ${Math.round(q.h)}` }))].join(' or ')}` : ''}`, more: scrolls(element ? [seen.get(element)!.box] : roots), tip: element ? null : topbar(roots, { kind: d.kind, ...v }) }
}

watch(paint)
new ResizeObserver(refresh).observe(stage)
export const ready = () => loadFont(FONT).then(refresh)
