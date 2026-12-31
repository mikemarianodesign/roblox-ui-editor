// Effects: several emitters that go off together, each with its own part and its own moment, as effects in big games are made.
// They are made for an element of about 180 pixels, and grow or shrink with the one they are put in.

import { emitter, type Preset } from './particles.ts'
import type { Burst, ColorSeq, Node, NumberSeq, Props, Vec2 } from './model.ts'

/** One emitter of an effect. With burst it goes off, after `delay`; without, it runs as long as its element shows. */
export interface Part extends Preset { delay?: number }
export interface Effect { name: string; about: string; parts: Part[] }

const OUT: NumberSeq = [[0, 0], [0.35, 0.1], [1, 1]]
/** Fast at first, then it settles: how a blast spreads. */
const blast = (from: number, to: number): NumberSeq => [[0, from], [0.12, from + (to - from) * 0.5], [0.3, from + (to - from) * 0.78], [0.6, from + (to - from) * 0.94], [1, to]]
const part = (name: string, texture: string, burst: number | undefined, delay: number, props: Props): Part => ({ name, about: '', texture, ...(burst ? { burst } : {}), ...(delay ? { delay } : {}), props: { EmissionMode: 'Point', Blend: 1, ...props } })
const one = (life: number): Props => ({ Lifetime: [life, life], Speed: [0, 0] })
const flash = (to: number, color: ColorSeq, delay = 0, life = 0.42) => part('Flash', 'Flash', 1, delay, { ...one(life), Size: blast(to * 0.35, to), Transparency: [[0, 0], [0.18, 0.05], [0.5, 0.6], [1, 1]], Color: color, ZIndex: 6 })
const wave = (name: string, to: number, color: ColorSeq, delay = 0, life = 0.7, more: Props = {}) => part(name, 'Shockwave', 1, delay, { ...one(life), Size: blast(to * 0.08, to), Transparency: [[0, 0], [0.3, 0.1], [1, 1]], Rotation: [0, 360], Color: color, ZIndex: 4, ...more })
const streaks = (to: number, color: ColorSeq, delay = 0, count = 2) => part('Streaks', 'Streaks', count, delay, { Lifetime: [0.4, 0.62], Speed: [0, 0], Size: blast(to * 0.15, to), Transparency: [[0, 0], [0.35, 0.05], [1, 1]], Rotation: [0, 360], Color: color, ZIndex: 5 })
const sparks = (name: string, texture: string, count: number, speed: Vec2, size: number, color: ColorSeq, delay = 0, more: Props = {}) => part(name, texture, count, delay, { Lifetime: [0.6, 1.4], Speed: speed, SpreadAngle: 360, Drag: 3.2, Acceleration: [0, 150], Size: [[0, size], [0.12, size * 1.7], [0.6, size], [1, 0]], Color: color, ZIndex: 7, ...more })

const GOLD: ColorSeq = [[0, '#fff3c4'], [0.4, '#ffc53d'], [1, '#ff7a1a']], WARM: ColorSeq = [[0, '#ffe9a8'], [1, '#ffb52e']]
const ICE: ColorSeq = [[0, '#f2fdff'], [0.4, '#8fe6ff'], [1, '#3a8dff']], ARC: ColorSeq = [[0, '#f6e8ff'], [0.4, '#b478ff'], [1, '#5a36ff']], VOLT: ColorSeq = [[0, '#ffffff'], [0.4, '#a8d8ff'], [1, '#4a7bff']]
const flat = (c: string): ColorSeq => [[0, c], [1, c]]
const foil = (name: string, color: string, count: number): Part => part(name, 'Foil', count, 0.04, { Blend: 0, Lifetime: [2, 3.4], Speed: [420, 1050], SpreadAngle: 95, Drag: 2.1, Acceleration: [0, 470], Size: [[0, 12], [0.88, 12], [1, 0]], Rotation: [0, 360], RotSpeed: [-120, 120], Color: flat(color), FlipbookLayout: 'Grid8x8', FlipbookStartRandom: true, FlipbookFramerate: [36, 84], FlipbookBlendFrames: false, ZIndex: 3 })
const coins = (name: string, size: number, count: number, delay: number, speed: Vec2): Part => part(name, 'Coin spin', count, delay, { Blend: 0, Lifetime: [1.2, 1.7], Speed: speed, SpreadAngle: 64, Drag: 0.35, Acceleration: [0, 1250], Size: [[0, size * 0.5], [0.08, size], [0.9, size], [1, 0]], Rotation: [-24, 24], RotSpeed: [-50, 50], FlipbookLayout: 'Grid8x8', FlipbookStartRandom: true, FlipbookFramerate: [56, 110], FlipbookBlendFrames: false, ZIndex: 3 })

