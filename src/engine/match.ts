import { PuyoBoard } from './puyo'
import type { SfxName } from '../audio/sfx'
import { TetrisBoard } from './tetris'
import type { Action, Board, Kind } from './types'

export const ROUND_LIMIT_MS = 90_000 // 이 시간이 지나면 낙하 속도 2배
export const RAMP_EVERY_MS = 20_000 // 그 뒤 20초마다 +10%
export const PICK_MS = 10_000
export const COUNT_MS = 3_000
export const ROUND_END_MS = 3_200
export const WINS_NEEDED = 2

export type Phase = 'menu' | 'pick' | 'countdown' | 'play' | 'roundEnd' | 'matchEnd'
export type Side = 0 | 1
/** 소리 내기: 이름, 세기·높이, 어느 선수 쪽, 늦출 시간(초) */
export type Play = (n: SfxName, level?: number, side?: Side, delay?: number) => void

export function createBoard(kind: Kind, seed: number): Board {
  return kind === 'puyo' ? new PuyoBoard(seed) : new TetrisBoard(seed)
}

export class Match {
  phase: Phase = 'menu'
  wins: [number, number] = [0, 0]
  choice: [Kind | null, Kind | null] = [null, null]
  ready: [boolean, boolean] = [false, false]
  pickMs = PICK_MS
  countMs = 0
  roundMs = 0
  endMs = 0
  boards: [Board, Board] | null = null
  kinds: [Kind, Kind] | null = null
  /** 0 또는 1이면 그 쪽이 이긴 판, -1이면 동시에 탈락해 다시 하는 판 */
  lastWinner: -1 | 0 | 1 = -1
  /** 화면 연출용: 이번에 오간 공격. UI가 읽고 비운다. */
  attacks: { from: Side; made: number; sent: number }[] = []
  private frame = 0
  private lastCountSec = 0

  private play: Play
  private fastTold = false

  constructor(play: Play = () => {}) {
    this.play = play
  }

  get round(): number {
    return this.wins[0] + this.wins[1] + 1
  }

  get matchWinner(): Side | null {
    if (this.wins[0] >= WINS_NEEDED) return 0
    if (this.wins[1] >= WINS_NEEDED) return 1
    return null
  }

  /** 1이면 기본 속도, 제한 시간이 지나면 2배, 이후 조금씩 더 빨라진다 */
  speed(): number {
    if (this.roundMs < ROUND_LIMIT_MS) return 1
    return 2 * (1 + 0.1 * Math.floor((this.roundMs - ROUND_LIMIT_MS) / RAMP_EVERY_MS))
  }

  newMatch(): void {
    this.wins = [0, 0]
    this.boards = null
    this.kinds = null
    this.beginPick()
  }

  goMenu(): void {
    this.phase = 'menu'
    this.boards = null
    this.kinds = null
    this.wins = [0, 0]
  }

  private beginPick(): void {
    this.phase = 'pick'
    this.choice = [null, null]
    this.ready = [false, false]
    this.pickMs = PICK_MS
  }

  choose(p: Side, k: Kind): void {
    if (this.phase !== 'pick' || this.ready[p]) return
    this.choice[p] = k
    this.play(k === 'puyo' ? 'chooseJelly' : 'chooseBlock', 1, p)
  }

  toggleReady(p: Side): void {
    if (this.phase !== 'pick' || this.choice[p] === null) return
    this.ready[p] = !this.ready[p]
    this.play(this.ready[p] ? 'ready' : 'unready', 1, p)
    if (this.ready[0] && this.ready[1]) this.finalizePick()
  }

  private finalizePick(): void {
    const pickRandom = (): Kind => (Math.random() < 0.5 ? 'puyo' : 'tetris')
    const k0 = this.choice[0] ?? pickRandom()
    const k1 = this.choice[1] ?? pickRandom()
    this.choice = [k0, k1]
    this.kinds = [k0, k1]
    const seed = (Math.random() * 1e9) | 0
    this.boards = [createBoard(k0, seed + (k0 === 'puyo' ? 1 : 2)), createBoard(k1, seed + (k1 === 'puyo' ? 1 : 2))]
    this.attacks = []
    this.roundMs = 0
    this.fastTold = false
    this.countMs = COUNT_MS
    this.lastCountSec = 4
    this.phase = 'countdown'
  }

  press(p: Side, a: Action, down: boolean): void {
    if (this.phase !== 'play' || !this.boards) return
    this.boards[p].press(a, down)
  }

  releaseAll(): void {
    this.boards?.[0].releaseAll()
    this.boards?.[1].releaseAll()
  }

  update(dtIn: number): void {
    const dt = Math.min(dtIn, 50)
    this.frame++
    if (this.phase === 'pick') {
      this.pickMs -= dt
      if (this.pickMs <= 0) this.finalizePick()
    } else if (this.phase === 'countdown') {
      this.countMs -= dt
      const sec = Math.ceil(this.countMs / 1000)
      if (sec !== this.lastCountSec && sec > 0) {
        this.lastCountSec = sec
        this.play('count', sec)
      }
      if (this.countMs <= 0) {
        this.phase = 'play'
        this.play('go')
      }
    } else if (this.phase === 'play' && this.boards) {
      this.roundMs += dt
      const sp = this.speed()
      if (sp > 1 && !this.fastTold) {
        this.fastTold = true
        this.play('speedUp')
      }
      const order: Side[] = this.frame % 2 === 0 ? [0, 1] : [1, 0]
      for (const p of order) {
        const b = this.boards[p]
        if (b.dead) continue
        b.update(dt, sp)
        const atk = b.takeAttack()
        if (atk > 0) {
          const left = b.cancel(atk)
          if (left > 0) this.boards[(1 - p) as Side].addPending(left)
          this.attacks.push({ from: p, made: atk, sent: left })
          this.play('attack', atk / 4, p)
        }
      }
      const d0 = this.boards[0].dead
      const d1 = this.boards[1].dead
      if (d0 || d1) this.endRound(d0 && d1 ? -1 : d0 ? 1 : 0)
    } else if (this.phase === 'roundEnd') {
      this.endMs -= dt
      if (this.endMs <= 0) {
        if (this.matchWinner !== null) {
          this.phase = 'matchEnd'
          this.play('matchWin')
        } else this.beginPick()
      }
    }
  }

  private endRound(w: -1 | 0 | 1): void {
    this.releaseAll()
    this.lastWinner = w
    if (w === 0 || w === 1) this.wins[w]++
    this.phase = 'roundEnd'
    this.endMs = ROUND_END_MS
    if (w === -1) {
      this.play('ko')
      this.play('draw', 1, undefined, 0.6)
    } else {
      this.play('ko', 1, w === 0 ? 1 : 0)
      this.play('roundWin', 1, w, 0.65)
    }
  }
}
