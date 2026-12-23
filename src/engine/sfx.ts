let ctx: AudioContext | null = null
let muted = false

export function setMuted(v: boolean): void {
  muted = v
}

export function isMuted(): boolean {
  return muted
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.08): void {
  if (!ctx) return
  const t0 = ctx.currentTime + start
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(vol, t0)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t0)
  osc.stop(t0 + dur + 0.02)
}

export type SfxName = 'pick' | 'tick' | 'go' | 'attack' | 'roundEnd' | 'win' | 'pop' | 'clear' | 'lock'

/** level: 연쇄 수나 줄 수. 높을수록 음이 올라간다. */
export function sfx(name: SfxName, level = 1): void {
  if (muted) return
  try {
    if (!ctx) ctx = new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    if (name === 'pick') tone(660, 0, 0.08, 'triangle')
    else if (name === 'tick') tone(440, 0, 0.1, 'square', 0.04)
    else if (name === 'go') {
      tone(880, 0, 0.25, 'square', 0.05)
    } else if (name === 'attack') {
      tone(300, 0, 0.1, 'sawtooth', 0.04)
      tone(500, 0.08, 0.12, 'sawtooth', 0.04)
    } else if (name === 'roundEnd') {
      tone(520, 0, 0.15, 'triangle')
      tone(390, 0.15, 0.25, 'triangle')
    } else if (name === 'pop') {
      const base = 440 * Math.pow(2, Math.min(level, 10) / 6)
      tone(base, 0, 0.14, 'triangle')
      tone(base * 1.5, 0.07, 0.2, 'triangle')
    } else if (name === 'clear') {
      for (let i = 0; i <= level; i++) tone(520 * Math.pow(2, i / 5), i * 0.05, 0.16, 'triangle')
    } else if (name === 'lock') {
      tone(170, 0, 0.06, 'triangle', 0.05)
    } else if (name === 'win') {
      ;[523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.25, 'triangle'))
    }
  } catch {
    /* 오디오를 쓸 수 없는 환경이면 조용히 넘어간다 */
  }
}
