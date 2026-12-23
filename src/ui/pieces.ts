import { OJAMA } from '../engine/puyo'
import { GARBAGE_CELL, pieceCells } from '../engine/tetris'
import { circle, rr, star, vgrad } from './draw'
import type { Ctx, Sprites } from './draw'

interface Tone {
  hi: string
  mid: string
  lo: string
  edge: string
}

/** 젤리: 1 하트, 2 클로버, 3 물방울, 4 별 — 색과 무늬를 함께 써서 색각 이상이 있어도 구별된다 */
const JELLY: Tone[] = [
  { hi: '', mid: '', lo: '', edge: '' },
  { hi: '#ff9fae', mid: '#ff4466', lo: '#cf1444', edge: '#6b0628' },
  { hi: '#b9f77c', mid: '#4fcf3a', lo: '#1c8f34', edge: '#0a4a24' },
  { hi: '#8fd6ff', mid: '#2f8dff', lo: '#1551d6', edge: '#0a226e' },
  { hi: '#fff39a', mid: '#ffc81f', lo: '#ee8a00', edge: '#7a3a00' },
]
export const JELLY_GLOW = ['', '#ff5c7c', '#7bea55', '#4aa8ff', '#ffd84a']

const BLOCK: Tone[] = [
  { hi: '', mid: '', lo: '', edge: '' },
  { hi: '#a5f6ff', mid: '#25cdee', lo: '#078fbd', edge: '#04506e' },
  { hi: '#fff3a0', mid: '#ffcb26', lo: '#e08f00', edge: '#7c4a00' },
  { hi: '#e3b0ff', mid: '#a94bf0', lo: '#6d1fbd', edge: '#380a6b' },
  { hi: '#bdf98a', mid: '#4fcb3f', lo: '#1e8c35', edge: '#0b4a20' },
  { hi: '#ffaaa3', mid: '#f7433f', lo: '#b8162b', edge: '#5f0718' },
  { hi: '#9dbcff', mid: '#3a6df5', lo: '#1a3fbd', edge: '#0b1d68' },
  { hi: '#ffd09a', mid: '#ff8a24', lo: '#cf5200', edge: '#6e2700' },
  { hi: '#c9cede', mid: '#8a90a8', lo: '#5a6079', edge: '#2c3044' },
]
export const BLOCK_GLOW = ['', '#4be4ff', '#ffd84a', '#c47bff', '#7bea55', '#ff6a62', '#6b95ff', '#ffa14d', '#c9cede']

function emblem(c: Ctx, k: number, x: number, y: number, s: number): void {
  c.beginPath()
  if (k === 1) {
    c.moveTo(x, y + s * 0.85)
    c.bezierCurveTo(x - s * 1.5, y - s * 0.15, x - s * 0.7, y - s * 1.15, x, y - s * 0.35)
    c.bezierCurveTo(x + s * 0.7, y - s * 1.15, x + s * 1.5, y - s * 0.15, x, y + s * 0.85)
  } else if (k === 2) {
    for (const [dx, dy] of [[0, -0.48], [-0.5, 0.18], [0.5, 0.18]]) {
      c.moveTo(x + dx * s + s * 0.46, y + dy * s)
      c.arc(x + dx * s, y + dy * s, s * 0.46, 0, Math.PI * 2)
    }
    c.moveTo(x - s * 0.1, y)
    c.lineTo(x + s * 0.1, y)
    c.lineTo(x + s * 0.24, y + s * 0.95)
    c.lineTo(x - s * 0.24, y + s * 0.95)
    c.closePath()
  } else if (k === 3) {
    c.moveTo(x, y - s * 1.05)
    c.bezierCurveTo(x + s * 0.35, y - s * 0.4, x + s * 0.8, y, x + s * 0.68, y + s * 0.4)
    c.arc(x, y + s * 0.3, s * 0.69, 0.15, Math.PI - 0.15)
    c.bezierCurveTo(x - s * 0.8, y, x - s * 0.35, y - s * 0.4, x, y - s * 1.05)
  } else star(c, x, y + s * 0.05, s * 1.02, 0.52)
  c.fill()
}

