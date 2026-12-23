import type { Play } from '../engine/match'
import { GARBAGE_RATE } from '../engine/types'
import type { Board, FxEvent, PuyoView, TetrisView } from '../engine/types'
import { circle, label, rr, vgrad } from './draw'
import type { Ctx, Sprites } from './draw'
import type { Fx } from './fx'
import type { Mood } from './mascots'
import { BLOCK_GLOW, drawBlock, drawJelly, drawPiece, JELLY_GLOW } from './pieces'

export const BW = 360
export const BH = 720
export const BY = 212
export const BX = [400, 1160]
/** '다음' 칸 위치 */
export const NX = [788, 1034]
export const NW = 98

/** 선수 색: 왼쪽 분홍, 오른쪽 파랑 */
export const SIDE = [
  { hi: '#ffb3cb', mid: '#ff5c8a', lo: '#d81f5e', edge: '#6d0a35', glow: '#ff7ba6' },
  { hi: '#a9deff', mid: '#3d9dff', lo: '#1a5fdc', edge: '#0a2668', glow: '#5cb6ff' },
] as const

const POP_STYLES = [
  { fill: ['#ffffff', '#ffe46b'] as [string, string], stroke: '#e0560f', outer: '#ffffff' },
  { fill: ['#fff9b0', '#ffb01f'] as [string, string], stroke: '#d3214f', outer: '#ffffff' },
  { fill: ['#ffffff', '#ff9ae0'] as [string, string], stroke: '#8a1fd6', outer: '#fff27a' },
]

function fxGlow(c: Ctx, sp: Sprites, x: number, y: number, r: number): void {
  sp.draw(c, 'popglow', x - r, y - r, r * 2, r * 2, (g) => {
    const q = g.createRadialGradient(r, r, 0, r, r, r)
    q.addColorStop(0, 'rgba(255,250,220,1)')
    q.addColorStop(1, 'rgba(255,220,120,0)')
    g.fillStyle = q
    g.fillRect(0, 0, r * 2, r * 2)
  })
}

/** 한 선수 보드의 그림과 연출 상태 */
export class BoardView {
  private falls = new Map<string, { from: number; to: number; t: number }>()
  private squash = new Map<string, number>()
  private flashes: { x: number; y: number; w: number; h: number; t: number; max: number }[] = []
  private trails: { x: number; y: number; h: number; t: number }[] = []
  private rise = 0
  private shake = 0
  private happy = 0
  private shown = 0
  private p: 0 | 1

  constructor(p: 0 | 1) {
    this.p = p
  }

  reset(): void {
    this.falls.clear()
    this.squash.clear()
    this.flashes = []
    this.trails = []
    this.rise = this.shake = this.happy = this.shown = 0
  }

  cheer(ms: number): void {
    this.happy = Math.max(this.happy, ms)
  }

  hitBy(amount: number): void {
    this.shake = Math.min(320, 160 + amount * 12)
  }

