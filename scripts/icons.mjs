// Draws the Betterflow icon (navy tile, three slanted bars) and the one-colour
// badge for the phone's status bar as PNGs, with no image libraries. Run: node scripts/icons.mjs
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const NAVY = [15, 27, 45], WHITE = [255, 255, 255], GREEN = [23, 184, 144], BLUE = [91, 140, 255]

function crc32(buf) {
  let c, crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function png(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

// shapes in a 0..1 unit square; later shapes paint over earlier ones
// kind: 'tile' (rounded), 'full' (edge to edge, the phone cuts the shape) or 'badge' (bars only)
function shapes(kind) {
  const s = kind === 'full' ? 0.78 : 1 // content scale
  const o = (1 - s) / 2
  const R = (x, y, w, h, r, col) => ({ x: o + x * s, y: o + y * s, w: w * s, h: h * s, r: r * s, col })
  const bars = (a, b, c) => [R(0.352, 0.195, 0.496, 0.16, 0.08, a), R(0.252, 0.42, 0.496, 0.16, 0.08, b), R(0.152, 0.645, 0.496, 0.16, 0.08, c)]
  if (kind === 'badge') return bars(WHITE, WHITE, WHITE)
  return [{ x: 0, y: 0, w: 1, h: 1, r: kind === 'full' ? 0 : 0.23, col: NAVY }, ...bars(WHITE, GREEN, BLUE)]
}
function inside(px, py, sh) {
  const { x, y, w, h, r } = sh
  if (px < x || px > x + w || py < y || py > y + h) return false
  const cx = Math.min(Math.max(px, x + r), x + w - r), cy = Math.min(Math.max(py, y + r), y + h - r)
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r + 1e-12
}
function render(size, kind) {
  const buf = Buffer.alloc(size * size * 4), list = shapes(kind), ss = 4
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const px = (x + (sx + 0.5) / ss) / size, py = (y + (sy + 0.5) / ss) / size
      let col = null
      for (const sh of list) if (inside(px, py, sh)) col = sh.col
      if (col) { r += col[0]; g += col[1]; b += col[2]; a += 255 }
    }
    const n = ss * ss, i = (y * size + x) * 4
    const alpha = a / n
    buf[i] = alpha ? Math.round(r / (a / 255)) : 0
    buf[i + 1] = alpha ? Math.round(g / (a / 255)) : 0
    buf[i + 2] = alpha ? Math.round(b / (a / 255)) : 0
    buf[i + 3] = Math.round(alpha)
  }
  return png(size, buf)
}
writeFileSync('public/icon-192.png', render(192, 'tile'))
writeFileSync('public/icon-512.png', render(512, 'tile'))
writeFileSync('public/icon-maskable-512.png', render(512, 'full'))
writeFileSync('public/apple-touch-icon.png', render(180, 'full'))
writeFileSync('public/badge-96.png', render(96, 'badge'))
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="23" fill="#0F1B2D"/><rect x="35.2" y="19.5" width="49.6" height="16" rx="8" fill="#FFFFFF"/><rect x="25.2" y="42" width="49.6" height="16" rx="8" fill="#17B890"/><rect x="15.2" y="64.5" width="49.6" height="16" rx="8" fill="#5B8CFF"/></svg>`
writeFileSync('public/favicon.svg', svg)
console.log('icons written')
