// The finished designs a new person can start from. They have images of their own, so they are files: see examples/.
// The ones in starters.ts are made of plain instances, and need nothing on Roblox.

export interface Example { name: string; about: string; /** The button that shows what it is about. */ press: string; /** What to do first in Play mode. */ hint: string }
export const EXAMPLES: Example[] = [
  { name: 'Loadout', about: 'Sci-fi gear, in tabs', press: 'LoadoutGui/Root/Slots/Jetpack', hint: 'Press another item in the row at the bottom' },
  { name: 'Quest complete', about: 'A fantasy window with rewards', press: 'HUD/Finish', hint: 'Press Finish quest' },
  { name: 'Pets', about: 'Cards and a detail panel', press: 'HUD/PetsButton', hint: 'Press the Pets button to open the window, then pick a pet' },
]
