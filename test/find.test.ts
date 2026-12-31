import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { connector, contentFolder, type Computer } from '../src/server/find.ts'

test('Studio is found on Windows and on a Mac', t => {
  const home = mkdtempSync(join(tmpdir(), 'rbxui-find-')); t.after(() => rmSync(home, { recursive: true, force: true }))
  const local = join(home, 'Local'), all = join(local, 'Roblox', 'Versions'), pc: Computer = { platform: 'win32', home, env: { LOCALAPPDATA: local }, apps: join(home, 'none') }
  assert.equal(contentFolder(pc), null); assert.equal(connector(pc), null)
  const version = (name: string, fonts: boolean, studio: boolean, age: number) => {
    const d = join(all, name); mkdirSync(join(d, 'content', ...(fonts ? ['fonts', 'families'] : [])), { recursive: true })
    if (studio) writeFileSync(join(d, 'RobloxStudioBeta.exe'), ''); const at = Date.now() / 1000 - age; utimesSync(d, at, at); return d
  }
  version('version-player', true, false, 1); const old = version('version-old', true, true, 900), now = version('version-now', true, true, 60); version('version-emptied', false, true, 5)
  assert.equal(contentFolder(pc), join(now, 'content'), 'the newest Studio with fonts, not the player or what an update left')
  rmSync(now, { recursive: true }); assert.equal(contentFolder(pc), join(old, 'content'))
  writeFileSync(join(local, 'Roblox', 'mcp.bat'), ''); assert.deepEqual(connector(pc), { command: 'cmd.exe', args: ['/c', join(local, 'Roblox', 'mcp.bat')] })
  writeFileSync(join(old, 'StudioMCP.exe'), ''); assert.deepEqual(connector(pc), { command: join(old, 'StudioMCP.exe'), args: [] })

  const app = join(home, 'Applications', 'RobloxStudio.app', 'Contents'), mac: Computer = { platform: 'darwin', home, env: {}, apps: join(home, 'none') }
  assert.equal(contentFolder(mac), null); mkdirSync(join(app, 'Resources', 'content', 'fonts', 'families'), { recursive: true }); mkdirSync(join(app, 'MacOS')); writeFileSync(join(app, 'MacOS', 'StudioMCP'), '')
  assert.equal(contentFolder(mac), join(app, 'Resources', 'content')); assert.deepEqual(connector(mac), { command: join(app, 'MacOS', 'StudioMCP'), args: [] })
  assert.equal(contentFolder({ ...mac, platform: 'linux' }), null)
})