export const EFFECTS: Effect[] = [
  { name: 'Legendary reveal', about: 'Light gathers, bursts, and golden rays stay', parts: [
    part('Rays', 'Rays', undefined, 0, { Rate: 0.8, Lifetime: [3.6, 4.4], Speed: [0, 0], Size: [[0, 150], [0.2, 265], [1, 290]], Rotation: [0, 360], RotSpeed: [-13, 13], Transparency: [[0, 1], [0.18, 0.4], [0.75, 0.5], [1, 1]], Color: flat('#ffb83d'), ZIndex: 1 }),
    part('Gather', 'Aura', 1, 0, { ...one(0.24), Size: [[0, 210], [1, 24]], Transparency: [[0, 1], [0.5, 0.4], [1, 0]], Color: WARM, ZIndex: 2 }),
    flash(330, WARM, 0.2), wave('Shockwave', 330, GOLD, 0.2, 0.75), wave('Echo', 230, flat('#ff9430'), 0.34, 0.8, { Transparency: [[0, 0.4], [0.4, 0.5], [1, 1]] }), streaks(300, WARM, 0.2),
    sparks('Sparks', 'Glint', 26, [260, 1050], 19, GOLD, 0.2), sparks('Dust', 'Mote', 46, [60, 760], 7, GOLD, 0.2, { Lifetime: [1, 2.6], Acceleration: [0, -24], Drag: 3.6 }),
    part('Glitter', 'Glint', undefined, 0, { EmissionMode: 'BoundingBox', Rate: 7, Lifetime: [0.5, 1.1], Speed: [0, 12], SpreadAngle: 360, Size: [[0, 0], [0.4, 30], [1, 0]], Rotation: [-10, 10], RotSpeed: [-40, 40], Color: WARM, EmissionSpread: [0.25, 0.25], ZIndex: 7 }),
  ] },
  { name: 'Level up', about: 'A pillar of light with a ring at its foot', parts: [
    part('Pillar', 'Beam', 2, 0, { Lifetime: [1.2, 1.6], Speed: [0, 0], Size: [[0, 130], [0.12, 250], [1, 270]], Squash: [[0, -0.2], [0.14, 0.7], [1, 0.95]], EmissionOffset: [0, 0.5], Transparency: [[0, 0.7], [0.12, 0], [0.5, 0.3], [1, 1]], Color: [[0, '#ffffff'], [0.3, '#7fe3ff'], [1, '#2f7bff']], ZIndex: 2 }),
    wave('Ground ring', 245, ICE, 0, 0.8, { EmissionOffset: [0, 0.5], Squash: [[0, -1.9], [1, -1.9]], Rotation: [0, 0] }), wave('Second ring', 175, ICE, 0.16, 0.8, { EmissionOffset: [0, 0.5], Squash: [[0, -1.9], [1, -1.9]], Rotation: [0, 0] }), { ...flash(230, [[0, '#ffffff'], [1, '#59b8ff']], 0), props: { ...flash(230, [[0, '#ffffff'], [1, '#59b8ff']], 0).props, EmissionOffset: [0, 0.5], Squash: [[0, -0.8], [1, -0.8]] } },
    part('Rising light', 'Streak', 34, 0.05, { EmissionMode: 'BoundingBox', EmissionOffset: [0, 0.35], EmissionSpread: [0.1, -0.6], Lifetime: [0.5, 1.2], Speed: [240, 760], SpreadAngle: 4, Drag: 1.1, Size: [[0, 10], [0.2, 26], [1, 6]], Squash: [[0, 1.2], [1, 0.4]], Transparency: OUT, Color: ICE, ZIndex: 5 }),
    sparks('Sparks', 'Glint', 20, [160, 620], 17, ICE, 0.08, { SpreadAngle: 150, Acceleration: [0, 60] }), sparks('Dust', 'Mote', 30, [60, 420], 6, ICE, 0.1, { SpreadAngle: 120, Acceleration: [0, -90], Lifetime: [0.9, 2] }),
  ] },
  { name: 'Jackpot', about: 'Spinning gold coins, in two waves', parts: [
    flash(290, WARM), wave('Shockwave', 270, GOLD, 0, 0.6), streaks(270, WARM, 0, 2), coins('Coins', 24, 18, 0, [480, 1020]), coins('Small coins', 14, 22, 0.05, [380, 1150]), coins('Second wave', 20, 16, 0.24, [520, 940]),
    sparks('Sparks', 'Glint', 24, [220, 980], 18, GOLD, 0), part('Glitter', 'Glint', 22, 0.2, { Lifetime: [0.4, 1], Speed: [60, 520], SpreadAngle: 160, Drag: 2.4, Acceleration: [0, 260], Size: [[0, 0], [0.45, 26], [1, 0]], Color: WARM, ZIndex: 7 }), sparks('Dust', 'Mote', 30, [80, 620], 6, GOLD, 0.02),
  ] },
  { name: 'Arcane burst', about: 'A rune circle draws itself, charges and breaks', parts: [
    part('Rune circle', 'Rune circle', 1, 0, { ...one(2.1), Size: [[0, 60], [0.12, 165], [0.24, 158], [0.34, 182], [1, 205]], RotSpeed: [34, 34], Transparency: [[0, 1], [0.1, 0.1], [0.45, 0.1], [1, 1]], Color: [[0, '#d9b8ff'], [0.25, '#c08bff'], [1, '#5a36ff']], ZIndex: 3 }),
    part('Counter circle', 'Rune circle', 1, 0.1, { ...one(1.7), Size: [[0, 150], [0.2, 92], [1, 106]], RotSpeed: [-62, -62], Transparency: [[0, 1], [0.15, 0.4], [0.5, 0.5], [1, 1]], Color: flat('#ff8cf0'), ZIndex: 3 }),
    part('Vortex', 'Vortex', 2, 0, { Lifetime: [0.8, 1.6], Speed: [0, 0], Size: [[0, 215], [0.4, 140], [1, 175]], Rotation: [0, 360], RotSpeed: [-260, -150], Transparency: [[0, 1], [0.25, 0.5], [0.7, 0.65], [1, 1]], Color: ARC, ZIndex: 2 }),
    part('Gather', 'Aura', 1, 0.18, { ...one(0.34), Size: [[0, 190], [1, 26]], Transparency: [[0, 1], [0.6, 0.3], [1, 0]], Color: ARC, ZIndex: 4 }),
    flash(310, [[0, '#ffffff'], [1, '#b06bff']], 0.48), wave('Shockwave', 310, ARC, 0.48, 0.8), streaks(280, ARC, 0.48), sparks('Sparks', 'Glint', 26, [240, 980], 18, [[0, '#ffffff'], [0.4, '#ff9df2'], [1, '#7a45ff']], 0.48, { Acceleration: [0, 0] }),
    part('Mist', 'Smoke', 7, 0.46, { Lifetime: [1.1, 2], Speed: [60, 260], SpreadAngle: 360, Drag: 3, Size: [[0, 40], [1, 118]], Rotation: [0, 360], RotSpeed: [-30, 30], Transparency: [[0, 0.75], [0.2, 0.62], [1, 1]], Color: [[0, '#b06bff'], [1, '#3a22a8']], Blend: 0.85, FlipbookLayout: 'Grid2x2', FlipbookStartRandom: true, FlipbookFramerate: [0, 0], ZIndex: 1 }),
    sparks('Dust', 'Mote', 40, [60, 640], 7, ARC, 0.48, { Acceleration: [0, -30], Lifetime: [1, 2.3] }),
  ] },
  { name: 'Thunder strike', about: 'Three strikes of lightning with sparks', parts: [
    ...([0, 0.13, 0.36] as const).map((at, i) => part(`Strike ${i + 1}`, 'Lightning', i === 2 ? 1 : 2, at, { Lifetime: [0.16, 0.24], Speed: [0, 0], Size: [[0, [180, 150, 225][i]!], [1, [205, 175, 250][i]!]], Rotation: [0, 360], Transparency: [[0, 0], [0.3, 0.3], [0.45, 0], [1, 1]], Color: VOLT, FlipbookLayout: 'Grid4x4', FlipbookMode: 'Random', FlipbookStartRandom: true, FlipbookFramerate: [18, 26], FlipbookBlendFrames: false, ZIndex: 5 })),
    flash(230, VOLT, 0, 0.26), { ...flash(330, VOLT, 0.36, 0.4), name: 'Last flash' }, wave('Shockwave', 300, VOLT, 0.36, 0.6),
    part('Afterglow', 'Aura', 1, 0.36, { ...one(1), Size: blast(120, 230), Transparency: [[0, 0.3], [1, 1]], Color: [[0, '#6da2ff'], [1, '#2a2fff']], ZIndex: 1 }),
    sparks('First sparks', 'Mote', 24, [200, 800], 6, VOLT, 0, { Acceleration: [0, 700], Drag: 1.6 }), sparks('Sparks', 'Glint', 32, [260, 1150], 15, VOLT, 0.36, { Acceleration: [0, 520], Drag: 2.4 }),
  ] },
  { name: 'Frost nova', about: 'Ice breaks outward, then mist and snow settle', parts: [
    flash(290, ICE), wave('Shockwave', 320, ICE, 0, 0.8), wave('Echo', 220, ICE, 0.1, 0.9),
    part('Ice', 'Ice', 18, 0, { Blend: 0.25, Lifetime: [0.8, 1.5], Speed: [320, 1000], SpreadAngle: 360, Drag: 4, Acceleration: [0, 260], Size: [[0, 20], [0.1, 36], [0.75, 28], [1, 0]], Rotation: [0, 360], RotSpeed: [-200, 200], Transparency: [[0, 0], [0.7, 0.1], [1, 1]], FlipbookLayout: 'Grid2x2', FlipbookStartRandom: true, FlipbookFramerate: [0, 0], ZIndex: 5 }),
    part('Mist', 'Smoke', 9, 0, { Lifetime: [1.3, 2.5], Speed: [120, 420], SpreadAngle: 360, Drag: 3.4, Size: [[0, 40], [1, 130]], Rotation: [0, 360], RotSpeed: [-24, 24], Transparency: [[0, 0.7], [0.2, 0.55], [1, 1]], Color: [[0, '#d8f6ff'], [1, '#6db8ff']], Blend: 0.6, FlipbookLayout: 'Grid2x2', FlipbookStartRandom: true, FlipbookFramerate: [0, 0], ZIndex: 1 }),
    streaks(270, ICE), part('Snow', 'Snowflake', 9, 0.1, { Blend: 0.8, Lifetime: [1.4, 2.8], Speed: [60, 520], SpreadAngle: 360, Drag: 3, Acceleration: [0, 46], Size: [[0, 0], [0.2, 9], [1, 5]], Rotation: [0, 360], RotSpeed: [-90, 90], Transparency: [[0, 0], [0.7, 0.2], [1, 1]], ZIndex: 6 }), sparks('Sparks', 'Glint', 20, [200, 880], 17, ICE), sparks('Frost dust', 'Mote', 44, [80, 700], 7, ICE, 0.02, { Lifetime: [1.2, 2.8], Acceleration: [0, 40] }),
  ] },
  { name: 'Confetti blast', about: 'Tumbling foil that catches the light', parts: [
    flash(230, WARM, 0, 0.32), streaks(230, WARM, 0, 1), foil('Gold foil', '#ffc93a', 24), foil('Pink foil', '#ff4d8d', 20), foil('Blue foil', '#35b6ff', 20), foil('Green foil', '#45e08a', 16), foil('Purple foil', '#a56bff', 16),
    part('Glitter', 'Glint', 30, 0.1, { Lifetime: [0.8, 2.2], Speed: [160, 900], SpreadAngle: 130, Drag: 2.8, Acceleration: [0, 170], Size: [[0, 0], [0.3, 24], [0.5, 8], [0.7, 22], [1, 0]], Color: WARM, ZIndex: 7 }),
  ] },
  { name: 'Fire aura', about: 'Flames along the top, for as long as it shows', parts: [
    part('Heat', 'Aura', undefined, 0, { EmissionMode: 'BoundingBox', EmissionSpread: [-0.4, -1], EmissionOffset: [0, -0.5], Rate: 5, Lifetime: [0.7, 1.1], Speed: [6, 22], Size: [[0, 40], [1, 92]], Transparency: [[0, 1], [0.3, 0.76], [1, 1]], Color: [[0, '#ff9a2e'], [1, '#e0260c']], ZIndex: 1 }),
    part('Flames', 'Fire', undefined, 0, { EmissionMode: 'BoundingBox', EmissionSpread: [-0.12, -1], EmissionOffset: [0, -0.5], Rate: 17, Lifetime: [0.7, 1.15], Speed: [4, 16], Size: [[0, 32], [0.3, 72], [1, 60]], Transparency: [[0, 1], [0.2, 0], [0.65, 0.1], [1, 1]], Rotation: [-7, 7], Blend: 0.75, FlipbookLayout: 'Grid8x8', FlipbookStartRandom: true, FlipbookFramerate: [26, 38], ZIndex: 2 }),
    part('Embers', 'Mote', undefined, 0, { EmissionMode: 'BoundingBox', EmissionSpread: [-0.1, -1], EmissionOffset: [0, -0.5], Rate: 22, Lifetime: [0.8, 1.9], Speed: [60, 190], SpreadAngle: 34, Acceleration: [0, -50], Drag: 0.6, Size: [[0, 5], [0.7, 3.4], [1, 0]], Color: [[0, '#fff0b0'], [0.4, '#ff9a2e'], [1, '#e0260c']], ZIndex: 3 }),
    part('Smoke', 'Smoke', undefined, 0, { EmissionMode: 'BoundingBox', EmissionSpread: [-0.3, -1], EmissionOffset: [0, -0.8], Rate: 3, Lifetime: [1.4, 2.2], Speed: [40, 80], SpreadAngle: 20, Size: [[0, 24], [1, 70]], Rotation: [0, 360], RotSpeed: [-20, 20], Transparency: [[0, 1], [0.3, 0.86], [1, 1]], Color: flat('#4a3030'), Blend: 0, FlipbookLayout: 'Grid2x2', FlipbookStartRandom: true, FlipbookFramerate: [0, 0], ZIndex: 0 }),
  ] },
]

