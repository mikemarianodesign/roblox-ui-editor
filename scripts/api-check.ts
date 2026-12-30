// Asks Roblox's published API what it has for UI that the editor does not. What is in api-known.json was looked at and left out;
// anything else is new, or has changed. --accept adds what is new to that list. Run it now and then, and after a Studio update.
import { readFileSync, writeFileSync } from 'node:fs'
import { CLASSES, ENUMS, type Kind } from '../src/core/model.ts'

const URL_ = 'https://raw.githubusercontent.com/MaximumADHD/Roblox-Client-Tracker/roblox/Mini-API-Dump.json', KNOWN = 'scripts/api-known.json'
interface Member { MemberType: string; Name: string; Tags?: unknown[]; ValueType?: { Category: string; Name: string }; Security?: { Write?: string } }
interface Class { Name: string; Superclass: string; Members: Member[]; Tags?: unknown[] }
const r = await fetch(URL_); if (!r.ok) throw new Error(`The API list could not be read: ${r.status}`)
const api = await r.json() as { Classes: Class[]; Enums: { Name: string; Items: { Name: string; Value: number }[] }[] }
const by = new Map(api.Classes.map(c => [c.Name, c])), off = ['Hidden', 'ReadOnly', 'Deprecated', 'NotScriptable', 'NotCreatable'], open = (x: { Tags?: unknown[] }) => !x.Tags?.some(t => off.includes(t as string))
const props = (n: string): (Member & { of: string })[] => { const c = by.get(n); return !c || n === 'Instance' || n === 'Object' ? [] : [...c.Members.filter(m => m.MemberType === 'Property' && open(m) && (m.Security?.Write ?? 'None') === 'None').map(m => ({ ...m, of: n })), ...props(c.Superclass)] }
const is = (c: Class | undefined, base: string): boolean => !!c && (c.Name === base || is(by.get(c.Superclass), base))
const KINDS: Record<string, Kind> = { float: 'float', double: 'float', int: 'int', int64: 'int', bool: 'bool', string: 'string', UDim: 'UDim', UDim2: 'UDim2', Vector2: 'Vector2', Color3: 'Color3', Rect: 'Rect', Font: 'Font', ColorSequence: 'ColorSequence', NumberSequence: 'NumberSequence', ContentId: 'Content', Content: 'Content' }

const missing: string[] = [], wrong: string[] = []
for (const c of api.Classes) if (!CLASSES[c.Name] && open(c) && (is(c, 'GuiObject') || is(c, 'UIBase'))) missing.push(c.Name)
for (const [cls, ours] of Object.entries(CLASSES)) {
  const has = props(cls); if (!by.has(cls)) wrong.push(`${cls} is gone`)
  for (const m of has) if (!Object.hasOwn(ours, m.Name)) { const at = `${m.of}.${m.Name}`; if (!missing.includes(at)) missing.push(at) }
  for (const [k, kind] of Object.entries(ours)) {
    // Also what is only marked as hidden or old: it is still there.
    const all = (n: string): Member[] => { const c = by.get(n); return c ? [...c.Members, ...all(c.Superclass)] : [] }, m = all(cls).find(m => m.MemberType === 'Property' && m.Name === k)
    if (!m) wrong.push(`${cls}.${k} is gone`); else { const v = m.ValueType!, is_ = v.Category === 'Enum' ? `Enum.${v.Name}` : KINDS[v.Name] ?? v.Name; if (is_ !== kind) wrong.push(`${cls}.${k} is ${is_}, and here ${kind}`) }
  }
}
for (const [name, items] of Object.entries(ENUMS)) {
  const e = api.Enums.find(e => e.Name === name); if (!e) { wrong.push(`Enum.${name} is gone`); continue }
  for (const i of e.Items) if (items[i.Name] === undefined) missing.push(`Enum.${name}.${i.Name}`); else if (items[i.Name] !== i.Value) wrong.push(`Enum.${name}.${i.Name} is ${i.Value}, and here ${items[i.Name]}`)
  for (const k of Object.keys(items)) if (!e.Items.some(i => i.Name === k)) wrong.push(`Enum.${name}.${k} is gone`)
}
let known: string[] = []; try { known = JSON.parse(readFileSync(KNOWN, 'utf8')) } catch { /* the first time */ }
const fresh = missing.filter(m => !known.includes(m))
if (process.argv.includes('--accept')) { writeFileSync(KNOWN, JSON.stringify([...missing].sort(), null, 2) + '\n'); console.log(`${missing.length} left out on purpose from now on`) }
else { console.log(fresh.length ? `New in Roblox, and not in the editor:\n  ${fresh.join('\n  ')}` : 'Nothing new.'); console.log(`(${missing.length - fresh.length} known and left out)`) }
if (wrong.length) console.log(`Different from here:\n  ${wrong.join('\n  ')}`)
process.exitCode = wrong.length || fresh.length && !process.argv.includes('--accept') ? 1 : 0
