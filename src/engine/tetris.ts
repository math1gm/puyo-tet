import { Inputs } from './inputs'
import { mulberry32 } from './rng'
import { GARBAGE_RATE } from './types'
import type { Action, Board, FxEvent, Popup, TetrisView } from './types'

export const T_W = 10
export const T_H = 22 // 위 2줄은 숨겨진 줄
export const T_VIS = 20
export const GARBAGE_CELL = 8

const BASE: Record<number, { n: number; cells: [number, number][] }> = {
  1: { n: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] }, // I
  2: { n: 4, cells: [[1, 0], [2, 0], [1, 1], [2, 1]] }, // O
  3: { n: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] }, // T
  4: { n: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] }, // S
  5: { n: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] }, // Z
  6: { n: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] }, // J
  7: { n: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] }, // L
}

const ROT: [number, number][][][] = []
for (let t = 1; t <= 7; t++) {
  ROT[t] = []
  let cells = BASE[t].cells
  for (let r = 0; r < 4; r++) {
    ROT[t][r] = cells
    if (t !== 2) {
      const n = BASE[t].n
      cells = cells.map(([x, y]) => [n - 1 - y, x] as [number, number])
    }
  }
}

export function pieceCells(t: number, r: number): [number, number][] {
  return ROT[t][r]
}

const KICKS: [number, number][] = [
  [0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1],
]

const BASE_GRAVITY_MS = 800
const LOCK_MS = 500
const ATTACK_BY_LINES = [0, 0, 1, 2, 4]
const MAX_GARBAGE_LINES = 8
const SCORE_BY_LINES = [0, 100, 300, 500, 800]
const HIDDEN = T_H - T_VIS

interface Piece {
  t: number
  r: number
  x: number
  y: number
}

export class TetrisBoard implements Board {
  readonly kind = 'tetris' as const
  grid: number[][] = Array.from({ length: T_H }, () => Array<number>(T_W).fill(0))
  cur: Piece = { t: 1, r: 0, x: 3, y: 0 }
  dead = false
  pending = 0
  popup: Popup | null = null
  score = 0
  events: FxEvent[] = []

  private rng: () => number
  private bag: number[] = []
  private queue: number[] = []
  private gravAcc = 0
  private lockT = 0
  private lockResets = 0
  private combo = -1
  private attackOut = 0
  private inputs: Inputs

  constructor(seed: number) {
    this.rng = mulberry32(seed)
    this.inputs = new Inputs((a) => this.tap(a))
    while (this.queue.length < 5) this.queue.push(this.drawFromBag())
    this.spawn()
  }