  private consume(b: Board, fx: Fx, play: Play): void {
    const cell = b.kind === 'puyo' ? 60 : 36
    const px = (x: number) => BX[this.p] + (x + 0.5) * cell
    const py = (y: number) => BY + (y + 0.5) * cell
    for (const e of b.events as FxEvent[]) {
      if (e.t === 'lock') {
        for (const q of e.cells) this.squash.set(`${q.x},${q.y}`, 0)
        play(b.kind === 'puyo' ? 'lockJelly' : 'lockBlock', 1, this.p)
      } else if (e.t === 'move') play(e.dir, 1, this.p)
      else if (e.t === 'rotate') play(e.dir, 1, this.p)
      else if (e.t === 'soft') play('soft', 1, this.p)
      else if (e.t === 'merge') play('merge', e.n, this.p)
      else if (e.t === 'sweep') play('sweep', 1, this.p, 0.05)
      else if (e.t === 'drop') {
        play('drop', 1, this.p)
        for (const x of new Set(e.cells.map((q) => q.x))) {
          const top = Math.min(...e.cells.filter((q) => q.x === x).map((q) => q.y))
          const h = Math.min(top, e.dist) * cell
          if (h > 0) this.trails.push({ x: x * cell, y: top * cell - h, h, t: 0 })
        }
      } else if (e.t === 'fall') {
        for (const q of e.cells) this.falls.set(`${q.x},${q.to}`, { from: q.from, to: q.to, t: 0 })
        // 화면에서 바닥에 닿는 순간에 맞춘다
        play('land', 1, this.p, 0.14)
      } else if (e.t === 'clear') {
        for (const r of e.rows) {
          this.flashes.push({ x: 0, y: r.y * cell, w: BW, h: cell, t: 0, max: 420 })
          r.colors.forEach((c, x) => fx.burst(px(x), py(r.y), BLOCK_GLOW[c], e.rows.length >= 3 ? 4 : 2, 260 + e.rows.length * 50))
        }
        this.cheer(700 + e.rows.length * 300)
        if (e.rows.length >= 4) play('sweep', 1, this.p)
        else play('clear', e.rows.length + e.combo - 1, this.p)
      } else if (e.t === 'pop') {
        for (const q of e.cells) {
          this.flashes.push({ x: q.x * cell, y: q.y * cell, w: cell, h: cell, t: 0, max: 380 })
          fx.burst(px(q.x), py(q.y), JELLY_GLOW[q.c], Math.min(4 + e.chain * 2, 12), 220 + e.chain * 45)
        }
        this.cheer(700 + e.chain * 250)
        play('pop', e.chain, this.p)
      } else {
        if (b.kind === 'tetris') this.rise = Math.max(this.rise, e.n * cell)
        this.hitBy(e.n)
        play('garbage', b.kind === 'tetris' ? e.n : e.n / 3, this.p)
      }
    }
    b.events.length = 0
  }

  update(dt: number, b: Board, fx: Fx, play: Play): void {
    this.consume(b, fx, play)
    for (const [k, f] of this.falls) if ((f.t += dt) > 220) this.falls.delete(k)
    for (const [k, t] of this.squash) {
      if (t + dt > 200) this.squash.delete(k)
      else this.squash.set(k, t + dt)
    }
    for (const f of this.flashes) f.t += dt
    this.flashes = this.flashes.filter((f) => f.t < f.max)
    for (const f of this.trails) f.t += dt
    this.trails = this.trails.filter((f) => f.t < 240)
    this.rise = Math.max(0, this.rise - dt * 1.1)
    this.shake = Math.max(0, this.shake - dt)
    this.happy = Math.max(0, this.happy - dt)
    this.shown += (b.score - this.shown) * Math.min(1, dt / 110)
    if (b.score - this.shown < 1) this.shown = b.score
  }

  mood(b: Board, result: 'win' | 'lose' | null): Mood {
    if (result === 'win') return 'happy'
    if (result === 'lose' || b.dead) return 'lose'
    if (this.happy > 0) return 'happy'
    const g = b.view().grid
    const top = g.findIndex((row) => row.some((c) => c !== 0))
    return top >= 0 && top < g.length * 0.3 ? 'worry' : 'idle'
  }

