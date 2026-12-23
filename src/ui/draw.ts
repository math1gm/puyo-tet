export const FONT = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif'

/** 둥근 사각형 경로 */
export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'center',
  weight = 'bold',
): void {
  ctx.font = `${weight} ${size}px ${FONT}`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(s, x, y)
}

export type IconKind = 'left' | 'right' | 'down' | 'drop' | 'rotL' | 'rotR' | 'sound' | 'mute'

export function drawIcon(ctx: CanvasRenderingContext2D, k: IconKind, cx: number, cy: number, s: number, color: string): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = s * 0.13
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (k === 'left' || k === 'right' || k === 'down') {
    ctx.rotate(k === 'left' ? Math.PI : k === 'down' ? Math.PI / 2 : 0)
    ctx.beginPath()
    ctx.moveTo(-s * 0.4, 0)
    ctx.lineTo(s * 0.4, 0)
    ctx.moveTo(s * 0.05, -s * 0.35)
    ctx.lineTo(s * 0.4, 0)
    ctx.lineTo(s * 0.05, s * 0.35)
    ctx.stroke()
  } else if (k === 'drop') {
    for (const off of [-0.3, 0.1]) {
      ctx.beginPath()
      ctx.moveTo(-s * 0.35, off * s)
      ctx.lineTo(0, (off + 0.33) * s)
      ctx.lineTo(s * 0.35, off * s)
      ctx.stroke()
    }
  } else if (k === 'rotL' || k === 'rotR') {
    if (k === 'rotL') ctx.scale(-1, 1)
    const r = s * 0.36
    const a0 = -Math.PI * 0.85
    const a1 = Math.PI * 0.5
    ctx.beginPath()
    ctx.arc(0, 0, r, a0, a1)
    ctx.stroke()
    const ex = Math.cos(a1) * r
    const ey = Math.sin(a1) * r
    const tx = -Math.sin(a1)
    const ty = Math.cos(a1)
    const nx = -ty
    const ny = tx
    ctx.beginPath()
    ctx.moveTo(ex + tx * s * 0.22, ey + ty * s * 0.22)
    ctx.lineTo(ex + nx * s * 0.2, ey + ny * s * 0.2)
    ctx.lineTo(ex - nx * s * 0.2, ey - ny * s * 0.2)
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.beginPath()
    ctx.moveTo(-s * 0.4, -s * 0.15)
    ctx.lineTo(-s * 0.2, -s * 0.15)
    ctx.lineTo(s * 0.05, -s * 0.38)
    ctx.lineTo(s * 0.05, s * 0.38)
    ctx.lineTo(-s * 0.2, s * 0.15)
    ctx.lineTo(-s * 0.4, s * 0.15)
    ctx.closePath()
    ctx.fill()
    if (k === 'sound') {
      for (const rad of [0.22, 0.42]) {
        ctx.beginPath()
        ctx.arc(s * 0.05, 0, s * rad, -0.8, 0.8)
        ctx.stroke()
      }
    } else {
      ctx.beginPath()
      ctx.moveTo(s * 0.2, -s * 0.2)
      ctx.lineTo(s * 0.5, s * 0.2)
      ctx.moveTo(s * 0.5, -s * 0.2)
      ctx.lineTo(s * 0.2, s * 0.2)
      ctx.stroke()
    }
  }
  ctx.restore()
}

/** 선택 카드에 쓰는 종목 그림 */
export function drawKindIcon(ctx: CanvasRenderingContext2D, kind: 'puyo' | 'tetris', cx: number, cy: number, s: number): void {
  if (kind === 'puyo') {
    const r = s * 0.24
    for (const [dy, fill, stroke] of [
      [-r * 0.95, '#ef4444', '#b91c1c'],
      [r * 0.95, '#3b82f6', '#1d4ed8'],
    ] as const) {
      ctx.beginPath()
      ctx.arc(cx, cy + dy, r, 0, Math.PI * 2)
      ctx.fillStyle = fill
      ctx.fill()
      ctx.strokeStyle = stroke
      ctx.lineWidth = s * 0.04
      ctx.stroke()
    }
  } else {
    const u = s * 0.2
    ctx.fillStyle = '#a855f7'
    for (const [x, y] of [[-1.5, -1], [-0.5, -1], [0.5, -1], [-0.5, 0]] as const) {
      ctx.fillRect(cx + x * u * 1.05 - u * 0.5 + u * 0.5, cy + y * u * 1.05 - u * 0.2, u, u)
    }
  }
}