// MARK: size and color

/** Everything of it that is in pixels, times this. */
export function sized(p: Props, k: number): Props {
  const to = (v: number) => Math.round(v * k * 100) / 100, out: Props = { ...p }
  if (p.Size) out.Size = (p.Size as NumberSeq).map(([t, v]) => [t, to(v)]); for (const key of ['Speed', 'Acceleration'] as const) if (p[key]) out[key] = (p[key] as Vec2).map(to) as Vec2
  return out
}
/** How much bigger or smaller than it was made, for an element of this size. */
export const fitting = (w: number, h: number) => Math.round(Math.max(0.4, Math.min(3, Math.sqrt(Math.max(1, w) * Math.max(1, h)) / 180)) * 20) / 20
function hsl([r, g, b]: number[]): [number, number, number] { const M = Math.max(r!, g!, b!), m = Math.min(r!, g!, b!), l = (M + m) / 2, d = M - m; return [!d ? 0 : M === r ? ((g! - b!) / d + 6) % 6 * 60 : M === g ? ((b! - r!) / d + 2) * 60 : ((r! - g!) / d + 4) * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l] }
const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)
/** The same light and dark, in another color. The shift from the middle of the effect's own hues stays, so that it keeps its depth. */
export function hued(s: ColorSeq, to: string, middle: number): ColorSeq {
  const [h, sat] = hsl(hex(to)); return s.map(([t, c]) => { const [a, b, l] = hsl(hex(c)); if (b < 0.02) return [t, c]; const turn = ((a - middle + 540) % 360 - 180) * 0.6, H = (h + turn + 360) % 360, S = b * sat, f = (n: number) => { const k = (n + H / 30) % 12, q = S * Math.min(l, 1 - l); return Math.round(255 * (l - q * Math.max(-1, Math.min(k - 3, 9 - k, 1)))) }; return [t, '#' + [f(0), f(8), f(4)].map(v => v.toString(16).padStart(2, '0')).join('')] })
}
export const hueOf = (all: ColorSeq[]) => { let x = 0, y = 0; for (const s of all) for (const [, c] of s) { const [h, b] = hsl(hex(c)); x += b * Math.cos(h * Math.PI / 180); y += b * Math.sin(h * Math.PI / 180) } return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360 }