  draw(c: Ctx, sp: Sprites, b: Board, now: number, calm: boolean): void {
    const s = SIDE[this.p]
    const x0 = BX[this.p]
    c.save()
    if (this.shake > 0 && !calm) c.translate(Math.sin(now / 16) * this.shake * 0.028, Math.cos(now / 19) * this.shake * 0.02)

    // 테두리
    const M = 34
    sp.draw(c, `frame${this.p}`, x0 - M, BY - M, BW + M * 2, BH + M * 2 + 14, (g) => {
      g.shadowColor = 'rgba(12,2,50,0.65)'
      g.shadowBlur = 22
      g.shadowOffsetY = 9
      rr(g, 10, 10, BW + 48, BH + 48, 30)
      g.fillStyle = s.edge
      g.fill()
      g.shadowColor = 'transparent'
      rr(g, 13, 13, BW + 42, BH + 42, 27)
      g.fillStyle = '#ffffff'
      g.fill()
      rr(g, 18, 18, BW + 32, BH + 32, 23)
      g.fillStyle = vgrad(g, 18, BH + 50, s.hi, s.mid, s.mid, s.lo)
      g.fill()
      g.save()
      g.clip()
      g.fillStyle = 'rgba(255,255,255,0.16)'
      for (let y = -400; y < BH + 100; y += 56) {
        g.beginPath()
        g.moveTo(0, y + 400)
        g.lineTo(BW + 80, y)
        g.lineTo(BW + 80, y + 24)
        g.lineTo(0, y + 424)
        g.fill()
      }
      g.restore()
      rr(g, 29, 29, BW + 10, BH + 10, 10)
      g.fillStyle = s.edge
      g.fill()
    })
    sp.draw(c, `well${b.kind}`, x0, BY, BW, BH, (g) => {
      g.fillStyle = vgrad(g, 0, BH, '#1d1440', '#140e2e')
      g.fillRect(0, 0, BW, BH)
      if (b.kind === 'tetris') {
        for (let y = 0; y < 20; y++)
          for (let x = 0; x < 10; x++) {
            rr(g, x * 36 + 1, y * 36 + 1, 34, 34, 5)
            g.fillStyle = (x + y) % 2 ? 'rgba(170,150,255,0.055)' : 'rgba(170,150,255,0.095)'
            g.fill()
          }
      } else {
        for (let x = 0; x < 6; x += 2) {
          g.fillStyle = 'rgba(170,150,255,0.07)'
          g.fillRect(x * 60, 0, 60, BH)
        }
        g.fillStyle = 'rgba(190,170,255,0.14)'
        for (let y = 0; y < 12; y++)
          for (let x = 0; x < 6; x++) {
            circle(g, x * 60 + 30, y * 60 + 30, 4)
            g.fill()
          }
      }
    })

    c.save()
    c.beginPath()
    c.rect(x0, BY, BW, BH)
    c.clip()
    c.translate(x0, BY)
    for (const t of this.trails) {
      const cell = b.kind === 'puyo' ? 60 : 36
      c.globalAlpha = 1 - t.t / 240
      c.drawImage(
        sp.get('trail', 8, 64, (g) => {
          g.fillStyle = vgrad(g, 0, 64, 'rgba(255,255,255,0)', 'rgba(255,255,255,0.6)')
          g.fillRect(0, 0, 8, 64)
        }),
        t.x + cell * 0.12,
        t.y,
        cell * 0.76,
        t.h,
      )
    }
    c.globalAlpha = 1
    const v = b.view()
    if (v.kind === 'tetris') this.drawBlocks(c, sp, v)
    else this.drawJellies(c, sp, v, now)
    c.globalCompositeOperation = 'lighter'
    for (const f of this.flashes) {
      const k = 1 - f.t / f.max
      c.globalAlpha = k
      if (f.w !== BW) {
        // 젤리: 밝아졌다가 톡 터지는 고리
        c.globalAlpha = k * 0.5
        fxGlow(c, sp, f.x + f.w / 2, f.y + f.h / 2, 46)
        c.globalAlpha = k
        c.strokeStyle = '#fff2c4'
        c.lineWidth = 5 * k
        circle(c, f.x + f.w / 2, f.y + f.h / 2, 20 + (1 - k) * 26)
        c.stroke()
        continue
      }
      c.fillStyle = '#c9f3ff'
      const h = f.h * (0.3 + k * 0.7)
      c.fillRect(f.x, f.y + (f.h - h) / 2, f.w, h)
      const q = 130 * k
      c.drawImage(
        sp.get('beam', 8, 64, (g) => {
          g.fillStyle = vgrad(g, 0, 64, 'rgba(70,180,255,0)', 'rgba(120,220,255,0.55)', 'rgba(70,180,255,0)')
          g.fillRect(0, 0, 8, 64)
        }),
        0,
        f.y + f.h / 2 - q,
        BW,
        q * 2,
      )
    }
    c.restore()

    if (b.dead) {
      c.fillStyle = 'rgba(16,6,48,0.66)'
      c.fillRect(x0, BY, BW, BH)
      label(c, sp, '탈락', x0 + BW / 2, BY + BH / 2, 110, { fill: ['#dfe6ff', '#8d9ad0'], stroke: '#2a2f63', outer: '#ffffff', ow: 5 })
    }
    c.restore()

    // 점수
    label(c, sp, String(Math.round(this.shown)).padStart(7, '0'), x0 + BW / 2, 985, 58, {
      fill: ['#ffffff', '#f3e9ff'],
      stroke: s.lo,
      sw: 7,
      outer: s.edge,
      ow: 4,
    })
  }

