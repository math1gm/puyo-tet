import { hiss, hz, tone } from './synth'
import type { Out } from './synth'

/** 이 게임을 위해 새로 만든 배경음악. 한 칸이 8분음표이고 '-'는 이어짐, '.'는 쉼표. */
const MELODY = [
  'E5 . G5 . C6 - B5 G5', 'D5 . G5 . B5 - A5 G5', 'C5 . E5 . A5 - G5 E5', 'F5 - A5 - G5 - - .',
  'E5 . G5 . C6 - D6 C6', 'B5 . G5 . E5 - G5 .', 'A5 - F5 A5 G5 - F5 -', 'D5 - G5 - B4 . D5 .',
  'A5 A5 . C6 . A5 F5 .', 'B5 B5 . D6 . B5 G5 .', 'G5 . B5 . E6 - D6 B5', 'C6 - B5 - A5 - - .',
  'F5 . A5 . C6 - A5 F5', 'G5 . B5 . D6 - B5 G5', 'C6 - G5 - E5 - G5 -', 'C6 - - - . . G4 B4',
].map((bar) => bar.split(' '))
/** 마디별 화음 [근음, 3음, 5음] */
const C = [48, 52, 55]
const G = [43, 47, 50]
const A = [45, 48, 52]
const F = [41, 45, 48]
const E = [40, 43, 47]
const CHORDS = [C, G, A, F, C, E, F, G, F, G, E, A, F, G, C, C]
const STEPS = MELODY.length * 8
const BASE_STEP = 60 / 126 / 2

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const noteOf = (s: string): number => 12 * (Number(s[1]) + 1) + NAMES[s[0]]

export class Music {
  /** 대결 중이면 드럼까지, 아니면 가볍게 */
  full = false
  /** 속도 2배 구간에서 음악도 빨라진다 */
  tempo = 1
  private step = 0
  private next = 0

  restart(): void {
    this.step = 0
  }

  /** until 시각까지 연주할 음을 미리 예약한다 */
  schedule(o: Out, now: number, until: number): void {
    if (this.next < now) this.next = now + 0.05
    while (this.next < until) {
      this.playStep(o, this.next)
      this.next += BASE_STEP / this.tempo
      this.step = (this.step + 1) % (STEPS * 2)
    }
  }

  private playStep(o: Out, t: number): void {
    const len = BASE_STEP / this.tempo
    const i = this.step % STEPS
    const second = this.step >= STEPS // 두 번째 바퀴는 음색을 바꿔 덜 지루하게
    const bar = Math.floor(i / 8)
    const k = i % 8
    const ch = CHORDS[bar]
    const s = MELODY[bar][k]
    if (s !== '-' && s !== '.') {
      let hold = 1
      while (k + hold < 8 && MELODY[bar][k + hold] === '-') hold++
      const f = hz(noteOf(s) - (second ? 12 : 0))
      tone(o, { f, t, d: len * hold * 0.95, v: 0.17, type: second ? 'triangle' : 'square', lp: second ? undefined : 2000, attack: 0.01 })
      if (second) tone(o, { f: f * 2, t, d: len * hold * 0.6, v: 0.07 })
    }
    if (k % 2 === 0) tone(o, { f: hz(ch[k === 4 ? 2 : 0]), t, d: len * 1.5, v: 0.34, type: 'triangle' })
    tone(o, { f: hz(ch[[0, 1, 2, 1][k % 4]] + 24), t, d: len * 0.8, v: 0.055, type: 'triangle' })
    if (!this.full) return
    if (k === 0 || k === 4) tone(o, { f: 135, to: 45, t, d: 0.13, v: 0.5 })
    if (k === 2 || k === 6) hiss(o, { t, d: 0.09, v: 0.17, f: 1900 })
    hiss(o, { t, d: 0.03, v: k % 2 ? 0.05 : 0.085, f: 7500, type: 'highpass' })
  }
}