/** mask: 이어진 방향 1=위 2=오른쪽 4=아래 8=왼쪽 */
export function drawJelly(c: Ctx, sp: Sprites, k: number, x: number, y: number, cell: number, mask = 0): void {
  sp.draw(c, `j${k}|${mask}|${cell}`, x, y, cell, cell, (g) => {
    const m = cell / 2
    if (k === OJAMA) {
      // 방해: 단단한 돌사탕
      star(g, m, m, cell * 0.47, 0.88, 8, 0.2)
      g.fillStyle = '#343a52'
      g.fill()
      star(g, m, m, cell * 0.42, 0.88, 8, 0.2)
      g.fillStyle = vgrad(g, 0, cell, '#e4e8f4', '#9aa2ba', '#636b86')
      g.fill()
      g.strokeStyle = '#4a5170'
      g.lineWidth = cell * 0.07
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(m - cell * 0.13, m - cell * 0.13)
      g.lineTo(m + cell * 0.13, m + cell * 0.13)
      g.moveTo(m + cell * 0.13, m - cell * 0.13)
      g.lineTo(m - cell * 0.13, m + cell * 0.13)
      g.stroke()
      return
    }
    const t = JELLY[k]
    const shape = (inset: number) => {
      const r = cell * 0.31
      rr(g, inset, inset, cell - inset * 2, cell - inset * 2, r)
      const q = cell * 0.17 + inset
      if (mask & 1) g.rect(q, -2, cell - q * 2, m)
      if (mask & 4) g.rect(q, m, cell - q * 2, m + 2)
      if (mask & 8) g.rect(-2, q, m, cell - q * 2)
      if (mask & 2) g.rect(m, q, m + 2, cell - q * 2)
    }
    shape(cell * 0.025)
    g.fillStyle = t.edge
    g.fill()
    shape(cell * 0.075)
    g.fillStyle = vgrad(g, 0, cell, t.hi, t.mid, t.mid, t.lo)
    g.fill()
    // 젤리 속 빛
    const glow = g.createRadialGradient(m, cell * 0.78, 0, m, cell * 0.78, cell * 0.42)
    glow.addColorStop(0, 'rgba(255,255,255,0.42)')
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = glow
    g.fill()
    g.fillStyle = t.edge
    g.globalAlpha = 0.5
    emblem(g, k, m, m + cell * 0.06, cell * 0.215)
    g.globalAlpha = 1
    g.fillStyle = '#ffffff'
    emblem(g, k, m, m + cell * 0.03, cell * 0.2)
    // 윗면 광택
    rr(g, cell * 0.2, cell * 0.115, cell * 0.6, cell * 0.16, cell * 0.09)
    g.fillStyle = 'rgba(255,255,255,0.62)'
    g.fill()
  })
}

export function drawBlock(c: Ctx, sp: Sprites, k: number, x: number, y: number, cell: number): void {
  sp.draw(c, `b${k}|${cell}`, x, y, cell, cell, (g) => {
    const t = BLOCK[k]
    g.fillStyle = t.edge
    rr(g, 0, 0, cell, cell, cell * 0.16)
    g.fill()
    const i = cell * 0.05
    rr(g, i, i, cell - i * 2, cell - i * 2, cell * 0.13)
    g.fillStyle = vgrad(g, 0, cell, t.hi, t.mid, t.lo)
    g.fill()
    const q = cell * 0.2
    rr(g, q, q, cell - q * 2, cell - q * 2, cell * 0.1)
    g.fillStyle = vgrad(g, q, cell - q, t.mid, t.hi)
    g.fill()
    if (k === GARBAGE_CELL) {
      g.fillStyle = t.lo
      circle(g, cell / 2, cell / 2, cell * 0.12)
      g.fill()
    }
    g.fillStyle = 'rgba(255,255,255,0.75)'
    rr(g, cell * 0.12, cell * 0.1, cell * 0.5, cell * 0.08, cell * 0.04)
    g.fill()
    circle(g, cell * 0.77, cell * 0.14, cell * 0.045)
    g.fill()
  })
}

/** 가운데 정렬로 블록 한 조각을 그린다 */
export function drawPiece(c: Ctx, sp: Sprites, t: number, cx: number, cy: number, cell: number): void {
  const cells = pieceCells(t, 0)
  const xs = cells.map((p) => p[0])
  const ys = cells.map((p) => p[1])
  const x0 = Math.min(...xs)
  const y0 = Math.min(...ys)
  const w = Math.max(...xs) - x0 + 1
  const h = Math.max(...ys) - y0 + 1
  for (const [x, y] of cells) drawBlock(c, sp, t, cx + (x - x0 - w / 2) * cell, cy + (y - y0 - h / 2) * cell, cell)
}
