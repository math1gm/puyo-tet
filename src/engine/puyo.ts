import { Inputs } from './inputs'
import { mulberry32 } from './rng'
import type { Action, Board, FxEvent, Popup, PuyoView } from './types'

export const P_W = 6
export const P_H = 13 // 0번 줄은 숨겨진 줄, 1~12번 줄이 보이는 칸
export const P_COLORS = 4
export const OJAMA = 9

const DX = [0, 1, 0, -1]
const DY = [-1, 0, 1, 0]

const BASE_GRAVITY_MS = 600
const LOCK_MS = 350
const FLASH_MS = 380
const SETTLE_MS = 40
const FALL_MS = 160 // 떨어지는 모습을 보여 준 뒤 연결을 확인한다
const TARGET_POINTS = 70
const MAX_OJAMA_DROP = 30

const CHAIN_POWER = [0, 0, 8, 16, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 480, 512]
const COLOR_BONUS = [0, 0, 3, 6, 12, 24]
const GROUP_BONUS = (n: number) => (n >= 11 ? 10 : n >= 5 ? n - 3 : 0)

type Phase = 'fall' | 'settle' | 'flash'

export class PuyoBoard implements Board {
  readonly kind = 'puyo' as const
  grid: number[][] = Array.from({ length: P_H }, () => Array<number>(P_W).fill(0))
  dead = false
  pending = 0
  popup: Popup | null = null
  score = 0
  events: FxEvent[] = []
  phase: Phase = 'fall'
  timer = 0
  chain = 0

  private rng: () => number
  private queue: [number, number][] = []
  private axis = { x: 2, y: 1 }
  private rot = 0
  private pair: [number, number] = [1, 1]
  private flash: boolean[][] = this.emptyFlash()
  private carry = 0
  private links = 0
  private attackOut = 0
  private gravAcc = 0
  private lockT = 0
  private lockResets = 0
  private inputs: Inputs

  constructor(seed: number) {
    this.rng = mulberry32(seed)
    this.inputs = new Inputs((a) => this.tap(a))
    while (this.queue.length < 4) this.queue.push(this.randomPair())
    this.spawn()
  }

  private isBusy(): boolean {
    return this.phase !== 'fall'
  }

  private emptyFlash(): boolean[][] {
    return Array.from({ length: P_H }, () => Array<boolean>(P_W).fill(false))
  }

  private randomPair(): [number, number] {
    return [1 + Math.floor(this.rng() * P_COLORS), 1 + Math.floor(this.rng() * P_COLORS)]
  }

  private spawn(): void {
    this.pair = this.queue.shift()!
    this.queue.push(this.randomPair())
    this.axis = { x: 2, y: 1 }
    this.rot = 0
    this.gravAcc = 0
    this.lockT = 0
    this.lockResets = 0
    this.phase = 'fall'
    if (this.grid[1][2] !== 0 || this.grid[0][2] !== 0) this.dead = true
  }

  private free(x: number, y: number): boolean {
    return x >= 0 && x < P_W && y >= 0 && y < P_H && this.grid[y][x] === 0
  }

  private canPlace(ax: number, ay: number, r: number): boolean {
    return this.free(ax, ay) && this.free(ax + DX[r], ay + DY[r])
  }

  private grounded(): boolean {
    return !this.canPlace(this.axis.x, this.axis.y + 1, this.rot)
  }

  private touched(): void {
    if (this.grounded() && this.lockResets < 15) {
      this.lockT = 0
      this.lockResets++
    }
  }

  private shift(dx: number): void {
    if (this.phase !== 'fall') return
    if (this.canPlace(this.axis.x + dx, this.axis.y, this.rot)) {
      this.axis.x += dx
      this.events.push({ t: 'move', dir: dx < 0 ? 'left' : 'right' })
      this.touched()
    }
  }

  private rotate(dir: 1 | -1): void {
    if (this.phase !== 'fall') return
    const nr = (this.rot + dir + 4) % 4
    const turned = { t: 'rotate', dir: dir < 0 ? 'rotL' : 'rotR' } as const
    if (this.canPlace(this.axis.x, this.axis.y, nr)) {
      this.rot = nr
      this.events.push(turned)
      this.touched()
      return
    }
    // 벽이나 바닥에 걸리면 축 뿌요를 반대로 밀어서 돌린다
    const kx = this.axis.x - DX[nr]
    const ky = this.axis.y - DY[nr]
    if (this.canPlace(kx, ky, nr)) {
      this.axis = { x: kx, y: ky }
      this.rot = nr
      this.events.push(turned)
      this.touched()
    }
  }

