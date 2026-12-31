import assert from 'node:assert/strict'
import { test } from 'node:test'
import { find } from '../src/core/agent.ts'
import { expand } from '../src/core/components.ts'
import { parse } from '../src/core/edits.ts'
import { toRbxmx } from '../src/core/export.ts'
import { index } from '../src/core/edits.ts'
import { isButton, type Node } from '../src/core/model.ts'
import { STARTERS } from '../src/core/starters.ts'

test('each starter opens, exports, and needs no image', () => {
  for (const s of STARTERS) {
    const doc = s.doc(); parse(JSON.parse(JSON.stringify(doc)))
    assert.ok(isButton(find(doc, s.press)) && find(doc, s.press).interaction, `${s.name}: ${s.press} opens its window`)
    const all = [...index({ version: 1, screens: doc.screens.map(x => expand(doc, x)) }).values()].map(p => p.node)
    const ids = new Set(all.map(n => n.id)); for (const n of all) if (n.interaction?.target) assert.ok(ids.has(n.interaction.target), `${s.name}: the target of ${n.name}`)
    assert.ok(!/local:\/\/|rbxassetid/.test(JSON.stringify(doc)), `${s.name} has an image of someone's`)
    assert.match(toRbxmx(doc as { screens: Node[] } as never), /<roblox/)
  }
})