  private drawBlocks(c: Ctx, sp: Sprites, v: TetrisView): void {
    const cell = 36
    v.grid.forEach((row, y) =>
      row.forEach((k, x) => {
        if (k) drawBlock(c, sp, k, x * cell, y * cell + this.rise, cell)
      }),
    )
    if (v.active.length) {
      const col = BLOCK_GLOW[v.active[0].c]
      c.save()
      c.strokeStyle = col
      c.fillStyle = col
      c.lineWidth = 3
      for (const g of v.ghost) {
        rr(c, g.x * cell + 3, g.y * cell + 3, cell - 6, cell - 6, 6)
        c.globalAlpha = 0.2
        c.fill()
        c.globalAlpha = 0.9
        c.stroke()
      }
      c.restore()
    }
    for (const a of v.active) drawBlock(c, sp, a.c, a.x * cell, a.y * cell, cell)
    c.fillStyle = '#ffffff'
    for (const [k, t] of this.squash) {
      const [x, y] = k.split(',').map(Number)
      c.globalAlpha = 0.6 * (1 - t / 200)
      c.fillRect(x * cell, y * cell, cell, cell)
    }
    c.globalAlpha = 1
  }

  private drawJellies(c: Ctx, sp: Sprites, v: PuyoView, now: number): void {
    const cell = 60
    // 여기까지 차면 탈락
    c.save()
    c.translate(2.5 * cell, 0.5 * cell)
    c.globalAlpha = 0.65 + 0.25 * Math.sin(now / 300)
    c.strokeStyle = '#ff3d5e'
    c.lineWidth = 11
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(-14, -14)
    c.lineTo(14, 14)
    c.moveTo(14, -14)
    c.lineTo(-14, 14)
    c.stroke()
    c.restore()

    const still = (x: number, y: number) => !this.falls.has(`${x},${y}`)
    const same = (x: number, y: number, k: number) => v.grid[y]?.[x] === k && still(x, y)
    v.grid.forEach((row, y) =>
      row.forEach((k, x) => {
        if (!k) return
        const f = this.falls.get(`${x},${y}`)
        let mask = 0
        if (!f && k !== 9)
          mask = (same(x, y - 1, k) ? 1 : 0) | (same(x + 1, y, k) ? 2 : 0) | (same(x, y + 1, k) ? 4 : 0) | (same(x - 1, y, k) ? 8 : 0)
        let dy = 0
        let sq = 0
        if (f) {
          const q = Math.min(1, f.t / 150)
          dy = (f.from - f.to) * (1 - q * q)
          if (q === 1) sq = Math.sin(((f.t - 150) / 70) * Math.PI) * 0.16
        } else {
          const t = this.squash.get(`${x},${y}`)
          if (t !== undefined && mask === 0) sq = Math.sin((t / 200) * Math.PI) * 0.18
        }
        if (v.flash[y]?.[x]) sq = -0.12 * Math.sin(now / 60)
        c.save()
        c.translate((x + 0.5) * cell, (y + 1 + dy) * cell)
        c.scale(1 + sq * 0.7, 1 - sq)
        drawJelly(c, sp, k, -cell / 2, -cell, cell, mask)
        c.restore()
      }),
    )
    for (const a of v.active) drawJelly(c, sp, a.c, a.x * cell, a.y * cell, cell)
  }