  private hardDrop(): void {
    if (this.phase !== 'fall') return
    let dist = 0
    while (this.canPlace(this.axis.x, this.axis.y + 1, this.rot)) {
      this.axis.y++
      dist++
    }
    this.score += dist
    if (dist > 0) this.events.push({ t: 'drop', cells: this.pairCells(), dist })
    this.lockPair()
  }

  private tap(a: Action): void {
    if (this.dead) return
    if (a === 'left') this.shift(-1)
    else if (a === 'right') this.shift(1)
    else if (a === 'rotL') this.rotate(-1)
    else if (a === 'rotR') this.rotate(1)
    else if (a === 'drop') this.hardDrop()
  }

  private pairCells(): { x: number; y: number }[] {
    return [
      { x: this.axis.x, y: this.axis.y - 1 },
      { x: this.axis.x + DX[this.rot], y: this.axis.y + DY[this.rot] - 1 },
    ]
  }

  private lockPair(): void {
    this.events.push({ t: 'lock', cells: this.pairCells() })
    const cx = this.axis.x + DX[this.rot]
    const cy = this.axis.y + DY[this.rot]
    this.grid[this.axis.y][this.axis.x] = this.pair[0]
    this.grid[cy][cx] = this.pair[1]
    this.phase = 'settle'
    this.timer = 0
    this.chain = 0
    this.carry = 0
  }

  /** 하나라도 떨어졌으면 true */
  private applyGravity(): boolean {
    const moved: { x: number; from: number; to: number }[] = []
    for (let x = 0; x < P_W; x++) {
      let write = P_H - 1
      for (let y = P_H - 1; y >= 0; y--) {
        const c = this.grid[y][x]
        if (c !== 0) {
          this.grid[y][x] = 0
          this.grid[write][x] = c
          if (write !== y) moved.push({ x, from: y - 1, to: write - 1 })
          write--
        }
      }
    }
    if (moved.length > 0) this.events.push({ t: 'fall', cells: moved })
    return moved.length > 0
  }

  /** 같은 색끼리 맞닿은 곳의 수 */
  private countLinks(): number {
    let n = 0
    for (let y = 1; y < P_H; y++)
      for (let x = 0; x < P_W; x++) {
        const c = this.grid[y][x]
        if (c < 1 || c > P_COLORS) continue
        if (x + 1 < P_W && this.grid[y][x + 1] === c) n++
        if (y + 1 < P_H && this.grid[y + 1][x] === c) n++
      }
    return n
  }

  private findGroups(): [number, number][][] {
    const seen = this.emptyFlash()
    const groups: [number, number][][] = []
    for (let y = 1; y < P_H; y++) {
      for (let x = 0; x < P_W; x++) {
        const c = this.grid[y][x]
        if (c < 1 || c > P_COLORS || seen[y][x]) continue
        const stack: [number, number][] = [[x, y]]
        const group: [number, number][] = []
        seen[y][x] = true
        while (stack.length) {
          const [cx, cy] = stack.pop()!
          group.push([cx, cy])
          for (let d = 0; d < 4; d++) {
            const nx = cx + DX[d]
            const ny = cy + DY[d]
            if (nx < 0 || nx >= P_W || ny < 1 || ny >= P_H) continue
            if (seen[ny][nx] || this.grid[ny][nx] !== c) continue
            seen[ny][nx] = true
            stack.push([nx, ny])
          }
        }
        if (group.length >= 4) groups.push(group)
      }
    }
    return groups
  }

