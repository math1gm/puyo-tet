import { OJAMA, P_COLORS } from './puyo'
import { pieceCells } from './tetris'
import { GARBAGE_RATE, KIND_LABEL } from './types'
import type { Board, PuyoView, TetrisView } from './types'

export const CANVAS_W = 420
export const CANVAS_H = 680
const HEAD = 40
const BW = 320
const BH = 640
const PANEL_W = 90

const TETRIS_COLORS = ['', '#22d3ee', '#facc15', '#a855f7', '#22c55e', '#ef4444', '#3b82f6', '#f97316', '#6b7280']
const PUYO_COLORS = ['', '#ef4444', '#22c55e', '#3b82f6', '#facc15']
const PUYO_DARK = ['', '#b91c1c', '#15803d', '#1d4ed8', '#a16207']

/** 색이 비슷해 보여도 구별되도록 뿌요마다 모양 표시를 넣는다 */
function drawMark(ctx: CanvasRenderingContext2D, c: number, cx: number, cy: number, r: number): void {
  ctx.save()
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.beginPath()
  const s = r * 0.42
  if (c === 1) ctx.arc(cx, cy, s * 0.9, 0, Math.PI * 2)
  else if (c === 2) {
    ctx.moveTo(cx, cy - s)
    ctx.lineTo(cx + s, cy + s * 0.8)
    ctx.lineTo(cx - s, cy + s * 0.8)
    ctx.closePath()
  } else if (c === 3) ctx.rect(cx - s * 0.8, cy - s * 0.8, s * 1.6, s * 1.6)
  else {
    ctx.moveTo(cx, cy - s * 1.1)
    ctx.lineTo(cx + s, cy)
    ctx.lineTo(cx, cy + s * 1.1)
    ctx.lineTo(cx - s, cy)
    ctx.closePath()
  }
  ctx.fill()
  ctx.restore()
}

