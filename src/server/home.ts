// Folders of the person's own. The editor was called Roblox UI Web first: a folder from then is still used where it is.

import { existsSync } from 'node:fs'
import { join } from 'node:path'

export const home = (base: string, name: string, before: string) => { const now = join(base, name), old = join(base, before); return !existsSync(now) && existsSync(old) ? old : now }
