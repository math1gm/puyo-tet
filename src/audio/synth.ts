/** 소리 파일 없이 Web Audio로 직접 소리를 만드는 기본 부품 */
export interface Out {
  ctx: BaseAudioContext
  dest: AudioNode
  noise: AudioBuffer
}

export function makeNoise(ctx: BaseAudioContext): AudioBuffer {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return b
}

/** 미디 음 번호 → 주파수 (60 = 도4) */
export const hz = (n: number): number => 440 * Math.pow(2, (n - 69) / 12)

interface ToneOpt {
  f: number
  /** 끝 음높이 (미끄러지는 소리) */
  to?: number
  t: number
  d: number
  v: number
  type?: OscillatorType
  attack?: number
  /** 저역 통과 필터 */
  lp?: number
}

export function tone(o: Out, p: ToneOpt): void {
  const { ctx } = o
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = p.type ?? 'sine'
  osc.frequency.setValueAtTime(p.f, p.t)
  if (p.to) osc.frequency.exponentialRampToValueAtTime(p.to, p.t + p.d)
  const a = p.attack ?? 0.004
  g.gain.setValueAtTime(0.0001, p.t)
  g.gain.exponentialRampToValueAtTime(p.v, p.t + a)
  g.gain.exponentialRampToValueAtTime(0.0001, p.t + Math.max(p.d, a + 0.01))
  let last: AudioNode = osc
  if (p.lp) {
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = p.lp
    last = last.connect(f)
  }
  last.connect(g).connect(o.dest)
  osc.start(p.t)
  osc.stop(p.t + Math.max(p.d, a + 0.01) + 0.03)
}

interface HissOpt {
  t: number
  d: number
  v: number
  f: number
  to?: number
  q?: number
  type?: BiquadFilterType
}

export function hiss(o: Out, p: HissOpt): void {
  const { ctx } = o
  const src = ctx.createBufferSource()
  src.buffer = o.noise
  src.loop = true
  const f = ctx.createBiquadFilter()
  f.type = p.type ?? 'bandpass'
  f.Q.value = p.q ?? 0.8
  f.frequency.setValueAtTime(p.f, p.t)
  if (p.to) f.frequency.exponentialRampToValueAtTime(p.to, p.t + p.d)
  const g = ctx.createGain()
  g.gain.setValueAtTime(p.v, p.t)
  g.gain.exponentialRampToValueAtTime(0.0001, p.t + p.d)
  src.connect(f).connect(g).connect(o.dest)
  src.start(p.t, Math.random() * 0.8)
  src.stop(p.t + p.d + 0.02)
}

/** 실로폰처럼 맑은 음 */
export function bell(o: Out, note: number, t: number, d: number, v: number): void {
  tone(o, { f: hz(note), t, d, v, type: 'triangle' })
  tone(o, { f: hz(note + 12), t, d: d * 0.6, v: v * 0.35 })
  tone(o, { f: hz(note + 19), t, d: d * 0.25, v: v * 0.14 })
}
