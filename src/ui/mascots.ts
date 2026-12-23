import { circle, rr, vgrad } from './draw'
import type { Ctx } from './draw'

export type Mood = 'idle' | 'happy' | 'worry' | 'lose'

/** 이 게임을 위해 새로 만든 응원 캐릭터: 0 = 솜사탕 양 '솜이', 1 = 큐브 로봇 '큐빅' */
export function drawMascot(c: Ctx, who: 0 | 1, x: number, y: number, scale: number, mood: Mood, now: number): void {
  c.save()
  const bounce = mood === 'happy' ? Math.abs(Math.sin(now / 130)) * 16 : mood === 'lose' ? -12 : Math.sin(now / 520 + who * 2) * 3
  const tilt = mood === 'happy' ? Math.sin(now / 130) * 0.05 : mood === 'worry' ? Math.sin(now / 45) * 0.012 : 0
  c.translate(x, y - bounce * scale)
  c.rotate(tilt)
  c.scale(scale, scale)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  if (who === 0) sheep(c, mood, now)
  else robot(c, mood, now)
  c.restore()
}

function puffs(c: Ctx, list: [number, number, number][], fill: string | CanvasGradient, edge: string, lw: number): void {
  c.fillStyle = edge
  for (const [x, y, r] of list) {
    circle(c, x, y, r + lw)
    c.fill()
  }
  c.fillStyle = fill
  for (const [x, y, r] of list) {
    circle(c, x, y, r)
    c.fill()
  }
}

function face(c: Ctx, mood: Mood, ex: number, ey: number, ink: string, now: number): void {
  const blink = mood === 'idle' && now % 3400 < 130
  c.strokeStyle = ink
  c.lineWidth = 5.5
  for (const s of [-1, 1]) {
    c.beginPath()
    if (mood === 'happy') c.arc(s * ex, ey + 5, 11, Math.PI * 1.1, Math.PI * 1.9)
    else if (mood === 'lose') {
      c.moveTo(s * (ex + 9), ey - 9)
      c.lineTo(s * (ex - 8), ey)
      c.lineTo(s * (ex + 9), ey + 9)
    } else if (blink) {
      c.moveTo(s * ex - 9, ey)
      c.lineTo(s * ex + 9, ey)
    } else {
      c.ellipse(s * ex, ey, 9.5, mood === 'worry' ? 10 : 13, 0, 0, Math.PI * 2)
      c.fillStyle = ink
      c.fill()
      c.fillStyle = '#fff'
      circle(c, s * ex + 3, ey - 5, 4.2)
      c.fill()
      circle(c, s * ex - 3, ey + 5, 2.2)
      c.fill()
      continue
    }
    c.stroke()
  }
}

function sheep(c: Ctx, mood: Mood, now: number): void {
  const edge = '#7c1446'
  const wool = vgrad(c, -190, 0, '#ffc4d6', '#ff83a8', '#f0578a')
  // 팔
  const up = mood === 'happy'
  for (const s of [-1, 1]) {
    c.save()
    c.translate(s * 56, -34)
    c.rotate(s * (up ? 0.55 : mood === 'worry' ? 0.1 : 2.4))
    rr(c, -12, -62, 24, 68, 12)
    c.fillStyle = '#fff0e0'
    c.strokeStyle = edge
    c.lineWidth = 5
    c.fill()
    c.stroke()
    rr(c, -13, -64, 26, 20, 9)
    c.fillStyle = '#7a3b57'
    c.fill()
    c.restore()
  }
  puffs(c, [[-40, -20, 26], [0, -14, 34], [40, -20, 26]], wool, edge, 5)
  // 귀
  for (const s of [-1, 1]) {
    c.save()
    c.translate(s * 78, -92)
    c.rotate(s * (mood === 'lose' ? 0.9 : 0.35))
    c.beginPath()
    c.ellipse(0, 0, 25, 14, 0, 0, Math.PI * 2)
    c.fillStyle = '#fff0e0'
    c.strokeStyle = edge
    c.lineWidth = 5
    c.fill()
    c.stroke()
    c.beginPath()
    c.ellipse(s * 2, 1, 14, 6.5, 0, 0, Math.PI * 2)
    c.fillStyle = '#ff9ab8'
    c.fill()
    c.restore()
  }
  const curls: [number, number, number][] = []
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.92 + (i / 8) * 1.16)
    curls.push([Math.cos(a) * 52, -98 + Math.sin(a) * 52, 25])
  }
  puffs(c, curls, wool, edge, 5)
  c.beginPath()
  c.ellipse(0, -84, 54, 47, 0, 0, Math.PI * 2)
  c.fillStyle = vgrad(c, -130, -40, '#fffaf0', '#ffe4cf')
  c.strokeStyle = edge
  c.lineWidth = 5
  c.fill()
  c.stroke()
  puffs(c, [[-30, -124, 18], [30, -124, 18], [0, -130, 23]], wool, edge, 4)
  puffs(c, [[-30, -124, 18], [30, -124, 18], [0, -130, 23]], wool, 'rgba(0,0,0,0)', 0)
  c.fillStyle = 'rgba(255,255,255,0.65)'
  for (const [x, y, r] of [[-36, -142, 7], [4, -140, 8], [42, -132, 6]]) {
    circle(c, x, y, r)
    c.fill()
  }
  // 노란 리본
  c.fillStyle = '#ffd23f'
  c.strokeStyle = '#8a4b00'
  c.lineWidth = 4
  for (const s of [-1, 1]) {
    c.beginPath()
    c.moveTo(46, -146)
    c.lineTo(46 + s * 25, -162)
    c.lineTo(46 + s * 25, -132)
    c.closePath()
    c.fill()
    c.stroke()
  }
  circle(c, 46, -146, 8)
  c.fill()
  c.stroke()
  c.fillStyle = 'rgba(255,110,140,0.55)'
  for (const s of [-1, 1]) {
    c.beginPath()
    c.ellipse(s * 36, -68, 10, 6.5, 0, 0, Math.PI * 2)
    c.fill()
  }
  face(c, mood, 22, -86, '#4a1238', now)
  mouth(c, mood, 0, -65, '#4a1238')
  if (mood === 'worry') sweat(c, 50, -112, now)
}

