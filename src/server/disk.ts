// Files that something else may write too, such as Git when a teammate's work is pulled.

import { statSync } from 'node:fs'

/** Another one for each time a file is written, by whom ever; empty if it is not there. */
export const stamp = (path: string) => { const s = statSync(path, { throwIfNoEntry: false }); return s ? `${s.ino} ${s.mtimeMs} ${s.size}` : '' }
export const conflicted = (text: string) => /^(<{7}|>{7}) /m.test(text)
/** Why a file cannot be read, to say to the person. */
export const trouble = (name: string, text: string) => conflicted(text) ? `${name} has a merge conflict. Solve it in Git first: nothing is written to it until then.` : `${name} was changed on disk and cannot be read any more. Nothing is written to it until it can.`