  /** 다음 조각, 들어올 방해, 연쇄 글자 */
  drawExtras(c: Ctx, sp: Sprites, b: Board, now: number): void {
    const s = SIDE[this.p]
    const v = b.view()
    const x = NX[this.p]
    const slotH = v.kind === 'tetris' ? 82 : 128
    const n = v.kind === 'tetris' ? 3 : 2
    const h = 50 + n * (slotH + 8) + 4
    sp.draw(c, `next${this.p}${v.kind}`, x - 8, BY - 24, NW + 16, h + 20, (g) => {
      g.shadowColor = 'rgba(12,2,50,0.55)'
      g.shadowBlur = 8
      g.shadowOffsetY = 4
      rr(g, 6, 6, NW + 4, h, 22)
      g.fillStyle = '#ffffff'
      g.fill()
      g.shadowColor = 'transparent'
      rr(g, 10, 10, NW - 4, h - 8, 18)
      g.fillStyle = vgrad(g, 0, h, s.hi, s.mid, s.lo)
      g.fill()
      for (let i = 0; i < n; i++) {
        rr(g, 16, 50 + i * (slotH + 8), NW - 16, slotH, 13)
        g.fillStyle = '#1b1238'
        g.fill()
      }
    })
    label(c, sp, '다음', x + NW / 2, BY + 6, 27, { fill: '#ffffff', stroke: s.edge, sw: 4 })
    for (let i = 0; i < n; i++) {
      const cy = BY + 26 + i * (slotH + 8) + slotH / 2
      if (v.kind === 'tetris') drawPiece(c, sp, v.next[i], x + NW / 2, cy, i === 0 ? 19 : 17)
      else {
        const z = i === 0 ? 54 : 46
        drawJelly(c, sp, v.next[i][1], x + NW / 2 - z / 2, cy - z, z)
        drawJelly(c, sp, v.next[i][0], x + NW / 2 - z / 2, cy, z)
      }
    }

    const incoming = v.kind === 'tetris' ? Math.floor(b.pending / GARBAGE_RATE) : b.pending
    if (incoming > 0 && !b.dead) {
      const k = 1 + 0.05 * Math.sin(now / 90)
      c.save()
      c.translate(x + NW / 2, 562)
      c.scale(k, k)
      sp.draw(c, 'warn', -62, -40, 124, 80, (g) => {
        rr(g, 5, 5, 114, 66, 20)
        g.fillStyle = '#fff'
        g.fill()
        rr(g, 9, 9, 106, 58, 16)
        g.fillStyle = vgrad(g, 0, 70, '#ff8a5c', '#f0213f')
        g.fill()
      })
      label(c, sp, '방해', 0, -21, 20, { fill: '#fff3c4' })
      label(c, sp, `+${incoming}${v.kind === 'tetris' ? '줄' : '개'}`, 0, 9, 34, { fill: '#ffffff', stroke: '#8c0a26', sw: 4 })
      c.restore()
    }
  }

  drawPopup(c: Ctx, sp: Sprites, b: Board): void {
    const p = b.popup
    if (!p || b.dead) return
    const t = p.total - p.ttl
    const k = t < 130 ? 0.4 + (t / 130) * 0.85 : t < 220 ? 1.25 - ((t - 130) / 90) * 0.25 : 1
    const size = Math.min(66 + p.power * 9, 118)
    const st = POP_STYLES[p.power >= 5 ? 2 : p.power >= 3 ? 1 : 0]
    c.save()
    c.globalAlpha = Math.min(1, p.ttl / 300)
    c.translate(BX[this.p] + BW / 2, BY + 260 - Math.max(0, t - 900) * 0.08)
    // 긴 문구는 보드 너비에 맞춰 줄인다
    const fit = Math.min(1, (BW + 30) / (p.text.length * size * 0.72))
    c.scale(k * fit, k * fit)
    c.rotate(this.p === 0 ? -0.06 : 0.06)
    label(c, sp, p.text, 0, 0, size, { ...st, sw: 9, ow: 6 })
    c.restore()
  }
}
