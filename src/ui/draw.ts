import fontUrl from '../assets/jua.woff2?url'

export const FONT = '"JuaGame","Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif'
export type Ctx = CanvasRenderingContext2D

/** 게임 글꼴을 불러온다. 실패해도 기본 글꼴로 계속 진행한다. */
export async function loadFont(): Promise<void> {
  try {
    const f = new FontFace('JuaGame', `url(${fontUrl})`)
    document.fonts.add(await f.load())
  } catch {
    /* 기본 글꼴 사용 */
  }
}

/** 둥근 사각형 경로 */
export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath()
  c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2))
}

export function circle(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
}

export function vgrad(c: Ctx, y0: number, y1: number, ...stops: string[]): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1)
  stops.forEach((s, i) => g.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), s))
  return g
}

export function star(c: Ctx, x: number, y: number, r: number, inner = 0.48, points = 5, rot = -Math.PI / 2): void {
  c.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i * Math.PI) / points
    const q = i % 2 ? r * inner : r
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q)
  }
  c.closePath()
}

/**
 * 그려 둔 그림을 재사용하는 저장소. 학교 PC에서도 부드럽게 돌도록
 * 광택·그림자·글자 테두리처럼 무거운 그림은 한 번만 그린다.
 */
export class Sprites {
  private map = new Map<string, HTMLCanvasElement>()
  private res = 1

  reset(res: number): void {
    this.res = res
    this.map.clear()
  }

  get(key: string, w: number, h: number, paint: (c: Ctx) => void): HTMLCanvasElement {
    const old = this.map.get(key)
    if (old) return old
    if (this.map.size > 500) this.map.clear()
    const cv = document.createElement('canvas')
    cv.width = Math.max(1, Math.ceil(w * this.res))
    cv.height = Math.max(1, Math.ceil(h * this.res))
    const c = cv.getContext('2d')!
    c.scale(cv.width / w, cv.height / h)
    paint(c)
    this.map.set(key, cv)
    return cv
  }

  draw(c: Ctx, key: string, x: number, y: number, w: number, h: number, paint: (c: Ctx) => void): void {
    c.drawImage(this.get(key, w, h, paint), x, y, w, h)
  }
}

export interface LabelStyle {
  fill: string | [string, string]
  /** 안쪽 테두리 */
  stroke?: string
  sw?: number
  /** 바깥 테두리 */
  outer?: string
  ow?: number
}

const measure = document.createElement('canvas').getContext('2d')!

export function textWidth(s: string, size: number): number {
  measure.font = `${size}px ${FONT}`
  return measure.measureText(s).width
}

/** 테두리가 있는 게임 글자. y는 글자의 가운데. */
export function label(
  c: Ctx,
  sp: Sprites,
  s: string,
  x: number,
  y: number,
  size: number,
  st: LabelStyle,
  align: 'left' | 'center' | 'right' = 'center',
): void {
  const sw = st.stroke ? (st.sw ?? size * 0.12) : 0
  const ow = st.outer ? (st.ow ?? size * 0.1) : 0
  const pad = Math.ceil(sw + ow + 4)
  const tw = textWidth(s, size)
  const w = tw + pad * 2
  const h = size * 1.3 + pad * 2
  const key = `t|${s}|${size}|${st.fill}|${st.stroke}|${sw}|${st.outer}|${ow}`
  const ox = align === 'center' ? w / 2 : align === 'right' ? w - pad : pad
  sp.draw(c, key, x - ox, y - h / 2, w, h, (g) => {
    g.font = `${size}px ${FONT}`
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    const ty = h / 2 + size * 0.04
    if (st.outer) {
      g.strokeStyle = st.outer
      g.lineWidth = (sw + ow) * 2
      g.strokeText(s, pad, ty)
    }
    if (st.stroke) {
      g.strokeStyle = st.stroke
      g.lineWidth = sw * 2
      g.strokeText(s, pad, ty)
    }
    g.fillStyle = typeof st.fill === 'string' ? st.fill : vgrad(g, ty - size * 0.45, ty + size * 0.45, st.fill[0], st.fill[1])
    g.fillText(s, pad, ty)
  })
}

export type IconKind = 'left' | 'right' | 'down' | 'drop' | 'rotL' | 'rotR' | 'sound' | 'mute'

export function drawIcon(ctx: Ctx, k: IconKind, cx: number, cy: number, s: number, color: string): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = s * 0.17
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
    ctx.beginPath()
    for (const off of [-0.42, -0.08]) {
      ctx.moveTo(-s * 0.32, off * s)
      ctx.lineTo(0, (off + 0.3) * s)
      ctx.lineTo(s * 0.32, off * s)
    }
    ctx.moveTo(-s * 0.36, s * 0.44)
    ctx.lineTo(s * 0.36, s * 0.44)
    ctx.stroke()
  } else if (k === 'rotL' || k === 'rotR') {
    if (k === 'rotL') ctx.scale(-1, 1)
    const r = s * 0.36
    ctx.beginPath()
    ctx.arc(0, 0, r, Math.PI * 0.75, Math.PI * 2.05)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(r - s * 0.24, s * 0.04)
    ctx.lineTo(r + s * 0.24, s * 0.04)
    ctx.lineTo(r, s * 0.34)
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.lineWidth = s * 0.12
    ctx.beginPath()
    ctx.moveTo(-s * 0.4, -s * 0.15)
    ctx.lineTo(-s * 0.2, -s * 0.15)
    ctx.lineTo(s * 0.05, -s * 0.38)
    ctx.lineTo(s * 0.05, s * 0.38)
    ctx.lineTo(-s * 0.2, s * 0.15)
    ctx.lineTo(-s * 0.4, s * 0.15)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    if (k === 'sound') {
      ctx.arc(s * 0.08, 0, s * 0.2, -0.8, 0.8)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(s * 0.08, 0, s * 0.4, -0.8, 0.8)
    } else {
      ctx.moveTo(s * 0.2, -s * 0.17)
      ctx.lineTo(s * 0.5, s * 0.17)
      ctx.moveTo(s * 0.5, -s * 0.17)
      ctx.lineTo(s * 0.2, s * 0.17)
    }
    ctx.stroke()
  }
  ctx.restore()
}