/** Its emitters are held together by their names: “Jackpot: Coins”. */
export const effectOf = (name: string | undefined) => /^(.+?): /.exec(name ?? '')?.[1]
export const effect = (name: string) => EFFECTS.find(e => e.name.toLowerCase() === name.toLowerCase())
/** The emitters of an effect, `k` times as big, all waiting for the same. */
export function layered(e: Effect, texture: (name: string) => string, on: Pick<Burst, 'on' | 'button'>, k = 1, color?: string): Node[] {
  const middle = hueOf(e.parts.flatMap(p => p.props.Color ? [p.props.Color as ColorSeq] : []))
  return e.parts.map(p => { const props = sized(p.props, k); if (color && props.Color) props.Color = hued(props.Color as ColorSeq, color, middle); return { ...emitter({ ...p, props }, texture(p.texture), p.burst ? { ...on, count: p.burst, ...(p.delay ? { delay: p.delay } : {}) } : undefined), name: `${e.name}: ${p.name}` } })
}
/** The emitters of one effect in an element, and which effect it is. */
export function effectsIn(all: Node[]): { name: string; effect?: Effect; nodes: Node[] }[] {
  const out = new Map<string, Node[]>(); for (const n of all) { const e = effectOf(n.name); if (e) out.set(e, [...(out.get(e) ?? []), n]) }
  return [...out].map(([name, nodes]) => { const e = effect(name.replace(/ \d+$/, '')); return { name, nodes, ...(e ? { effect: e } : {}) } })
}
const partOf = (e: Effect | undefined, n: Node) => e?.parts.find(p => n.name!.endsWith(`: ${p.name}`)), widest = (p: Props | undefined) => Math.max(...((p?.Size as NumberSeq | undefined) ?? [[0, 32]]).map(([, v]) => v))
/** How big it is now, next to how it was made. */
export const scaleOf = (g: { effect?: Effect; nodes: Node[] }) => { for (const n of g.nodes) { const p = partOf(g.effect, n); if (p) return Math.round(widest(n.props) / widest(p.props) * 100) / 100 } return 1 }
/** What to set to make it `k` times what it is now. */
export const resized = (nodes: Node[], k: number): { id: string; props: Props }[] => nodes.map(n => { const now = Object.fromEntries((['Size', 'Speed', 'Acceleration'] as const).flatMap(key => n.props?.[key] ? [[key, n.props[key]]] : [])) as Props; return { id: n.id!, props: sized(now, k) } })
/** What to set to make it this color, or as it was made without one. */
export function recolored(g: { effect?: Effect; nodes: Node[] }, color?: string): { id: string; props: Props }[] {
  const from = (n: Node) => (partOf(g.effect, n)?.props.Color ?? n.props?.Color) as ColorSeq | undefined, middle = hueOf(g.nodes.flatMap(n => { const c = from(n); return c ? [c] : [] }))
  return g.nodes.flatMap(n => { const c = from(n); return c ? [{ id: n.id!, props: { Color: color ? hued(c, color, middle) : c } }] : [] })
}
