// Studio's picture against ours: how much is clearly different, and both one above the other. Studio's is a JPEG, so a little is noise.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const H = Math.floor(1920 * 540 / 999)
const raw = (f: string) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `scale=1920:${H}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 })
for (const n of Object.keys(JSON.parse(readFileSync('spike/out/studio.json', 'utf8')).scenes)) {
  const a = raw(`spike/out/${n}.studio.jpeg`), b = raw(`spike/out/${n}.web.png`)
  let far = 0, sum = 0
  for (let i = 0; i < a.length; i += 3) { const d = Math.max(Math.abs(a[i]! - b[i]!), Math.abs(a[i + 1]! - b[i + 1]!), Math.abs(a[i + 2]! - b[i + 2]!)); sum += d; if (d > 40) far++ }
  console.log(`${n}: ${(300 * far / a.length).toFixed(2)}% of pixels clearly different, mean ${(3 * sum / a.length).toFixed(2)}/255`)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `spike/out/${n}.studio.jpeg`, '-i', `spike/out/${n}.web.png`, '-filter_complex', `[0]scale=1920:${H}[a];[1]scale=1920:${H}[b];[a][b]vstack`, '-update', '1', `spike/out/${n}.both.png`])
}
