import { mulberry32 } from '../engine/rng'
import { circle, rr, star, vgrad } from './draw'
import type { Ctx } from './draw'

const VW = 1920
const VH = 1080

/** 밤 축제 무대 배경. 화면 크기가 바뀔 때 한 번만 그린다. */
export function paintBackground(c: Ctx): void {
  const rnd = mulberry32(77)
  c.fillStyle = vgrad(c, 0, 760, '#140a4a', '#3a1690', '#8a2bb0', '#ff6fa8')
  c.fillRect(0, 0, VW, VH)
  // 별
  for (let i = 0; i < 170; i++) {
    const y = rnd() * 520
    c.globalAlpha = (1 - y / 560) * (0.35 + rnd() * 0.65)
    c.fillStyle = rnd() < 0.2 ? '#ffe9a8' : '#ffffff'
    circle(c, rnd() * VW, y, 0.8 + rnd() * 2)
    c.fill()
  }
  c.globalAlpha = 1
  firework(c, 210, 150, 130, '#ffd84a', 18)
  firework(c, 1745, 130, 120, '#6ff0ff', 16)
  firework(c, 960, 90, 170, '#ff8cc0', 22)
  firework(c, 60, 330, 80, '#9dff9a', 14)
  // 구름
  for (const [x, y, s, a] of [[180, 610, 1.5, 0.3], [1700, 590, 1.7, 0.3], [960, 560, 2.2, 0.22]]) {
    c.fillStyle = `rgba(255,205,235,${a})`
    c.beginPath()
    for (const [dx, dy, r] of [[-90, 10, 45], [-40, -20, 60], [30, -30, 72], [95, 5, 50]]) {
      c.moveTo(x + dx * s + r * s, y + dy * s)
      c.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2)
    }
    c.fill()
  }
  wheel(c, 200, 560, 265)
  tent(c, 1700, 860, 1.25)
  tent(c, 1430, 870, 0.8)
  stage(c)
  // 관객 불빛
  for (let i = 0; i < 260; i++) {
    c.globalAlpha = 0.25 + rnd() * 0.5
    c.fillStyle = ['#ffd84a', '#ff7bb0', '#7be9ff', '#c69bff', '#ffffff'][Math.floor(rnd() * 5)]
    circle(c, rnd() * VW, 835 + rnd() * 60, 3 + rnd() * 6)
    c.fill()
  }
  c.globalAlpha = 1
  // 언덕
  hill(c, 900, 60, 0.0042, 0.4, '#1f9a86', '#0c4c66')
  hill(c, 955, 46, 0.0056, 2.2, '#35c274', '#0f6a5b')
  hill(c, 1010, 30, 0.0075, 4.1, '#7be05f', '#1a8a5a')
  // 바닥 장식 사탕
  const candy: [number, number, number, string, string][] = [
    [70, 985, 62, '#ff9ac0', '#e0307a'],
    [185, 1035, 46, '#ffe98a', '#f09a10'],
    [1840, 990, 66, '#8fdcff', '#2471e6'],
    [1720, 1040, 44, '#c9a2ff', '#7331d6'],
    [330, 1050, 34, '#a8f77e', '#2ba33e'],
    [1590, 1054, 32, '#ffb489', '#f05a1a'],
  ]
  for (const [x, y, r, hi, lo] of candy) {
    rr(c, x - r, y - r, r * 2, r * 2, r * 0.62)
    c.fillStyle = vgrad(c, y - r, y + r, hi, lo)
    c.fill()
    c.strokeStyle = 'rgba(20,8,60,0.45)'
    c.lineWidth = 4
    c.stroke()
    rr(c, x - r * 0.6, y - r * 0.78, r * 1.05, r * 0.28, r * 0.14)
    c.fillStyle = 'rgba(255,255,255,0.65)'
    c.fill()
  }
  bulbs(c, -20, 70, 700, 30, 95)
  bulbs(c, 1220, 30, 1940, 70, 95)
  const v = c.createRadialGradient(VW / 2, 540, 500, VW / 2, 540, 1200)
  v.addColorStop(0, 'rgba(10,2,40,0)')
  v.addColorStop(1, 'rgba(10,2,40,0.5)')
  c.fillStyle = v
  c.fillRect(0, 0, VW, VH)
}

function firework(c: Ctx, x: number, y: number, r: number, color: string, n: number): void {
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const q = i % 2 ? r : r * 0.72
    const ex = x + Math.cos(a) * q
    const ey = y + Math.sin(a) * q + q * 0.08
    const g = c.createLinearGradient(x, y, ex, ey)
    g.addColorStop(0.2, 'rgba(255,255,255,0)')
    g.addColorStop(1, color)
    c.strokeStyle = g
    c.globalAlpha = 0.7
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(ex, ey)
    c.stroke()
    c.fillStyle = '#fff'
    circle(c, ex, ey, 3.4)
    c.fill()
  }
  c.restore()
}

