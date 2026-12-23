import type { Action } from './types'

const DAS_MS = 170
const REPEAT_MS = 45

/** 버튼 누름 상태와 좌우 자동 반복을 관리한다. */
export class Inputs {
  held = new Set<Action>()
  private dir: 'left' | 'right' | null = null
  private t = 0
  private started = false

  private onTap: (a: Action) => void

  constructor(onTap: (a: Action) => void) {
    this.onTap = onTap
  }

  get soft(): boolean {
    return this.held.has('down')
  }

  press(a: Action, down: boolean): void {
    if (down) {
      if (this.held.has(a)) return
      this.held.add(a)
      if (a === 'left' || a === 'right') {
        this.dir = a
        this.t = 0
        this.started = false
        this.onTap(a)
      } else if (a !== 'down') {
        this.onTap(a)
      }
    } else {
      this.held.delete(a)
      if (this.dir === a) {
        const other = a === 'left' ? 'right' : 'left'
        this.dir = this.held.has(other) ? other : null
        this.t = 0
        this.started = false
      }
    }
  }

  update(dt: number, move: (a: 'left' | 'right') => void): void {
    if (!this.dir) return
    this.t += dt
    if (!this.started) {
      if (this.t >= DAS_MS) {
        this.started = true
        this.t -= DAS_MS
        move(this.dir)
      }
    } else {
      while (this.t >= REPEAT_MS) {
        this.t -= REPEAT_MS
        move(this.dir)
      }
    }
  }

  clear(): void {
    this.held.clear()
    this.dir = null
    this.t = 0
    this.started = false
  }
}
