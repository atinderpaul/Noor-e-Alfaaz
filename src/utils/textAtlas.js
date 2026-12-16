// Writes every line once into a stack of one-channel textures (a texture array).
// One channel instead of four, and several layers instead of one tall image, is what makes
// room for hundreds of lines, also on phones that only allow 4096 px textures.
// The browser's own text shaper does the work, so Devanagari conjuncts render correctly.
import * as THREE from 'three'
import { STACK } from './fonts'

export function buildAtlas(list, { small = false } = {}) {
  const CELL = small ? 64 : 96 // row height (px)
  const PAD = CELL / 8
  const W = small ? 2048 : 4096
  const ROWS = Math.floor(2048 / CELL)
  const H = ROWS * CELL
  const strip = document.createElement('canvas')
  strip.width = W
  strip.height = CELL
  const ctx = strip.getContext('2d', { willReadFrequently: true })
  const fit = (text) => {
    let px = CELL * 0.656
    let m
    for (let i = 0; i < 6; i++) {
      ctx.font = `600 ${px}px ${STACK}`
      m = ctx.measureText(text)
      const ink = Math.max((m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / (CELL - PAD * 1.5), (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / (W - PAD * 2 - 2))
      if (ink <= 1) break
      px /= ink
    }
    return { px, m, w: Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + PAD * 2 }
  }

  // pack the widest first, each into the fullest row that still has room
  const rows = []
  const placed = list.map((e, i) => ({ i, text: e.text, ...fit(e.text) })).sort((a, b) => b.w - a.w)
  for (const p of placed) {
    let best = null
    for (const r of rows) if (r.used + p.w <= W && (!best || r.used > best.used)) best = r
    if (!best) rows.push((best = { used: 0, items: [] }))
    p.x = best.used
    best.used += p.w
    best.items.push(p)
  }

  const layers = Math.ceil(rows.length / ROWS)
  const data = new Uint8Array(W * H * layers)
  const entries = list.map((e, id) => ({ ...e, id }))
  rows.forEach((row, r) => {
    const layer = Math.floor(r / ROWS), y = (r % ROWS) * CELL
    ctx.clearRect(0, 0, W, CELL)
    ctx.fillStyle = '#fff'
    for (const p of row.items) {
      ctx.font = `600 ${p.px}px ${STACK}`
      ctx.fillText(p.text, p.x + PAD + p.m.actualBoundingBoxLeft, CELL / 2 + (p.m.actualBoundingBoxAscent - p.m.actualBoundingBoxDescent) / 2)
      // (u0, vBottom, u1, vTop); the layer is carried in u as whole steps of 2
      entries[p.i].aspect = p.w / CELL
      entries[p.i].uv = [p.x / W + layer * 2, (y + CELL) / H, (p.x + p.w) / W + layer * 2, y / H]
    }
    const px = ctx.getImageData(0, 0, W, CELL).data
    const at = (layer * H + y) * W
    for (let i = 0, n = W * CELL; i < n; i++) data[at + i] = px[i * 4 + 3]
  })

  const texture = new THREE.DataArrayTexture(data, W, H, layers)
  texture.format = THREE.RedFormat
  texture.type = THREE.UnsignedByteType
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = small ? 4 : 8
  texture.needsUpdate = true
  return { texture, entries, size: [W, H], layers }
}
