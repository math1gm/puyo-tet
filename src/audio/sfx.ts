import { bell, hiss, hz, tone } from './synth'
import type { Out } from './synth'

export type SfxName =
  // 화면 버튼
  | 'button' | 'chooseJelly' | 'chooseBlock' | 'ready' | 'unready' | 'home'
  // 조작
  | 'left' | 'right' | 'rotL' | 'rotR' | 'soft' | 'drop'
  // 떨어져 놓이기, 합쳐지기
  | 'lockBlock' | 'lockJelly' | 'land' | 'merge'
  // 없애기와 공격
  | 'pop' | 'clear' | 'sweep' | 'attack' | 'garbage'
  // 진행
  | 'count' | 'go' | 'speedUp' | 'ko' | 'roundWin' | 'draw' | 'matchWin'

/** 도레미파솔라시도… 연쇄·줄 수가 늘수록 한 칸씩 올라간다 */
const SCALE = [0, 2, 4, 5, 7, 9, 11]
export const stepNote = (level: number): number => {
  const i = Math.min(Math.max(1, Math.round(level)), 14) - 1
  return 72 + 12 * Math.floor(i / 7) + SCALE[i % 7]
}

/** level: 연쇄 수, 줄 수, 방해 양처럼 클수록 소리가 높거나 커지는 값 */
export const SFX: Record<SfxName, (o: Out, t: number, level: number) => void> = {
  button: (o, t) => tone(o, { f: 620, to: 930, t, d: 0.09, v: 0.22, type: 'triangle' }),
  chooseJelly: (o, t) => {
    tone(o, { f: 260, to: 620, t, d: 0.13, v: 0.32 })
    tone(o, { f: 340, to: 820, t: t + 0.1, d: 0.13, v: 0.26 })
  },
  chooseBlock: (o, t) => {
    for (const [i, f] of [392, 523].entries()) {
      tone(o, { f, t: t + i * 0.09, d: 0.1, v: 0.2, type: 'square', lp: 2200 })
      hiss(o, { t: t + i * 0.09, d: 0.03, v: 0.2, f: 2400 })
    }
  },
  ready: (o, t) => [72, 79].forEach((n, i) => bell(o, n, t + i * 0.09, 0.32, 0.24)),
  unready: (o, t) => [76, 69].forEach((n, i) => bell(o, n, t + i * 0.09, 0.22, 0.2)),
  home: (o, t) => [79, 74, 67].forEach((n, i) => bell(o, n, t + i * 0.08, 0.25, 0.2)),

  left: (o, t) => tone(o, { f: 330, t, d: 0.055, v: 0.24, type: 'square', lp: 1500 }),
  right: (o, t) => tone(o, { f: 440, t, d: 0.055, v: 0.23, type: 'square', lp: 1700 }),
  rotL: (o, t) => tone(o, { f: 780, to: 480, t, d: 0.085, v: 0.2, type: 'triangle' }),
  rotR: (o, t) => tone(o, { f: 520, to: 880, t, d: 0.085, v: 0.2, type: 'triangle' }),
  soft: (o, t) => tone(o, { f: 240, t, d: 0.04, v: 0.16, type: 'triangle' }),
  drop: (o, t) => {
    hiss(o, { t, d: 0.13, v: 0.3, f: 3400, to: 500 })
    tone(o, { f: 190, to: 48, t: t + 0.03, d: 0.2, v: 0.5 })
  },

  // 블록은 딱딱하게 '탁', 젤리는 말랑하게 '뽀잉'
  lockBlock: (o, t) => {
    tone(o, { f: 250, to: 120, t, d: 0.075, v: 0.25, type: 'square', lp: 1200 })
    hiss(o, { t, d: 0.035, v: 0.3, f: 1900 })
  },
  lockJelly: (o, t) => {
    tone(o, { f: 170, to: 350, t, d: 0.08, v: 0.34 })
    tone(o, { f: 350, to: 220, t: t + 0.07, d: 0.12, v: 0.26 })
  },
  land: (o, t) => tone(o, { f: 460, to: 170, t, d: 0.1, v: 0.26 }),
  merge: (o, t, lv) => {
    const k = 1 + Math.min(lv, 5) * 0.13
    tone(o, { f: 330 * k, to: 760 * k, t, d: 0.1, v: 0.26 })
    tone(o, { f: 990 * k, to: 760 * k, t, d: 0.1, v: 0.14 })
    tone(o, { f: 1140 * k, t: t + 0.09, d: 0.12, v: 0.12, type: 'triangle' })
  },

  // 연쇄: 1연쇄 도, 2연쇄 레, 3연쇄 미…
  pop: (o, t, lv) => {
    const n = stepNote(lv)
    hiss(o, { t, d: 0.05, v: 0.26, f: 1500, q: 2 })
    tone(o, { f: hz(n - 12), to: hz(n), t, d: 0.07, v: 0.22 })
    ;[n, n + 4, n + 7].forEach((k, i) => bell(o, k, t + 0.03 + i * 0.055, 0.34, 0.2))
    if (lv >= 3) bell(o, n + 12, t + 0.2, 0.5, 0.18)
    if (lv >= 5) [n + 16, n + 19, n + 24].forEach((k, i) => bell(o, k, t + 0.26 + i * 0.05, 0.45, 0.13))
  },
  // 줄 삭제: '촤악' 쓸리는 소리 + 줄 수만큼 높은 음
  clear: (o, t, lv) => {
    const n = stepNote(lv)
    hiss(o, { t, d: 0.24, v: 0.22, f: 900, to: 6000 })
    tone(o, { f: hz(n), t, d: 0.13, v: 0.13, type: 'square', lp: 3200 })
    tone(o, { f: hz(n + 7), t: t + 0.08, d: 0.26, v: 0.14, type: 'square', lp: 3600 })
    bell(o, n + 12, t + 0.08, 0.36, 0.13)
  },
  sweep: (o, t) => {
    hiss(o, { t, d: 0.9, v: 0.32, f: 5200, type: 'highpass' })
    tone(o, { f: 130, to: 42, t, d: 0.4, v: 0.55 })
    ;[72, 76, 79, 84, 88, 91, 96].forEach((n, i) => bell(o, n, t + i * 0.055, 0.35, 0.19))
    for (const n of [84, 88, 91]) {
      tone(o, { f: hz(n), t: t + 0.42, d: 0.75, v: 0.1, type: 'square', lp: 3000 })
      bell(o, n + 12, t + 0.42, 0.9, 0.08)
    }
  },
  attack: (o, t, lv) => {
    const k = 1 + Math.min(lv, 10) * 0.05
    tone(o, { f: 170 * k, to: 880 * k, t, d: 0.26, v: 0.24, type: 'sawtooth', lp: 1900 })
    hiss(o, { t, d: 0.26, v: 0.14, f: 500, to: 3200 })
  },
  garbage: (o, t, lv) => {
    const v = Math.min(0.6, 0.38 + lv * 0.03)
    tone(o, { f: 120, to: 38, t, d: 0.34, v })
    hiss(o, { t, d: 0.28, v: 0.5, f: 420, type: 'lowpass' })
    tone(o, { f: 98, t, d: 0.18, v: 0.16, type: 'sawtooth', lp: 700 })
  },

  count: (o, t, lv) => bell(o, 67 + (3 - Math.min(lv, 3)) * 2, t, 0.22, 0.3),
  go: (o, t) => [79, 83, 86, 91].forEach((n) => bell(o, n, t, 0.6, 0.15)),
  speedUp: (o, t) => {
    for (let i = 0; i < 4; i++) tone(o, { f: 520 + i * 110, to: 780 + i * 160, t: t + i * 0.14, d: 0.13, v: 0.17, type: 'sawtooth', lp: 2600 })
  },
  ko: (o, t) => {
    tone(o, { f: 520, to: 70, t, d: 0.65, v: 0.24, type: 'sawtooth', lp: 1500 })
    tone(o, { f: 110, to: 36, t: t + 0.05, d: 0.5, v: 0.5 })
    hiss(o, { t, d: 0.4, v: 0.3, f: 700, type: 'lowpass' })
  },
  roundWin: (o, t) => {
    ;[67, 72, 76, 79].forEach((n, i) => bell(o, n + 5, t + i * 0.11, 0.4, 0.24))
    for (const n of [77, 81, 84]) tone(o, { f: hz(n), t: t + 0.48, d: 0.7, v: 0.09, type: 'square', lp: 2600 })
  },
  draw: (o, t) => [72, 71, 70, 69].forEach((n, i) => tone(o, { f: hz(n), t: t + i * 0.2, d: 0.2, v: 0.2, type: 'triangle' })),
  matchWin: (o, t) => {
    const brass = (n: number, at: number, d: number, v = 0.12) => {
      tone(o, { f: hz(n), t: t + at, d, v, type: 'sawtooth', lp: 2300, attack: 0.02 })
      tone(o, { f: hz(n - 12), t: t + at, d, v: v * 0.7, type: 'square', lp: 1400, attack: 0.02 })
    }
    ;[[67, 0], [67, 0.13], [67, 0.26]].forEach(([n, at]) => brass(n + 5, at, 0.13))
    ;[72, 76, 79].forEach((n) => brass(n + 5, 0.4, 0.5, 0.09))
    ;[70, 74, 77].forEach((n) => brass(n + 5, 0.88, 0.32, 0.09))
    ;[72, 76, 79, 84].forEach((n) => brass(n + 5, 1.22, 1.3, 0.085))
    for (const at of [0.4, 0.88, 1.22]) tone(o, { f: 140, to: 45, t: t + at, d: 0.3, v: 0.5 })
    hiss(o, { t: t + 1.22, d: 1.4, v: 0.24, f: 5000, type: 'highpass' })
    for (let i = 0; i < 12; i++) bell(o, [89, 93, 96, 101][i % 4], t + 1.3 + i * 0.09, 0.3, 0.06)
  },
}