function drawPuyo(ctx: CanvasRenderingContext2D, c: number, cx: number, cy: number, cell: number, flashOn = false): void {
  const r = cell * 0.46
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  if (c === OJAMA) {
    ctx.fillStyle = '#cbd5e1'
    ctx.fill()
    ctx.strokeStyle = '#94a3b8'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.fillStyle = 'rgba(100,116,139,0.55)'
    ctx.beginPath()
    ctx.arc(cx, cy, r * 0.35, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  ctx.fillStyle = flashOn ? '#ffffff' : PUYO_COLORS[c]
  ctx.fill()
  ctx.strokeStyle = PUYO_DARK[c]
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.beginPath()
  ctx.ellipse(cx - r * 0.32, cy - r * 0.4, r * 0.3, r * 0.18, -0.6, 0, Math.PI * 2)
  ctx.fill()
  if (!flashOn) drawMark(ctx, c, cx, cy + r * 0.12, r)
}

function drawTetrisView(ctx: CanvasRenderingContext2D, v: TetrisView, bx: number, by: number, nx: number): void {
  const cell = BW / 10
  ctx.strokeStyle = 'rgba(148,163,184,0.12)'
  ctx.lineWidth = 1
  for (let x = 1; x < 10; x++) {
    ctx.beginPath()
    ctx.moveTo(bx + x * cell, by)
    ctx.lineTo(bx + x * cell, by + BH)
    ctx.stroke()
  }
  for (let y = 1; y < 20; y++) {
    ctx.beginPath()
    ctx.moveTo(bx, by + y * cell)
    ctx.lineTo(bx + BW, by + y * cell)
    ctx.stroke()
  }
  const block = (x: number, y: number, c: number, alpha = 1) => {
    ctx.globalAlpha = alpha
    ctx.fillStyle = TETRIS_COLORS[c]
    ctx.fillRect(bx + x * cell + 1, by + y * cell + 1, cell - 2, cell - 2)
    ctx.fillStyle = 'rgba(255,255,255,0.25)'
    ctx.fillRect(bx + x * cell + 1, by + y * cell + 1, cell - 2, 5)
    ctx.globalAlpha = 1
  }
  for (let y = 0; y < v.grid.length; y++) {
    for (let x = 0; x < 10; x++) if (v.grid[y][x]) block(x, y, v.grid[y][x])
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'
  ctx.lineWidth = 2
  for (const g of v.ghost) ctx.strokeRect(bx + g.x * cell + 3, by + g.y * cell + 3, cell - 6, cell - 6)
  for (const a of v.active) block(a.x, a.y, a.c)

  // 다음 블록
  ctx.fillStyle = '#e2e8f0'
  ctx.font = 'bold 18px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('다음', nx + PANEL_W / 2, by + 16)
  v.next.forEach((t, i) => {
    const cells = pieceCells(t, 0)
    const xs = cells.map((c) => c[0])
    const ys = cells.map((c) => c[1])
    const minX = Math.min(...xs)
    const minY = Math.min(...ys)
    const w = Math.max(...xs) - minX + 1
    const h = Math.max(...ys) - minY + 1
    const s = 18
    const ox = nx + (PANEL_W - w * s) / 2
    const oy = by + 44 + i * 70 + (50 - h * s) / 2
    ctx.fillStyle = TETRIS_COLORS[t]
    for (const [cx, cy] of cells) ctx.fillRect(ox + (cx - minX) * s, oy + (cy - minY) * s, s - 2, s - 2)
  })
}

function drawPuyoView(ctx: CanvasRenderingContext2D, v: PuyoView, bx: number, by: number, nx: number, now: number): void {
  const cell = BW / 6
  const flashOn = Math.floor(now / 90) % 2 === 0
  // 연결 표시
  const link = (x1: number, y1: number, x2: number, y2: number, c: number) => {
    ctx.fillStyle = PUYO_COLORS[c]
    const cx1 = bx + (x1 + 0.5) * cell
    const cy1 = by + (y1 + 0.5) * cell
    const cx2 = bx + (x2 + 0.5) * cell
    const cy2 = by + (y2 + 0.5) * cell
    const t = cell * 0.36
    ctx.fillRect(Math.min(cx1, cx2) - (y1 === y2 ? 0 : t), Math.min(cy1, cy2) - (x1 === x2 ? 0 : t), Math.abs(cx2 - cx1) + (y1 === y2 ? 0 : t * 2), Math.abs(cy2 - cy1) + (x1 === x2 ? 0 : t * 2))
  }
  for (let y = 0; y < v.grid.length; y++) {
    for (let x = 0; x < 6; x++) {
      const c = v.grid[y][x]
      if (c < 1 || c > P_COLORS || v.flash[y]?.[x]) continue
      if (x < 5 && v.grid[y][x + 1] === c && !v.flash[y]?.[x + 1]) link(x, y, x + 1, y, c)
      if (y < v.grid.length - 1 && v.grid[y + 1][x] === c && !v.flash[y + 1]?.[x]) link(x, y, x, y + 1, c)
    }
  }
  for (let y = 0; y < v.grid.length; y++) {
    for (let x = 0; x < 6; x++) {
      const c = v.grid[y][x]
      if (c) drawPuyo(ctx, c, bx + (x + 0.5) * cell, by + (y + 0.5) * cell, cell, !!v.flash[y]?.[x] && flashOn)
    }
  }
  if (v.active.length === 2) {
    const [a, b] = v.active
    if (a.y >= 0 && b.y >= 0) link(a.x, a.y, b.x, b.y, a.c === b.c ? a.c : 0)
    for (const p of v.active) if (p.y >= 0) drawPuyo(ctx, p.c, bx + (p.x + 0.5) * cell, by + (p.y + 0.5) * cell, cell)
  }
  // 위험 표시(세 번째 칸 맨 위)
  ctx.strokeStyle = 'rgba(248,113,113,0.8)'
  ctx.lineWidth = 4
  const mx = bx + 2.5 * cell
  const my = by + 0.5 * cell
  ctx.beginPath()
  ctx.moveTo(mx - 10, my - 10)
  ctx.lineTo(mx + 10, my + 10)
  ctx.moveTo(mx + 10, my - 10)
  ctx.lineTo(mx - 10, my + 10)
  ctx.stroke()

  ctx.fillStyle = '#e2e8f0'
  ctx.font = 'bold 18px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('다음', nx + PANEL_W / 2, by + 16)
  v.next.forEach(([a, c], i) => {
    const cx = nx + PANEL_W / 2
    const y0 = by + 70 + i * 100
    drawPuyo(ctx, c, cx, y0, 40)
    drawPuyo(ctx, a, cx, y0 + 40, 40)
  })
}

export function drawBoard(ctx: CanvasRenderingContext2D, b: Board, side: 'left' | 'right', now: number): void {
  const bx = side === 'left' ? 0 : CANVAS_W - BW
  const nx = side === 'left' ? BW + 10 : 0
  const by = HEAD

  // 머리글: 종목 이름, 들어올 방해
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(bx, 0, BW, HEAD - 4)
  ctx.font = 'bold 24px system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#f1f5f9'
  ctx.fillText(KIND_LABEL[b.kind], bx + 10, (HEAD - 4) / 2)
  const incoming = b.kind === 'tetris' ? Math.floor(b.pending / GARBAGE_RATE) : b.pending
  if (incoming > 0) {
    ctx.textAlign = 'right'
    ctx.fillStyle = '#f87171'
    ctx.fillText(`방해 +${incoming}${b.kind === 'tetris' ? '줄' : '개'}`, bx + BW - 10, (HEAD - 4) / 2)
  }

  ctx.fillStyle = '#0b1220'
  ctx.fillRect(bx, by, BW, BH)

  const v = b.view()
  if (v.kind === 'tetris') drawTetrisView(ctx, v, bx, by, nx)
  else drawPuyoView(ctx, v, bx, by, nx, now)

  ctx.strokeStyle = '#475569'
  ctx.lineWidth = 4
  ctx.strokeRect(bx - 2, by - 2, BW + 4, BH + 4)

  if (b.popup) {
    const alpha = Math.min(1, b.popup.ttl / 400)
    ctx.globalAlpha = alpha
    ctx.font = 'bold 44px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.lineWidth = 8
    ctx.strokeStyle = '#0f172a'
    ctx.strokeText(b.popup.text, bx + BW / 2, by + 140)
    ctx.fillStyle = '#fde047'
    ctx.fillText(b.popup.text, bx + BW / 2, by + 140)
    ctx.globalAlpha = 1
  }

  if (b.dead) {
    ctx.fillStyle = 'rgba(15,23,42,0.72)'
    ctx.fillRect(bx, by, BW, BH)
    ctx.fillStyle = '#f87171'
    ctx.font = 'bold 64px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('탈락', bx + BW / 2, by + BH / 2)
  }
}

export function clearBoard(ctx: CanvasRenderingContext2D): void {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
}
