// Screens to try a design on: Studio's own list, with the safe areas it gives them, held sideways (scripts/learn.ts, spike/insets.ts).
import type { Insets } from './layout.ts'
export interface Device { id: string; name: string; kind: 'Phone' | 'Tablet' | 'Computer' | 'Console'; w: number; h: number; land: Insets; port?: Insets }
const none: Insets = { left: 0, top: 0, right: 0, bottom: 0 }
export const DEVICES: Device[] = [
  { id: 'iphone_16_pro', name: 'iPhone 16 Pro', kind: 'Phone', w: 874, h: 402, land: { ...none, left: 62, right: 62 }, port: { ...none, top: 62, bottom: 34 } },
  { id: 'iphone_16_pro_max', name: 'iPhone 16 Pro Max', kind: 'Phone', w: 956, h: 440, land: { ...none, left: 62, right: 62 }, port: { ...none, top: 62, bottom: 34 } },
  { id: 'iphone_7', name: 'iPhone 7', kind: 'Phone', w: 667, h: 375, land: none, port: none },
  { id: 'samsung_galaxy_a16', name: 'Galaxy A16', kind: 'Phone', w: 780, h: 360, land: { left: 47, right: 47, top: 0, bottom: 21 }, port: { ...none, top: 47, bottom: 34 } },
  { id: 'ipad_10th_generation', name: 'iPad (10th gen)', kind: 'Tablet', w: 1180, h: 820, land: none, port: none },
  { id: 'ipad_pro_M5_13in', name: 'iPad Pro 13"', kind: 'Tablet', w: 1376, h: 1032, land: none, port: none },
  { id: 'average_windows', name: 'Laptop', kind: 'Computer', w: 1366, h: 768, land: none },
  { id: 'hd_1080', name: 'Desktop 1080p', kind: 'Computer', w: 1920, h: 1080, land: none },
  { id: 'xbox', name: 'Console', kind: 'Console', w: 1920, h: 1080, land: none },
]
export const DEVICE = Object.fromEntries(DEVICES.map(d => [d.id, d]))