  private advance(): void {
    if (this.phase === 'settle') {
      if (this.applyGravity()) {
        this.timer = FALL_MS
        return
      }
      const groups = this.findGroups()
      const links = this.countLinks()
      if (links > this.links) this.events.push({ t: 'merge', n: links - this.links })
      this.links = links
      if (groups.length === 0) {
        if (this.chain > 0 && this.grid.every((row) => row.every((c) => c === 0))) {
          this.events.push({ t: 'sweep' })
          this.popup = { text: '싹쓸이!', ttl: 1300, total: 1300, power: 5 }
        }
        this.endChain()
        return
      }
      this.chain++
      let cleared = 0
      let groupBonus = 0
      const colors = new Set<number>()
      this.flash = this.emptyFlash()
      for (const g of groups) {
        cleared += g.length
        groupBonus += GROUP_BONUS(g.length)
        colors.add(this.grid[g[0][1]][g[0][0]])
        for (const [x, y] of g) this.flash[y][x] = true
      }
      const power = CHAIN_POWER[Math.min(this.chain, CHAIN_POWER.length - 1)]
      const mult = Math.min(999, Math.max(1, power + COLOR_BONUS[Math.min(colors.size, 5)] + groupBonus))
      this.carry += 10 * cleared * mult
      this.score += 10 * cleared * mult
      this.events.push({
        t: 'pop',
        chain: this.chain,
        cells: groups.flat().map(([x, y]) => ({ x, y: y - 1, c: this.grid[y][x] })),
      })
      const ojama = Math.floor(this.carry / TARGET_POINTS)
      this.carry -= ojama * TARGET_POINTS
      this.attackOut += ojama
      if (this.chain >= 2) this.popup = { text: `${this.chain}연쇄!`, ttl: 1300, total: 1300, power: this.chain }
      this.phase = 'flash'
      this.timer = FLASH_MS
    } else if (this.phase === 'flash') {
      for (let y = 1; y < P_H; y++) {
        for (let x = 0; x < P_W; x++) {
          if (!this.flash[y][x]) continue
          this.grid[y][x] = 0
          for (let d = 0; d < 4; d++) {
            const nx = x + DX[d]
            const ny = y + DY[d]
            if (nx < 0 || nx >= P_W || ny < 1 || ny >= P_H) continue
            if (this.grid[ny][nx] === OJAMA) this.grid[ny][nx] = 0
          }
        }
      }
      this.links = this.countLinks()
      this.flash = this.emptyFlash()
      this.phase = 'settle'
      this.timer = SETTLE_MS
    }
  }

  private endChain(): void {
    this.carry = 0
    this.dropOjama()
    this.applyGravity()
    for (let x = 0; x < P_W; x++) this.grid[0][x] = 0
    if (this.grid[1][2] !== 0) {
      this.dead = true
      return
    }
    this.spawn()
  }

  private dropOjama(): void {
    const n = Math.min(this.pending, MAX_OJAMA_DROP)
    if (n <= 0) return
    this.pending -= n
    this.events.push({ t: 'garbage', n })
    const rows = Math.floor(n / P_W)
    const extra = n % P_W
    const cols = Array.from({ length: P_W }, (_, i) => i)
    for (let i = cols.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1))
      ;[cols[i], cols[j]] = [cols[j], cols[i]]
    }
    const extraCols = new Set(cols.slice(0, extra))
    for (let x = 0; x < P_W; x++) {
      const count = rows + (extraCols.has(x) ? 1 : 0)
      for (let y = 0; y < count && y < P_H; y++) {
        if (this.grid[y][x] === 0) this.grid[y][x] = OJAMA
      }
    }
  }

  update(dt: number, speed: number): void {
    if (this.popup) {
      this.popup.ttl -= dt
      if (this.popup.ttl <= 0) this.popup = null
    }
    if (this.dead) return

    if (this.phase !== 'fall') {
      this.timer -= dt
      let guard = 0
      while (this.timer <= 0 && this.isBusy() && !this.dead && guard++ < 4) this.advance()
      return
    }

    this.inputs.update(dt, (a) => this.shift(a === 'left' ? -1 : 1))

    const g = BASE_GRAVITY_MS / speed
    const interval = this.inputs.soft ? Math.min(g, 35) : g
    this.gravAcc += dt
    while (this.gravAcc >= interval) {
      this.gravAcc -= interval
      if (this.canPlace(this.axis.x, this.axis.y + 1, this.rot)) {
        this.axis.y++
        if (this.inputs.soft) this.events.push({ t: 'soft' })
      } else {
        this.gravAcc = 0
        break
      }
    }

    if (this.grounded()) {
      this.lockT += dt * (this.inputs.soft ? 4 : 1)
      if (this.lockT >= LOCK_MS) this.lockPair()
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

  view(): PuyoView {
    const active: PuyoView['active'] = []
    if (this.phase === 'fall' && !this.dead) {
      active.push({ x: this.axis.x, y: this.axis.y - 1, c: this.pair[0] })
      active.push({
        x: this.axis.x + DX[this.rot],
        y: this.axis.y + DY[this.rot] - 1,
        c: this.pair[1],
      })
    }
    return {
      kind: 'puyo',
      grid: this.grid.slice(1),
      active,
      flash: this.flash.slice(1),
      next: this.queue.slice(0, 2),
      chain: this.chain,
    }
  }
}
