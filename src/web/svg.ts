import { svgSize } from '../core/svg.ts'

/** An SVG as a PNG. As an image, a browser runs no scripts in it and loads nothing from elsewhere. */
export async function svgToPng(text: string): Promise<{ png: string; w: number; h: number }> {
  if (text.length > 5e6) throw new Error('That SVG is over 5 MB. Export it as a PNG instead.')
  if (!/<svg[^>]*\sxmlns\s*=/i.test(text)) text = text.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')
  const d = new DOMParser().parseFromString(text, 'image/svg+xml'), s = d.documentElement
  if (d.querySelector('parsererror') || s.localName !== 'svg') throw new Error('That SVG could not be read')
  const { w, h, viewBox, bitmap: [W, H] } = svgSize(s.getAttribute('width'), s.getAttribute('height'), s.getAttribute('viewBox'))
  s.setAttribute('width', `${W}`); s.setAttribute('height', `${H}`); s.setAttribute('viewBox', viewBox)
  // currentColor means a color chosen where it is used. That is ImageColor3, which multiplies, so it starts white.
  if (!s.getAttribute('color')) s.setAttribute('color', '#ffffff')
  const i = new Image(); i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(d))}`
  await i.decode().catch(() => { throw new Error('That SVG could not be drawn') })
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d')!.drawImage(i, 0, 0, W, H)
  return { png: c.toDataURL('image/png').split(',')[1]!, w, h }
}
