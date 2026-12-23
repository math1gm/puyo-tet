import { Music } from './music'
import { SFX } from './sfx'
import type { SfxName } from './sfx'
import { makeNoise } from './synth'
import type { Out } from './synth'

const SAVE_KEY = 'jelly-block-muted'
const MUSIC_VOL = 0.3
const SFX_VOL = 0.8
/** 같은 소리가 한꺼번에 겹쳐 시끄러워지지 않게 하는 최소 간격(초) */
const MIN_GAP: Partial<Record<SfxName, number>> = { soft: 0.075, left: 0.04, right: 0.04, land: 0.05, merge: 0.05 }

export type Side = 0 | 1

/** 효과음과 배경음악 전체. 브라우저 규칙 때문에 화면을 처음 누를 때 켜진다. */
class Sound {
  muted = false
  private ctx: AudioContext | null = null
  private master!: GainNode
  private musicBus!: GainNode
  private outs: Out[] = [] // 가운데, 왼쪽 선수, 오른쪽 선수
  private musicOut!: Out
  private music = new Music()
  private last = new Map<string, number>()
  private scene = ''

  constructor() {
    try {
      this.muted = localStorage.getItem(SAVE_KEY) === '1'
    } catch {
      /* 저장소를 못 쓰면 소리를 켠 상태로 시작 */
    }
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return
      void (document.hidden ? this.ctx.suspend() : this.ctx.resume())
    })
  }

  /** 화면을 누를 때마다 부른다. 처음이면 소리를 켜고 음악을 시작한다. */
  unlock(): void {
    try {
      if (!this.ctx) this.start(new AudioContext())
      if (this.ctx!.state !== 'running') void this.ctx!.resume()
    } catch {
      /* 소리를 쓸 수 없는 기기면 조용히 진행 */
    }
  }

  private start(ctx: AudioContext): void {
    this.ctx = ctx
    this.wire(ctx)
    window.setInterval(() => {
      if (ctx.state === 'running') this.music.schedule(this.musicOut, ctx.currentTime, ctx.currentTime + 0.25)
    }, 60)
  }

  private wire(ctx: BaseAudioContext): void {
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -10, ratio: 12, attack: 0.002, release: 0.15 })
    this.master = new GainNode(ctx, { gain: this.muted ? 0 : 1 })
    limiter.connect(this.master).connect(ctx.destination)
    const noise = makeNoise(ctx)
    const fx = new GainNode(ctx, { gain: SFX_VOL })
    fx.connect(limiter)
    // 왼쪽 선수 소리는 왼쪽 스피커, 오른쪽 선수 소리는 오른쪽 스피커에서 더 크게
    this.outs = [0, -0.55, 0.55].map((pan) => {
      const dest = new StereoPannerNode(ctx, { pan })
      dest.connect(fx)
      return { ctx, dest, noise }
    })
    this.musicBus = new GainNode(ctx, { gain: MUSIC_VOL })
    this.musicBus.connect(limiter)
    this.musicOut = { ctx, dest: this.musicBus, noise }
  }

  play(name: SfxName, level = 1, side?: Side, delay = 0): void {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const t = ctx.currentTime + 0.005 + delay
    const key = name + (side ?? '')
    if (t - (this.last.get(key) ?? -1) < (MIN_GAP[name] ?? 0.02)) return
    this.last.set(key, t)
    SFX[name](this.outs[side === undefined ? 0 : side + 1], t, level)
  }

  setMuted(v: boolean): void {
    this.muted = v
    if (this.ctx) this.master.gain.setTargetAtTime(v ? 0 : 1, this.ctx.currentTime, 0.02)
    try {
      localStorage.setItem(SAVE_KEY, v ? '1' : '0')
    } catch {
      /* 저장하지 못해도 이번에는 적용된다 */
    }
  }

  /** 장면에 맞게 음악을 바꾼다. 승패 소리가 날 때는 음악을 줄인다. */
  setScene(phase: string, tempo: number): void {
    this.music.tempo = tempo
    if (!this.ctx || phase === this.scene) return
    this.scene = phase
    const playing = phase === 'play' || phase === 'countdown'
    if (phase === 'countdown') this.music.restart()
    this.music.full = playing
    const g = this.musicBus.gain
    const now = this.ctx.currentTime
    g.cancelScheduledValues(now)
    if (phase === 'roundEnd') g.setTargetAtTime(MUSIC_VOL * 0.2, now, 0.05)
    else if (phase === 'matchEnd') {
      g.setTargetAtTime(0, now, 0.05)
      g.setTargetAtTime(MUSIC_VOL * 0.8, now + 2.8, 0.5)
    } else g.setTargetAtTime(playing ? MUSIC_VOL : MUSIC_VOL * 0.85, now, 0.15)
  }
}

export const sound = new Sound()
