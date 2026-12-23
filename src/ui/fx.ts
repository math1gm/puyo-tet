import { circle, star } from './draw'
import type { Ctx, Sprites } from './draw'

interface Part {
  x: number
  y: number
  vx: number
  vy: number
  g: number
  t: number
  max: number
  size: number
  kind: 'glow' | 'star' | 'paper'
  color: string
  rot: number
  vr: number
}

interface Orb {
  x0: number
  y0: number
  x1: number
  y1: number
  t: number
  max: number
  size: number
  color: string
  done: () => void
}

const MAX_PARTS = 420
const PAPER = ['#ff5c8a', '#ffd23f', '#46c8ff', '#7bea55', '#c47bff']

/** 반짝이·별·색종이·공격 구슬 */
export class Fx {
  private parts: Part[] = []
  private orbs: Orb[] = []

  clear(): void {
    this.parts = []
    this.orbs = []
  }

  private add(p: Part): void {
    if (this.parts.length < MAX_PARTS) this.parts.push(p)
  }

  burst(x: number, y: number, color: string, n: number, speed = 320): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const v = speed * (0.3 + Math.random() * 0.8)
      this.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - speed * 0.25,
        g: 700,
        t: 0,
        max: 380 + Math.random() * 380,
        size: 10 + Math.random() * 16,
        kind: i % 3 === 0 ? 'star' : 'glow',
        color,
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 10,
      })
    }
  }

  confetti(w: number, n: number): void {
    for (let i = 0; i < n; i++)
      this.add({
        x: Math.random() * w,
        y: -30,
        vx: (Math.random() - 0.5) * 120,
        vy: 160 + Math.random() * 220,
        g: 40,
        t: 0,
        max: 5200,
        size: 13 + Math.random() * 13,
        kind: 'paper',
        color: PAPER[Math.floor(Math.random() * PAPER.length)],
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 9,
      })
  }

  orb(x0: number, y0: number, x1: number, y1: number, size: number, color: string, done: () => void): void {
    this.orbs.push({ x0, y0, x1, y1, t: 0, max: 460, size, color, done })
  }

  glow(c: Ctx, sp: Sprites, x: number, y: number, r: number, color: string): void {
    sp.draw(c, `glow|${color}|${Math.round(r / 12)}`, x - r, y - r, r * 2, r * 2, (g) => {
      const grd = g.createRadialGradient(r, r, 0, r, r, r)
      grd.addColorStop(0, '#ffffff')
      grd.addColorStop(0.25, color)
      grd.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = grd
      g.fillRect(0, 0, r * 2, r * 2)
    })
  }

  update(dt: number): void {
    const s = dt / 1000
    for (const p of this.parts) {
      p.t += dt
      p.vy += p.g * s
      p.x += p.vx * s
      p.y += p.vy * s
      p.rot += p.vr * s
    }
    this.parts = this.parts.filter((p) => p.t < p.max && p.y < 1140)
    for (const o of this.orbs) {
      o.t += dt
      const [x, y] = this.orbPos(o)
      this.add({ x, y, vx: 0, vy: 0, g: 0, t: 0, max: 260, size: o.size * 0.7, kind: 'glow', color: o.color, rot: 0, vr: 0 })
    }
    const done = this.orbs.filter((o) => o.t >= o.max)
    this.orbs = this.orbs.filter((o) => o.t < o.max)
    done.forEach((o) => o.done())
  }

  private orbPos(o: Orb): [number, number] {
    const k = Math.min(1, o.t / o.max)
    const e = k * k * (3 - 2 * k)
    return [o.x0 + (o.x1 - o.x0) * e, o.y0 + (o.y1 - o.y0) * e - Math.sin(k * Math.PI) * 150]
  }

  draw(c: Ctx, sp: Sprites): void {
    c.save()
    for (const p of this.parts) {
      const k = 1 - p.t / p.max
      if (p.kind === 'glow') {
        c.globalCompositeOperation = 'lighter'
        c.globalAlpha = k
        this.glow(c, sp, p.x, p.y, 24, p.color)
        c.globalCompositeOperation = 'source-over'
        continue
      }
      c.save()
      c.globalAlpha = Math.min(1, k * 2)
      c.translate(p.x, p.y)
      c.rotate(p.rot)
      c.fillStyle = p.color
      if (p.kind === 'star') {
        star(c, 0, 0, p.size * (0.5 + k * 0.5))
        c.fill()
        c.strokeStyle = '#fff'
        c.lineWidth = 2
        c.stroke()
      } else {
        c.scale(1, Math.cos(p.t / 130 + p.rot))
        c.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66)
      }
      c.restore()
    }
    for (const o of this.orbs) {
      const [x, y] = this.orbPos(o)
      c.globalCompositeOperation = 'lighter'
      this.glow(c, sp, x, y, o.size * 1.6, o.color)
      c.globalCompositeOperation = 'source-over'
      c.fillStyle = '#fff'
      circle(c, x, y, o.size * 0.35)
      c.fill()
    }
    c.restore()
  }
}
