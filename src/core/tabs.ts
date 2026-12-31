// The files that are open in the editor, in order. Kept apart from the page so it can be tested.

/** Next to the one that was in front, as a browser does. */
export function added(all: string[], name: string, after: string): string[] { if (!name || all.includes(name)) return all; const i = all.indexOf(after); return i < 0 ? [...all, name] : [...all.slice(0, i + 1), name, ...all.slice(i + 1)] }
/** What is in front once this one is closed: the one that takes its place, or the last. Empty when none is left. */
export function without(all: string[], name: string): { all: string[]; next: string } { const i = all.indexOf(name), left = all.filter(n => n !== name); return { all: left, next: left[Math.min(Math.max(i, 0), left.length - 1)] ?? '' } }
/** One name, or with a slash at the end all of a project. */
export function moved(all: string[], from: string, to: string): string[] { return [...new Set(all.map(n => n === from ? to : from.endsWith('/') && n.startsWith(from) ? to + n.slice(from.length) : n))] }
export function placed(all: string[], name: string, at: number): string[] { const i = all.indexOf(name); if (i < 0) return all; const left = all.filter(n => n !== name); left.splice(at > i ? at - 1 : at, 0, name); return left }
