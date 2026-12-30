// Font families by name. Studio's own go by their file, those of the Creator Store by their asset; people and agents only see names.

import type { FontFace } from './model.ts'
import store from './store-fonts.json' with { type: 'json' }

export const KINDS = ['Sans', 'Serif', 'Display', 'Handwriting', 'Mono'] as const
export type FontKind = typeof KINDS[number]
/** `twin`: the same family as Studio has it. A face is weight, italic, and its asset id (or Studio's file). `kb`: its regular weight. */
interface StoreFont { id: string; name: string; kind: FontKind; twin?: string; kb: number; faces: [weight: number, italic: number, file: string][] }
export const STORE = store as unknown as StoreFont[]
/** What the picker needs of a family, wherever it comes from. */
export interface Family { family: string; name: string; weights: number[]; italic: boolean; kind: FontKind; from: 'Studio' | 'Creator Store'; kb?: number }

const OWN: Record<FontKind, string> = {
  Sans: 'Arimo BuilderExtended BuilderSans HighwayGothic JosefinSans Jura LegacyArial LegacyArimo Michroma Montserrat Nunito Oswald Roboto RobotoCondensed SourceSansPro TitilliumWeb Ubuntu Zekton NotoSansCJKFallback',
  Serif: 'AccanthisADFStd Merriweather RomanAntique', Mono: 'BuilderMono Inconsolata RobotoMono',
  Display: 'Balthazar Bangers Creepster DenkOne Fondamento FredokaOne GrenzeGotisch Guru LuckiestGuy PressStart2P Sarpanch SpecialElite',
  Handwriting: 'AmaticSC ComicNeueAngular IndieFlower Kalam PatrickHand PermanentMarker',
}
const own = new Map(KINDS.flatMap(k => OWN[k].split(' ').map(f => [f, k] as const)))
export const kindOf = (family: string): FontKind => own.get(family) ?? 'Display'

const ASSET = /^(?:rbxassetid:\/\/|https?:\/\/(?:www\.)?roblox\.com\/asset\/?\?id=)(\d{1,20})$/i
/** The asset of a family that is one. */
export const fontAsset = (family: string) => ASSET.exec(family)?.[1]
const byId = new Map(STORE.map(f => [f.id, f]))
export const stored = (family: string) => byId.get(fontAsset(family) ?? '')
/** What to call it: "Poppins", not "rbxassetid://11702779409". */
export const fontName = (family: string) => stored(family)?.name ?? family
export const storeFamilies = (): Family[] => STORE.filter(f => !f.twin).map(f => ({ family: `rbxassetid://${f.id}`, name: f.name, weights: [...new Set(f.faces.filter(x => !x[1]).map(x => x[0]))], italic: f.faces.some(x => x[1]), kind: f.kind, from: 'Creator Store', kb: f.kb }))

const flat = (s: string) => s.replace(/[\s_-]/g, '').toLowerCase()
const named = new Map<string, string>([...STORE.map(f => [flat(f.name), f.twin ?? `rbxassetid://${f.id}`] as const), ...[...own.keys()].map(f => [flat(f), f] as const)])
/** The family that is meant by a name, however it is spaced; anything else as it is. */
export const familyOf = (said: string) => said.includes('://') ? /^rbxasset:\/\/fonts\/families\/(.+)\.json$/.exec(said)?.[1] ?? said : named.get(flat(said)) ?? said
export const nearest = (weights: number[], want = 400) => weights.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a, weights[0] ?? 400)
/** How a font reads in a line of text. */
export const fontWords = (f: FontFace) => `${fontName(f.family)} ${f.weight ?? 400}${f.italic ? ' italic' : ''}`