  private drawFromBag(): number {
    if (this.bag.length === 0) {
      this.bag = [1, 2, 3, 4, 5, 6, 7]
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1))
        ;[this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]
      }
    }
    return this.bag.pop()!
  }

  private spawn(): void {
    const t = this.queue.shift()!
    this.queue.push(this.drawFromBag())
    this.cur = { t, r: 0, x: 3, y: 0 }
    this.gravAcc = 0
    this.lockT = 0
    this.lockResets = 0
    if (this.collides(this.cur)) this.dead = true
  }

  private collides(p: Piece, dx = 0, dy = 0, r = p.r): boolean {
    for (const [cx, cy] of ROT[p.t][r]) {
      const x = p.x + cx + dx
      const y = p.y + cy + dy
      if (x < 0 || x >= T_W || y >= T_H) return true
      if (y >= 0 && this.grid[y][x] !== 0) return true
    }
    return false
  }

  private grounded(): boolean {
    return this.collides(this.cur, 0, 1)
  }

  private touched(): void {
    if (this.grounded() && this.lockResets < 15) {
      this.lockT = 0
      this.lockResets++
    }
  }

  private shift(dx: number): void {
    if (!this.collides(this.cur, dx, 0)) {
      this.cur.x += dx
      this.events.push({ t: 'move', dir: dx < 0 ? 'left' : 'right' })
      this.touched()
    }
  }

  private rotate(dir: 1 | -1): void {
    if (this.cur.t === 2) return
    const nr = (this.cur.r + dir + 4) % 4
    for (const [kx, ky] of KICKS) {
      if (!this.collides(this.cur, kx, ky, nr)) {
        this.cur.r = nr
        this.cur.x += kx
        this.cur.y += ky
        this.events.push({ t: 'rotate', dir: dir < 0 ? 'rotL' : 'rotR' })
        this.touched()
        return
      }
    }
  }

  private hardDrop(): void {
    let dist = 0
    while (!this.collides(this.cur, 0, 1)) {
      this.cur.y++
      dist++
    }
    this.score += dist * 2
    if (dist > 0) this.events.push({ t: 'drop', cells: this.curCells(), dist })
    this.lock()
  }

  private tap(a: Action): void {
    if (this.dead) return
    if (a === 'left') this.shift(-1)
    else if (a === 'right') this.shift(1)
    else if (a === 'rotL') this.rotate(-1)
    else if (a === 'rotR') this.rotate(1)
    else if (a === 'drop') this.hardDrop()
  }

  private curCells(): { x: number; y: number }[] {
    return ROT[this.cur.t][this.cur.r].map(([cx, cy]) => ({ x: this.cur.x + cx, y: this.cur.y + cy - HIDDEN }))
  }

  private lock(): void {
    this.events.push({ t: 'lock', cells: this.curCells() })
    for (const [cx, cy] of ROT[this.cur.t][this.cur.r]) {
      const x = this.cur.x + cx
      const y = this.cur.y + cy
      if (y >= 0) this.grid[y][x] = this.cur.t
    }
    // 줄 지우기
    const kept = this.grid.filter((row) => row.some((c) => c === 0))
    const lines = T_H - kept.length
    if (lines > 0) {
      const rows = this.grid
        .map((row, y) => ({ y: y - HIDDEN, colors: row }))
        .filter((r) => r.colors.every((c) => c !== 0))
      this.events.push({ t: 'clear', rows, combo: this.combo + 1 })
      while (kept.length < T_H) kept.unshift(Array<number>(T_W).fill(0))
      this.grid = kept
      this.combo++
      const comboBonus = this.combo <= 0 ? 0 : Math.min(4, Math.floor((this.combo + 1) / 2))
      const sendLines = ATTACK_BY_LINES[lines] + comboBonus
      this.attackOut += sendLines * GARBAGE_RATE
      const base = lines === 4 ? '4줄 싹쓸이!' : `${lines}줄!`
      this.score += SCORE_BY_LINES[lines] + Math.max(0, this.combo) * 50
      this.popup = {
        text: this.combo > 0 ? `${base} ${this.combo}콤보` : base,
        ttl: 1200,
        total: 1200,
        power: lines + Math.max(0, this.combo),
      }
    } else {
      this.combo = -1
      this.applyGarbage()
    }
    this.spawn()
  }

  private applyGarbage(): void {
    const n = Math.min(Math.floor(this.pending / GARBAGE_RATE), MAX_GARBAGE_LINES)
    if (n <= 0) return
    this.pending -= n * GARBAGE_RATE
    for (let y = 0; y < n; y++) {
      if (this.grid[y].some((c) => c !== 0)) this.dead = true
    }
    this.events.push({ t: 'garbage', n })
    const hole = Math.floor(this.rng() * T_W)
    this.grid.splice(0, n)
    for (let i = 0; i < n; i++) {
      const row = Array<number>(T_W).fill(GARBAGE_CELL)
      row[hole] = 0
      this.grid.push(row)
    }
  }

  update(dt: number, speed: number): void {
    if (this.popup) {
      this.popup.ttl -= dt
      if (this.popup.ttl <= 0) this.popup = null
    }
    if (this.dead) return
    this.inputs.update(dt, (a) => this.shift(a === 'left' ? -1 : 1))

    const g = BASE_GRAVITY_MS / speed
    const interval = this.inputs.soft ? Math.min(g, 40) : g
    this.gravAcc += dt
    while (this.gravAcc >= interval) {
      this.gravAcc -= interval
      if (!this.collides(this.cur, 0, 1)) {
        this.cur.y++
        if (this.inputs.soft) this.events.push({ t: 'soft' })
      } else {
        this.gravAcc = 0
        break
      }
    }

    if (this.grounded()) {
      this.lockT += dt * (this.inputs.soft ? 4 : 1)
      if (this.lockT >= LOCK_MS) this.lock()
    } else {
      this.lockT = 0
    }
  }

  press(a: Action, down: boolean): void {
    if (this.dead) return
    this.inputs.press(a, down)
  }

  releaseAll(): void {
    this.inputs.clear()
  }

  takeAttack(): number {
    const a = this.attackOut
    this.attackOut = 0
    return a
  }

  cancel(units: number): number {
    const c = Math.min(this.pending, units)
    this.pending -= c
    return units - c
  }

  addPending(units: number): void {
    this.pending += units
  }

  view(): TetrisView {
    const active: TetrisView['active'] = []
    const ghost: TetrisView['ghost'] = []
    if (!this.dead) {
      let gy = 0
      while (!this.collides(this.cur, 0, gy + 1)) gy++
      for (const [cx, cy] of ROT[this.cur.t][this.cur.r]) {
        const x = this.cur.x + cx
        const y = this.cur.y + cy - 2
        if (y >= 0) active.push({ x, y, c: this.cur.t })
        const yg = this.cur.y + cy + gy - 2
        if (yg >= 0) ghost.push({ x, y: yg })
      }
    }
    return {
      kind: 'tetris',
      grid: this.grid.slice(T_H - T_VIS),
      active,
      ghost,
      next: this.queue.slice(0, 3),
    }
  }
}