function wheel(c: Ctx, x: number, y: number, r: number): void {
  c.save()
  c.strokeStyle = '#5b2aa8'
  c.lineWidth = 16
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x - 130, 930)
  c.moveTo(x, y)
  c.lineTo(x + 130, 930)
  c.stroke()
  c.lineWidth = 9
  c.strokeStyle = '#ff9ed2'
  circle(c, x, y, r)
  c.stroke()
  c.lineWidth = 4
  c.strokeStyle = '#c779ff'
  circle(c, x, y, r * 0.82)
  c.stroke()
  const cols = ['#ff5c8a', '#ffd23f', '#46c8ff', '#7bea55']
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13
    const px = x + Math.cos(a) * r
    const py = y + Math.sin(a) * r
    c.strokeStyle = 'rgba(255,190,240,0.75)'
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(px, py)
    c.stroke()
    rr(c, px - 21, py - 4, 42, 38, 13)
    c.fillStyle = cols[i % 4]
    c.fill()
    c.fillStyle = '#fff6c9'
    rr(c, px - 13, py + 4, 26, 14, 5)
    c.fill()
  }
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2
    c.fillStyle = '#fff2b0'
    circle(c, x + Math.cos(a) * r, y + Math.sin(a) * r, 4)
    c.fill()
  }
  c.fillStyle = '#ffd23f'
  star(c, x, y, 40)
  c.fill()
  c.restore()
}

function tent(c: Ctx, x: number, y: number, s: number): void {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  const n = 8
  for (let i = 0; i < n; i++) {
    const a = -150 + (i * 300) / n
    const b = -150 + ((i + 1) * 300) / n
    c.fillStyle = i % 2 ? '#fff3e2' : '#ff4f86'
    c.beginPath()
    c.moveTo(a * 0.86, 20)
    c.lineTo(a, -120)
    c.lineTo(b, -120)
    c.lineTo(b * 0.86, 20)
    c.fill()
    c.fillStyle = i % 2 ? '#ffe0ee' : '#ff6f9c'
    c.beginPath()
    c.moveTo(0, -260)
    c.quadraticCurveTo(a * 0.4, -160, a * 1.12, -120)
    c.lineTo(b * 1.12, -120)
    c.quadraticCurveTo(b * 0.4, -160, 0, -260)
    c.fill()
    c.beginPath()
    c.arc(((a + b) / 2) * 1.12, -120, 21, 0, Math.PI)
    c.fill()
  }
  c.fillStyle = '#ffd23f'
  c.beginPath()
  c.moveTo(0, -300)
  c.lineTo(48, -284)
  c.lineTo(0, -268)
  c.fill()
  c.fillRect(-3, -300, 6, 44)
  c.restore()
}

/** 가운데 큰 무대와 전광판 */
function stage(c: Ctx): void {
  const x = VW / 2
  c.fillStyle = vgrad(c, 200, 900, '#6a35c9', '#2a1470')
  c.beginPath()
  c.moveTo(x - 330, 900)
  c.lineTo(x - 330, 420)
  c.quadraticCurveTo(x - 320, 190, x, 180)
  c.quadraticCurveTo(x + 320, 190, x + 330, 420)
  c.lineTo(x + 330, 900)
  c.fill()
  c.strokeStyle = '#ffc94a'
  c.lineWidth = 12
  c.stroke()
  for (let i = 0; i <= 26; i++) {
    const a = Math.PI + (i / 26) * Math.PI
    c.fillStyle = '#fff6c9'
    circle(c, x + Math.cos(a) * 326, 430 + Math.sin(a) * 246, 5)
    c.fill()
  }
  const g = c.createRadialGradient(x, 600, 20, x, 600, 330)
  g.addColorStop(0, '#ffb8e6')
  g.addColorStop(0.5, '#a653e8')
  g.addColorStop(1, 'rgba(60,20,140,0)')
  c.fillStyle = g
  c.fillRect(x - 320, 280, 640, 600)
}

function hill(c: Ctx, y: number, amp: number, f: number, ph: number, top: string, bottom: string): void {
  c.fillStyle = vgrad(c, y - amp, VH, top, bottom)
  c.beginPath()
  c.moveTo(0, VH)
  for (let x = 0; x <= VW; x += 20) c.lineTo(x, y + Math.sin(x * f + ph) * amp)
  c.lineTo(VW, VH)
  c.fill()
}

function bulbs(c: Ctx, x0: number, y0: number, x1: number, y1: number, sag: number): void {
  const at = (t: number): [number, number] => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag]
  c.strokeStyle = '#2a1060'
  c.lineWidth = 4
  c.beginPath()
  for (let i = 0; i <= 30; i++) c.lineTo(...at(i / 30))
  c.stroke()
  const cols = ['#ffd84a', '#ff7bb0', '#7be9ff', '#9dff9a']
  for (let i = 1; i < 13; i++) {
    const [x, y] = at(i / 13)
    const g = c.createRadialGradient(x, y + 12, 0, x, y + 12, 34)
    g.addColorStop(0, cols[i % 4])
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.globalAlpha = 0.55
    c.fillStyle = g
    c.fillRect(x - 34, y - 22, 68, 68)
    c.globalAlpha = 1
    c.fillStyle = cols[i % 4]
    circle(c, x, y + 12, 9)
    c.fill()
    c.fillStyle = '#fff'
    circle(c, x - 2.5, y + 9, 3)
    c.fill()
  }
}