function mouth(c: Ctx, mood: Mood, x: number, y: number, ink: string): void {
  c.strokeStyle = ink
  c.lineWidth = 4.5
  c.beginPath()
  if (mood === 'happy') {
    c.moveTo(x - 13, y - 3)
    c.quadraticCurveTo(x, y + 28, x + 13, y - 3)
    c.closePath()
    c.fillStyle = '#e8375f'
    c.fill()
  } else if (mood === 'idle') {
    c.arc(x - 6, y - 3, 6, 0.1, Math.PI - 0.1)
    c.moveTo(x + 12, y - 2)
    c.arc(x + 6, y - 3, 6, 0.1, Math.PI - 0.1)
  } else if (mood === 'worry') {
    c.moveTo(x - 12, y + 3)
    c.quadraticCurveTo(x - 6, y - 5, x, y + 3)
    c.quadraticCurveTo(x + 6, y + 9, x + 12, y + 1)
  } else c.arc(x, y + 9, 9, Math.PI * 1.1, Math.PI * 1.9)
  c.stroke()
}

function sweat(c: Ctx, x: number, y: number, now: number): void {
  const d = ((now % 900) / 900) * 14
  c.beginPath()
  c.moveTo(x, y - 14 + d)
  c.quadraticCurveTo(x + 11, y + 4 + d, x, y + 8 + d)
  c.quadraticCurveTo(x - 11, y + 4 + d, x, y - 14 + d)
  c.fillStyle = '#9be4ff'
  c.strokeStyle = '#1c6fb0'
  c.lineWidth = 3
  c.fill()
  c.stroke()
}

function robot(c: Ctx, mood: Mood, now: number): void {
  const edge = '#0c2466'
  const shell = vgrad(c, -160, 0, '#a8e2ff', '#4aa6ff', '#1f62dd')
  c.strokeStyle = edge
  c.lineWidth = 5
  for (const s of [-1, 1]) {
    c.save()
    c.translate(s * 54, -34)
    c.rotate(s * (mood === 'happy' ? 0.6 : mood === 'worry' ? 0.1 : 2.4))
    rr(c, -9, -46, 18, 50, 8)
    c.fillStyle = '#d7e4ff'
    c.fill()
    c.stroke()
    circle(c, 0, -54, 16)
    c.fillStyle = '#ffd23f'
    c.fill()
    c.stroke()
    c.restore()
  }
  rr(c, -46, -50, 92, 70, 20)
  c.fillStyle = shell
  c.fill()
  c.stroke()
  c.fillStyle = '#ffd23f'
  for (const [i, col] of ['#ff5c8a', '#ffd23f', '#7bea55'].entries()) {
    circle(c, -20 + i * 20, -22, 7)
    c.fillStyle = col
    c.fill()
  }
  // 안테나
  c.lineWidth = 7
  c.beginPath()
  c.moveTo(0, -146)
  c.quadraticCurveTo(4, -160, mood === 'lose' ? 26 : 4, mood === 'lose' ? -158 : -172)
  c.stroke()
  const bx = mood === 'lose' ? 28 : 4
  const by = mood === 'lose' ? -154 : -176
  c.lineWidth = 5
  circle(c, bx, by, 13)
  c.fillStyle = mood === 'worry' ? (Math.sin(now / 160) > 0 ? '#ff5252' : '#ffb0b0') : mood === 'lose' ? '#8a90a8' : '#ffd23f'
  c.fill()
  c.stroke()
  c.fillStyle = 'rgba(255,255,255,0.8)'
  circle(c, bx - 4, by - 4, 3.6)
  c.fill()
  // 귀 볼트
  for (const s of [-1, 1]) {
    rr(c, s > 0 ? 64 : -84, -110, 20, 38, 8)
    c.fillStyle = '#ffd23f'
    c.fill()
    c.stroke()
  }
  rr(c, -72, -148, 144, 108, 30)
  c.fillStyle = shell
  c.fill()
  c.stroke()
  rr(c, -56, -142, 82, 9, 5)
  c.fillStyle = 'rgba(255,255,255,0.75)'
  c.fill()
  rr(c, -56, -128, 112, 76, 20)
  c.fillStyle = vgrad(c, -128, -52, '#101a4d', '#1b2b78')
  c.fill()
  c.stroke()
  const ink = mood === 'lose' ? '#8fa3d6' : '#6ff6ff'
  c.fillStyle = 'rgba(255,120,170,0.6)'
  for (const s of [-1, 1]) {
    c.beginPath()
    c.ellipse(s * 41, -76, 8, 5, 0, 0, Math.PI * 2)
    c.fill()
  }
  face(c, mood, 26, -96, ink, now)
  mouth(c, mood, 0, -73, ink)
  if (mood === 'worry') sweat(c, 62, -132, now)
}
