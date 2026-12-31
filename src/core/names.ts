// "Project/File", or just "File" for one in no project.

export const projectOf = (name: string): string | null => { const i = name.indexOf('/'); return i < 0 ? null : name.slice(0, i) }
export const leafOf = (name: string): string => name.slice(name.indexOf('/') + 1)
export const joined = (project: string | null, leaf: string): string => project === null ? leaf : `${project}/${leaf}`
