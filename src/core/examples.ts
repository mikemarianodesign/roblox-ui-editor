// The finished designs a new person can start from. They have images of their own, so they are files: see examples/.
// The ones in starters.ts are made of plain instances, and need nothing on Roblox.

export interface Example { name: string; about: string; /** The button that shows what it is about. */ press: string }
export const EXAMPLES: Example[] = [
  { name: 'Loadout', about: 'Sci-fi gear, in tabs', press: 'LoadoutGui/Root/Slots/Jetpack' },
  { name: 'Quest complete', about: 'A fantasy window with rewards', press: 'HUD/Finish' },
  { name: 'Pets', about: 'Cards and a detail panel', press: 'HUD/PetsButton' },
]
