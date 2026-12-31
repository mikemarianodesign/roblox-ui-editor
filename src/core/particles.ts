// ParticleEmitter2D: where each particle is at a moment, worked out from its age alone, so that any moment can be drawn
// again; and the presets.

import { get, isButton, type ColorSeq, type Node, type NumberSeq, type Props, type Vec2 } from './model.ts'

/** What an emitter has done: since when it is on the screen, and when it was told to emit how many. In seconds. */
export interface Emitting { now: number; since: number; bursts: readonly { at: number; count: number }[] }
/** Middle, half of the width and height, and turn in degrees; the frame of its flipbook and the one that comes over it. */
export interface Particle { x: number; y: number; w: number; h: number; turn: number; life: number; clear: number; cell: number; next: number; blend: number }

/** No more than this at once: a slip in Rate should not stop the browser. Roblox draws fewer on slow devices too. */
export const MOST = 2000

function dice(seed: number) { let h = Math.imul(seed, 2654435761) >>> 0; return () => { h = (h + 0x6D2B79F5) >>> 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const hash = (s: string) => { let h = 7; for (const c of s) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h }
export function along(s: NumberSeq, t: number): number { for (let i = 1; i < s.length; i++) if (t <= s[i]![0]) { const [a, x] = s[i - 1]!, [b, y] = s[i]!; return b > a ? x + (y - x) * (t - a) / (b - a) : y } return s.at(-1)![1] }
export function tone(s: ColorSeq, t: number): [number, number, number] { const part = (k: number) => along(s.map(([a, c]) => [a, parseInt(c.slice(1 + 2 * k, 3 + 2 * k), 16)]), t); return [part(0), part(1), part(2)] }

/** Columns and rows of its flipbook, and how many frames that is. */
export function grid(n: Node): { cols: number; rows: number; frames: number } {
  const how = get<string>(n, 'FlipbookLayout'), g = { Grid2x2: 2, Grid4x4: 4, Grid8x8: 8 }[how] ?? 1, cols = how === 'Custom' ? Math.max(1, get<number>(n, 'FlipbookSizeX')) : g, rows = how === 'Custom' ? Math.max(1, get<number>(n, 'FlipbookSizeY')) : g
  return { cols, rows, frames: cols * rows }
}
/** The longest that one of its particles lasts, in seconds of the screen. */
export const lasts = (n: Node) => { const s = get<number>(n, 'TimeScale'); return s > 0 ? Math.max(...get<Vec2>(n, 'Lifetime')) / s : Infinity }

/** How long a burst of this many takes, in seconds. Emit() puts nothing out in Studio 0.751 (Dec 31 2026), so the exported script
 * turns the emitter on for as long as it needs; and no emitter gives more than 400 a second. */
export const pulse = (count: number) => Math.max(0.05, count / 400)
/** Its particles now, the oldest first. `b` is its parent, before that is turned; `k` its scale. */
export function particles(n: Node, b: { x: number; y: number; w: number; h: number }, k: number, e: Emitting): Particle[] {
  const speedOfTime = Math.max(0, Math.min(1, get<number>(n, 'TimeScale'))), rate = get<number>(n, 'Rate'), life = get<Vec2>(n, 'Lifetime'), longest = Math.max(...life), seed = hash(n.id ?? ''), born: [age: number, seed: number][] = []
  if (!(longest > 0)) return []
  if (get(n, 'Enabled') && rate > 0 && speedOfTime > 0) {
    const now = e.now * speedOfTime, first = Math.max(Math.ceil((now - longest) * rate), e.since === -Infinity ? -Infinity : Math.ceil(e.since * speedOfTime * rate)), last = Math.floor(now * rate)
    for (let i = Math.max(first, last - MOST + 1); i <= last; i++) born.push([now - i / rate, i])
  }
  for (const [j, x] of e.bursts.entries()) { const spent = e.now - x.at, a_second = x.count / pulse(x.count); if (spent >= 0 && (spent - pulse(x.count)) * speedOfTime < longest) for (let i = 0; i < Math.min(MOST, x.count); i++) if (spent >= (i + 1) / a_second) born.push([(spent - (i + 1) / a_second) * speedOfTime, 1e6 * (j + 1) + Math.round(x.at * 10) * 1009 + i]) }
  const speed = get<Vec2>(n, 'Speed'), spread = get<number>(n, 'SpreadAngle'), aim = get<number>(n, 'EmissionAngle'), pull = get<Vec2>(n, 'Acceleration'), slow = Math.max(0, get<number>(n, 'Drag')) * Math.LN2, over = get<Vec2>(n, 'EmissionSpread'), off = get<Vec2>(n, 'EmissionOffset'), point = get<string>(n, 'EmissionMode') === 'Point'
  const size = get<NumberSeq>(n, 'Size'), squash = get<NumberSeq>(n, 'Squash'), fade = get<NumberSeq>(n, 'Transparency'), start = get<Vec2>(n, 'Rotation'), spin = get<Vec2>(n, 'RotSpeed'), { frames } = grid(n), fps = get<Vec2>(n, 'FlipbookFramerate'), mode = get<string>(n, 'FlipbookMode'), anywhere = get<boolean>(n, 'FlipbookStartRandom'), soft = get<boolean>(n, 'FlipbookBlendFrames')
  const out: Particle[] = []
  for (const [age, at] of born.slice(-MOST)) {
    const r = dice(seed + at), within = (v: Vec2) => v[0] + r() * (v[1] - v[0]), whole = within(life); if (age >= whole) continue
    const f = age / whole, turn = (aim + (r() - 0.5) * spread) * Math.PI / 180, v = within(speed) * k, go = slow ? (1 - Math.exp(-slow * age)) / slow : age, fell = slow ? (age - go) / slow : age * age / 2
    // Out of a box, anywhere in it; out of a point, which the spread makes an ellipse.
    let px = r() - 0.5, py = r() - 0.5; if (point) { const a = px * 2 * Math.PI, q = Math.sqrt(py + 0.5) / 2; px = Math.cos(a) * q * over[0]; py = Math.sin(a) * q * over[1] } else { px *= 1 + over[0]; py *= 1 + over[1] }
    // Squash, as measured in Studio: 1 is twice as tall and half as wide, -1 the other way round.
    const s = along(size, f) * k, q = (z => z < 0 ? 1 / (1 - z) : 1 + z)(along(squash, f)), rot = within(start) + within(spin) * age, first = anywhere ? Math.floor(r() * frames) : 0, rolls = within(fps)
    if (!(s > 0)) continue
    // Which frame, and how far it is on the way to the next.
    let t = mode === 'OneShot' ? f * frames : age * rolls, cell = 0, next = 0
    if (frames > 1) {
      const i = Math.floor(t), of = (i: number) => mode === 'OneShot' ? Math.min(frames - 1, first + i) : mode === 'Random' ? Math.floor(dice(seed + at * 31 + i)() * frames) : mode === 'PingPong' ? (x => x < frames ? x : 2 * frames - 2 - x)((first + i) % Math.max(1, 2 * frames - 2)) : (first + i) % frames
      cell = of(i); next = of(i + 1); t -= i
    }
    out.push({ x: b.x + b.w * (0.5 + off[0] + px) + Math.sin(turn) * v * go + pull[0] * k * fell, y: b.y + b.h * (0.5 + off[1] + py) - Math.cos(turn) * v * go + pull[1] * k * fell,
      w: s / q, h: s * q, turn: rot, life: f, clear: Math.max(0, Math.min(1, along(fade, f))), cell, next, blend: soft && next !== cell ? t : 0 })
  }
  return out
}

// MARK: bursts

/** What makes each emitter with a burst go off: a button, or the window that it is in. `windows` are those that open and close. */
export function waits(roots: Node[], windows: ReadonlySet<string>): { n: Node; button?: string; window?: string }[] {
  const out: { n: Node; button?: string; window?: string }[] = [], walk = (n: Node, up: Node[]) => {
    if (n.burst?.on === 'Press') { const button = n.burst.button ?? up.find(isButton)?.id; out.push({ n, ...(button ? { button } : {}) }) }
    else if (n.burst) { const window = up.find(x => windows.has(x.id!))?.id; out.push({ n, ...(window ? { window } : {}) }) }
    n.children?.forEach(c => walk(c, [n, ...up]))
  }
  for (const r of roots) walk(r, []); return out
}

// MARK: presets

export interface Preset { name: string; about: string; /** Its texture, in src/particles. */ texture: string; props: Props; burst?: number }
const edge = (top: boolean): Props => ({ EmissionOffset: [0, top ? -0.5 : 0.5], EmissionSpread: [0, -1] })
export const PRESETS: Preset[] = [
  { name: 'Confetti', about: 'For a win, a claim or a purchase', texture: 'Confetti', burst: 60, props: { EmissionMode: 'Point', Lifetime: [1.8, 2.8], Speed: [500, 900], SpreadAngle: 75, Acceleration: [0, 620], Drag: 1.6, Size: [[0, 9], [0.85, 9], [1, 0]], Rotation: [0, 360], RotSpeed: [-420, 420], FlipbookLayout: 'Grid2x2', FlipbookStartRandom: true, FlipbookFramerate: [0, 0], FlipbookBlendFrames: false } },
  { name: 'Coins', about: 'For money and rewards', texture: 'Coin', burst: 16, props: { EmissionMode: 'Point', Lifetime: [1, 1.4], Speed: [330, 560], SpreadAngle: 70, Acceleration: [0, 980], Size: [[0, 15], [0.85, 15], [1, 0]], Rotation: [-15, 15], RotSpeed: [-60, 60], FlipbookLayout: 'Grid2x2', FlipbookStartRandom: true, FlipbookFramerate: [12, 12], FlipbookBlendFrames: false } },
  { name: 'Stars', about: 'For a new level or a rating', texture: 'Star', burst: 18, props: { EmissionMode: 'Point', Lifetime: [0.7, 1.1], Speed: [260, 460], SpreadAngle: 360, Acceleration: [0, 120], Drag: 2.4, Size: [[0, 5], [0.2, 17], [1, 0]], Rotation: [0, 360], RotSpeed: [-180, 180], Color: [[0, '#fff7c2'], [0.4, '#ffd23f'], [1, '#ff8a1f']] } },
  { name: 'Sparkles', about: 'For what is rare or new', texture: 'Sparkle', props: { Rate: 14, Lifetime: [0.7, 1.3], Speed: [0, 10], SpreadAngle: 360, Size: [[0, 0], [0.4, 15], [1, 0]], Rotation: [-12, 12], RotSpeed: [-30, 30], Color: [[0, '#ffffff'], [1, '#ffe27a']], Blend: 1, EmissionSpread: [0.05, 0.1] } },
  { name: 'Embers', about: 'For a hot deal or a streak', texture: 'Glow', props: { Rate: 30, Lifetime: [1.1, 2], Speed: [50, 120], SpreadAngle: 30, Acceleration: [0, -40], Size: [[0, 12], [1, 2]], Color: [[0, '#ffe08a'], [0.4, '#ff8a1f'], [1, '#e02a10']], Transparency: [[0, 1], [0.08, 0], [0.7, 0.1], [1, 1]], Blend: 0.7, ...edge(false) } },
  { name: 'Hearts', about: 'For likes, pets and friends', texture: 'Heart', props: { Rate: 7, Lifetime: [1.4, 2.2], Speed: [60, 110], SpreadAngle: 36, Size: [[0, 0], [0.2, 14], [1, 10]], Rotation: [-20, 20], RotSpeed: [-20, 20], Color: [[0, '#ff5c8a'], [1, '#ff9bbb']], Transparency: [[0, 0], [0.6, 0], [1, 1]], EmissionSpread: [-0.2, -0.2] } },
  { name: 'Snow', about: 'For winter events', texture: 'Snowflake', props: { Rate: 12, Lifetime: [3.2, 4.6], Speed: [55, 95], EmissionAngle: 180, SpreadAngle: 24, Size: [[0, 5], [1, 8]], Rotation: [0, 360], RotSpeed: [-50, 50], Transparency: [[0, 1], [0.1, 0.1], [0.8, 0.2], [1, 1]], ...edge(true) } },
  { name: 'Magic', about: 'For spells, portals and upgrades', texture: 'Glow', props: { Rate: 45, Lifetime: [0.9, 1.7], Speed: [14, 46], SpreadAngle: 360, Size: [[0, 0], [0.3, 13], [1, 0]], Color: [[0, '#a7f3ff'], [0.5, '#8f7bff'], [1, '#ff6be6']], Transparency: [[0, 0], [0.7, 0.1], [1, 0.6]], Blend: 0.7 } },
]
export const preset = (name: string): Preset => PRESETS.find(p => p.name.toLowerCase() === String(name).toLowerCase()) ?? (() => { throw new Error(`There is no preset ${name}. These are: ${PRESETS.map(p => p.name).join(', ')}`) })()
/** An emitter as a preset has it. `texture` is the image it shows. With `burst`, it only emits then. */
export const emitter = (p: Preset, texture: string, burst?: Node['burst']): Node => ({ class: 'ParticleEmitter2D', name: p.name, props: { TextureContent: texture, ...structuredClone(p.props), ...(p.burst || burst ? { Enabled: false } : {}) }, ...(burst ? { burst } : {}) })
