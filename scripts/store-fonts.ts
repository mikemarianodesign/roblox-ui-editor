// Writes src/core/store-fonts.json: the font families Roblox has on the Creator Store. Run it now and then: node scripts/store-fonts.ts
// Only public addresses are asked, without a key. A family that is new here gets the kind "Display" until KIND says better.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const FILE = new URL('../src/core/store-fonts.json', import.meta.url), ASSET = 'https://assetdelivery.roblox.com/v1/asset/?id='
const KIND: Record<string, string> = {
  Sans: 'M PLUS Rounded 1c,Montserrat,Builder Extended,Rajdhani,Mukta,Raleway,Antonio,Teko,Cairo,Quicksand,Builder Sans,Work Sans,Kanit,Nunito Sans,IBM Plex Sans JP,Prompt,Inter,Mulish,Open Sans,Arimo,Noto Sans,Fira Sans,Rubik,NanumGothic,Poppins,Noto Sans HK,PT Sans,Sono,Lato,Hind Siliguri,Tajawal,Hind,Barlow,Marhey',
  Serif: 'Noto Serif SC,Noto Serif JP,PT Serif,Noto Serif TC,Playfair Display,Lora,Libre Baskerville,Roboto Slab,Noto Serif HK',
  Mono: 'Builder Mono,Sono Monospace', Handwriting: 'Dancing Script,Comic Neue,Italianno,Nothing You Could Do,Great Vibes,Kings,Sedgwick Ave Display,Shadows Into Light,Damion,Pacifico,La Belle Aurore,Yellowtail,Caveat,Tangerine,Fuzzy Bubbles,Parisienne,Are You Serious',
}
/** What Studio has on disk too, under its own name: the picker lists those once. */
const TWIN: Record<string, string> = { Arimo: 'Arimo', 'Builder Sans': 'BuilderSans', 'Builder Mono': 'BuilderMono', 'Builder Extended': 'BuilderExtended', Montserrat: 'Montserrat' }
const kind = (name: string) => Object.keys(KIND).find(k => KIND[k]!.split(',').includes(name)) ?? 'Display'
const get = async (url: string, method = 'GET') => { const r = await fetch(url, { method, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r }

const ids: number[] = []
for (let cursor = ''; ;) {
  const r = await (await get(`https://apis.roblox.com/toolbox-service/v1/marketplace/73?limit=30${cursor && `&cursor=${encodeURIComponent(cursor)}`}`)).json() as { data: { id: number }[]; nextPageCursor?: string }
  ids.push(...r.data.map(x => x.id)); if (!r.nextPageCursor || !r.data.length) break; cursor = r.nextPageCursor
}
const had = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as { id: string }[]).length : 0, left = [...new Set(ids)], out: object[] = []
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let id = left.pop(); id; id = left.pop()) {
    const f = await (await get(ASSET + id)).json() as { name: string; faces: { weight: number; style: string; assetId: string }[] }
    // A number is an asset; Roblox's own point into Studio.
    const faces = f.faces.map(x => [x.weight, x.style === 'italic' ? 1 : 0, x.assetId.startsWith('rbxasset://') ? x.assetId : /(\d+)\D*$/.exec(x.assetId)![1]!] as const).sort((a, b) => a[1] - b[1] || a[0] - b[0])
    const usual = faces.reduce((a, b) => Math.abs(b[0] - 400) + b[1] * 1000 < Math.abs(a[0] - 400) + a[1] * 1000 ? b : a), bytes = usual[2].includes(':') ? 0 : (await (await get(ASSET + usual[2])).arrayBuffer()).byteLength
    out.push({ id: String(id), name: f.name, kind: kind(f.name), ...(TWIN[f.name] ? { twin: TWIN[f.name] } : {}), kb: Math.round(bytes / 1000), faces })
  }
}))
if (out.length < had * 0.8) throw new Error(`Only ${out.length} families, where there were ${had}: nothing was written`)
out.sort((a: any, b: any) => a.name.localeCompare(b.name))
writeFileSync(FILE, `[\n${out.map(x => JSON.stringify(x)).join(',\n')}\n]\n`); console.log(`${out.length} families`)
