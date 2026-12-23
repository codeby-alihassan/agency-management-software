// Draws the app icon (a ledger page: ink ground, khata-red margin rule, three
// ruled entries) as PNGs, with no image libraries. Run: node scripts/icons.mjs
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const INK = [19, 26, 43], RED = [176, 36, 58], PAPER = [245, 246, 248], GREEN = [23, 119, 90]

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
function shapes(maskable) {
  const s = maskable ? 0.72 : 1 // content scale
  const o = (1 - s) / 2
  const R = (x, y, w, h, r, col) => ({ x: o + x * s, y: o + y * s, w: w * s, h: h * s, r: r * s, col })
  const list = []
  list.push(maskable ? { x: 0, y: 0, w: 1, h: 1, r: 0, col: INK } : { x: 0, y: 0, w: 1, h: 1, r: 0.22, col: INK })
  list.push(R(0.30, 0.18, 0.045, 0.64, 0.02, RED))
  list.push(R(0.40, 0.30, 0.36, 0.06, 0.03, PAPER))
  list.push(R(0.40, 0.47, 0.26, 0.06, 0.03, PAPER))
  list.push(R(0.40, 0.64, 0.31, 0.06, 0.03, GREEN))
  return list
}
function inside(px, py, sh) {
  const { x, y, w, h, r } = sh
  if (px < x || px > x + w || py < y || py > y + h) return false
  const cx = Math.min(Math.max(px, x + r), x + w - r), cy = Math.min(Math.max(py, y + r), y + h - r)
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r + 1e-12
}
function render(size, maskable) {
  const buf = Buffer.alloc(size * size * 4), list = shapes(maskable), ss = 4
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
writeFileSync('public/icon-192.png', render(192, false))
writeFileSync('public/icon-512.png', render(512, false))
writeFileSync('public/icon-maskable-512.png', render(512, true))
writeFileSync('public/apple-touch-icon.png', render(180, true))
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#131A2B"/><rect x="30" y="18" width="4.5" height="64" rx="2" fill="#B0243A"/><rect x="40" y="30" width="36" height="6" rx="3" fill="#F5F6F8"/><rect x="40" y="47" width="26" height="6" rx="3" fill="#F5F6F8"/><rect x="40" y="64" width="31" height="6" rx="3" fill="#17775A"/></svg>`
writeFileSync('public/favicon.svg', svg)
console.log('icons written')
