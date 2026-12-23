import { Match, PICK_MS, ROUND_LIMIT_MS } from '../engine/match'
import type { Play, Side } from '../engine/match'
import { sound } from '../audio/sound'
import { GARBAGE_RATE, KIND_LABEL } from '../engine/types'
import type { Action, Kind } from '../engine/types'
import { paintBackground } from './background'
import { BoardView, BW, BX, BY, NW, NX, SIDE } from './boardView'
import { circle, drawIcon, label, loadFont, rr, Sprites, star, vgrad } from './draw'
import type { IconKind } from './draw'
import { Fx } from './fx'
import { drawMascot } from './mascots'
import type { Mood } from './mascots'
import { drawJelly, drawPiece } from './pieces'

/** 화면 전체(버튼·메뉴 포함)를 캔버스 하나에 직접 그린다. 좌표는 1920×1080 기준. */
const VW = 1920
const VH = 1080

const PAD_B = 150
const PAD_GAP = 20
const PAD_X = [40, 1560]
const PAD_Y = 350
const CX = VW / 2
/** 큰 전자칠판(4K)에서도 느려지지 않게 그리는 픽셀 수를 제한한다 */
const MAX_PIXELS = 2560 * 1440

const SIDE_NAME = ['왼쪽 선수', '오른쪽 선수']

const KEYMAP: Record<string, [Side, Action]> = {
  KeyA: [0, 'left'],
  KeyD: [0, 'right'],
  KeyS: [0, 'down'],
  KeyW: [0, 'drop'],
  KeyQ: [0, 'rotL'],
  KeyE: [0, 'rotR'],
  ArrowLeft: [1, 'left'],
  ArrowRight: [1, 'right'],
  ArrowDown: [1, 'down'],
  ArrowUp: [1, 'drop'],
  Comma: [1, 'rotL'],
  Period: [1, 'rotR'],
}

const PAD_BUTTONS: { a: Action; label: string; icon: IconKind }[] = [
  { a: 'rotL', label: '왼쪽 회전', icon: 'rotL' },
  { a: 'rotR', label: '오른쪽 회전', icon: 'rotR' },
  { a: 'left', label: '왼쪽', icon: 'left' },
  { a: 'right', label: '오른쪽', icon: 'right' },
  { a: 'down', label: '빨리 내리기', icon: 'down' },
  { a: 'drop', label: '바로 내리기', icon: 'drop' },
]

interface Hit {
  id: string
  x: number
  y: number
  w: number
  h: number
  hold?: { p: Side; a: Action }
}

const sfx: Play = (n, level, side, delay) => sound.play(n, level, side, delay)

const contains = (h: Hit, x: number, y: number) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h

export class GameUi {
  readonly m: Match
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private hits: Hit[] = []
  private pressedIds = new Set<string>()
  private pointers = new Map<number, { hit: Hit | null }>()
  private scale = 1
  private offX = 0
  private offY = 0
  private dpr = 1
  private raf = 0
  private last = 0
  private homeArmedUntil = 0
  private cleanups: (() => void)[] = []
  private sp = new Sprites()
  private fx = new Fx()
  private views = [new BoardView(0), new BoardView(1)] as const
  private bg: HTMLCanvasElement | null = null
  private shownPhase = ''
  private calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.m = new Match(sfx)
    canvas.style.touchAction = 'none'

    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(type, fn as EventListener)
      this.cleanups.push(() => el.removeEventListener(type, fn as EventListener))
    }
    on(canvas, 'pointerdown', (e) => this.onDown(e))
    on(canvas, 'pointermove', (e) => this.onMove(e))
    on(canvas, 'pointerup', (e) => this.onUp(e, true))
    on(canvas, 'pointercancel', (e) => this.onUp(e, false))
    on(canvas, 'contextmenu', (e) => e.preventDefault())

    const win = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void) => {
      window.addEventListener(type, fn as EventListener)
      this.cleanups.push(() => window.removeEventListener(type, fn as EventListener))
    }
    win('resize', () => this.resize())
    win('keydown', (e) => this.onKey(e, true))
    win('keyup', (e) => this.onKey(e, false))
    win('blur', () => this.m.releaseAll())

    void loadFont().then(() => this.resize())
    this.resize()
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }

  dispose(): void {
    cancelAnimationFrame(this.raf)
    this.cleanups.forEach((f) => f())
    this.cleanups = []
  }

  // ---------- 입력 ----------

  private resize(): void {
    const cssW = this.canvas.clientWidth
    const cssH = this.canvas.clientHeight
    if (!cssW || !cssH) return
    this.dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (cssW * cssH)))
    this.canvas.width = Math.round(cssW * this.dpr)
    this.canvas.height = Math.round(cssH * this.dpr)
    this.scale = Math.min(cssW / VW, cssH / VH)
    this.offX = (cssW - VW * this.scale) / 2
    this.offY = (cssH - VH * this.scale) / 2
    this.sp.reset(this.scale * this.dpr)
    // 배경은 16:9가 아니어도 빈 띠 없이 화면을 꽉 채운다
    const bg = document.createElement('canvas')
    bg.width = this.canvas.width
    bg.height = this.canvas.height
    const g = bg.getContext('2d')!
    const k = Math.max(bg.width / VW, bg.height / VH)
    g.setTransform(k, 0, 0, k, (bg.width - VW * k) / 2, (bg.height - VH * k) / 2)
    paintBackground(g)
    this.bg = bg
  }

  private toV(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect()
    return { x: (e.clientX - r.left - this.offX) / this.scale, y: (e.clientY - r.top - this.offY) / this.scale }
  }

  private syncPressed(): void {
    this.pressedIds.clear()
    for (const p of this.pointers.values()) if (p.hit) this.pressedIds.add(p.hit.id)
  }

  private onDown(e: PointerEvent): void {
    e.preventDefault()
    sound.unlock()
    const { x, y } = this.toV(e)
    const hit = [...this.hits].reverse().find((h) => contains(h, x, y)) ?? null
    this.pointers.set(e.pointerId, { hit })
    if (hit?.hold) this.m.press(hit.hold.p, hit.hold.a, true)
    this.syncPressed()
  }

  /** 손가락이 버튼 밖으로 나가면 입력을 취소한다(소매·손목 오터치 방지) */
  private onMove(e: PointerEvent): void {
    const ptr = this.pointers.get(e.pointerId)
    if (!ptr?.hit) return
    const { x, y } = this.toV(e)
    if (contains(ptr.hit, x, y)) return
    if (ptr.hit.hold) this.m.press(ptr.hit.hold.p, ptr.hit.hold.a, false)
    ptr.hit = null
    this.syncPressed()
  }

  private onUp(e: PointerEvent, ok: boolean): void {
    sound.unlock() // 터치 화면은 손을 뗄 때 소리 사용이 허락된다
    const ptr = this.pointers.get(e.pointerId)
    this.pointers.delete(e.pointerId)
    if (ptr?.hit) {
      if (ptr.hit.hold) this.m.press(ptr.hit.hold.p, ptr.hit.hold.a, false)
      else if (ok) {
        const { x, y } = this.toV(e)
        if (contains(ptr.hit, x, y)) this.activate(ptr.hit.id)
      }
    }
    this.syncPressed()
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    sound.unlock()
    const k = KEYMAP[e.code]
    if (!k) return
    e.preventDefault()
    if (down && e.repeat) return
    this.m.press(k[0], k[1], down)
  }

  private activate(id: string): void {
    const m = this.m
    if (id === 'menu:start') {
      sfx('button')
      m.newMatch()
    } else if (id === 'sound') {
      sound.setMuted(!sound.muted)
      sfx('button')
    } else if (id === 'home') {
      const now = performance.now()
      if (m.phase === 'countdown' || m.phase === 'play') {
        if (now >= this.homeArmedUntil) {
          this.homeArmedUntil = now + 2500
          sfx('button')
          return
        }
      }
      sfx('home')
      m.goMenu()
    } else if (id === 'end:again') {
      sfx('button')
      m.newMatch()
    } else if (id === 'end:menu') {
      sfx('home')
      m.goMenu()
    } else if (id.startsWith('pick:')) {
      const [, p, what] = id.split(':')
      if (what === 'ready') m.toggleReady(Number(p) as Side)
      else m.choose(Number(p) as Side, what as Kind)
    }
  }

  // ---------- 그리기 ----------

  private frame = (now: number): void => {
    const dt = Math.min(now - this.last, 50)
    this.last = now
    this.m.update(dt)
    this.step(dt)
    this.draw(now)
    this.raf = requestAnimationFrame(this.frame)
  }

  /** 엔진 신호를 읽어 연출을 진행한다 */
  private step(dt: number): void {
    const m = this.m
    sound.setScene(m.phase, m.phase === 'play' && m.speed() > 1 ? Math.min(1.2 + (m.speed() - 2) * 0.1, 1.5) : 1)
    if (m.phase !== this.shownPhase) {
      if (m.phase === 'countdown' || m.phase === 'menu' || m.phase === 'pick') {
        this.fx.clear()
        this.views.forEach((v) => v.reset())
      }
      if (m.phase === 'roundEnd' && !this.calm) this.fx.confetti(VW, 60)
      if (m.phase === 'matchEnd' && !this.calm) this.fx.confetti(VW, 150)
      this.shownPhase = m.phase
    }
    if (m.boards) {
      for (const p of [0, 1] as const) this.views[p].update(dt, m.boards[p], this.fx, sfx)
      for (const a of m.attacks) {
        const to = (1 - a.from) as Side
        const x = BX[a.from] + BW / 2
        // 상쇄했으면 내 경고 칸으로, 보냈으면 상대 경고 칸으로 날아간다
        const target = a.sent > 0 ? to : a.from
        const size = Math.min(26 + (a.made / GARBAGE_RATE) * 4, 64)
        this.fx.orb(x, BY + 330, NX[target] + NW / 2, 562, size, SIDE[a.from].glow, () => {
          this.fx.burst(NX[target] + NW / 2, 562, SIDE[a.from].glow, 12, 260)
        })
      }
    }
    m.attacks.length = 0
    this.fx.update(dt)
  }

  private hit(id: string, x: number, y: number, w: number, h: number, hold?: Hit['hold']): boolean {
    this.hits.push({ id, x, y, w, h, hold })
    return this.pressedIds.has(id)
  }

  private draw(now: number): void {
    const c = this.ctx
    c.setTransform(1, 0, 0, 1, 0, 0)
    if (this.bg) c.drawImage(this.bg, 0, 0)
    c.setTransform(this.dpr * this.scale, 0, 0, this.dpr * this.scale, this.dpr * this.offX, this.dpr * this.offY)
    this.hits = []
    if (!this.calm) this.drawLights(now)

    const ph = this.m.phase
    if (ph === 'menu') this.drawMenu(now)
    else if (ph === 'pick') this.drawPick(now)
    else {
      this.drawGame(now)
      if (ph === 'countdown') this.drawCountdown()
      else if (ph === 'roundEnd') this.drawRoundEnd()
      else if (ph === 'matchEnd') this.drawMatchEnd(now)
    }
  }

  /** 천천히 움직이는 무대 조명 */
  private drawLights(now: number): void {
    const c = this.ctx
    const beam = this.sp.get('light', 300, 900, (g) => {
      g.fillStyle = vgrad(g, 0, 900, 'rgba(255,240,200,0)', 'rgba(255,238,200,0.1)', 'rgba(255,235,190,0.2)', 'rgba(255,235,190,0)')
      g.beginPath()
      g.moveTo(130, 900)
      g.lineTo(0, 0)
      g.lineTo(300, 0)
      g.lineTo(170, 900)
      g.fill()
    })
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (const [x, ph, base] of [[380, 0, -0.35], [820, 2, 0.12], [1100, 4, -0.12], [1540, 1, 0.35]]) {
      c.save()
      c.translate(x, 960)
      c.rotate(base + Math.sin(now / 2600 + ph) * 0.2)
      c.drawImage(beam, -150, -900, 300, 900)
      c.restore()
    }
    c.restore()
  }

  /** 사탕처럼 두꺼운 버튼 */
  private candy(key: string, x: number, y: number, w: number, h: number, r: number, cols: [string, string, string], pressed: boolean): number {
    const d = 11
    const off = pressed ? 8 : 0
    const pad = 12
    this.sp.draw(this.ctx, `candy|${key}|${w}|${h}|${pressed}`, x - pad, y - pad, w + pad * 2, h + d + pad * 2, (g) => {
      g.translate(pad, pad)
      g.shadowColor = 'rgba(12,2,50,0.5)'
      g.shadowBlur = 10
      g.shadowOffsetY = 4
      rr(g, 0, off, w, h + d - off, r)
      g.fillStyle = cols[2]
      g.fill()
      g.shadowColor = 'transparent'
      rr(g, 0, off, w, h, r)
      g.fillStyle = '#ffffff'
      g.fill()
      rr(g, 5, off + 5, w - 10, h - 10, r - 5)
      g.fillStyle = vgrad(g, off, off + h, cols[0], cols[1])
      g.fill()
      rr(g, w * 0.13, off + 12, w * 0.74, h * 0.2, h * 0.1)
      g.fillStyle = 'rgba(255,255,255,0.38)'
      g.fill()
    })
    return off
  }

  private card(key: string, x: number, y: number, w: number, h: number, fill: [string, string], border = '#ffffff'): void {
    this.sp.draw(this.ctx, `card|${key}|${w}|${h}`, x - 16, y - 16, w + 32, h + 36, (g) => {
      g.translate(16, 16)
      g.shadowColor = 'rgba(12,2,50,0.55)'
      g.shadowBlur = 14
      g.shadowOffsetY = 6
      rr(g, 0, 0, w, h, 34)
      g.fillStyle = border
      g.fill()
      g.shadowColor = 'transparent'
      rr(g, 6, 6, w - 12, h - 12, 28)
      g.fillStyle = vgrad(g, 0, h, fill[0], fill[1])
      g.fill()
    })
  }

  /** 배경음악과 효과음을 한 번에 켜고 끄는 버튼 */
  private soundButton(cx: number, y: number, w: number, h: number, long = true): void {
    const x = cx - w / 2
    const pressed = this.hit('sound', x, y, w, h)
    const cols: [string, string, string] = sound.muted ? ['#b9bdd0', '#6b7190', '#343a52'] : ['#c9a2ff', '#7b3fe0', '#3c1590']
    const off = this.candy(sound.muted ? 'snd0' : 'snd1', x, y, w, h, h / 2, cols, pressed)
    drawIcon(this.ctx, sound.muted ? 'mute' : 'sound', x + h * 0.56, y + h / 2 + off, h * 0.48, '#ffffff')
    const s = long ? (sound.muted ? '소리 켜기' : '소리 끄기') : sound.muted ? '꺼짐' : '켜짐'
    label(this.ctx, this.sp, s, x + h * 0.9 + (w - h * 1.1) / 2, y + h / 2 + off, long ? 36 : 28, { fill: '#ffffff', stroke: cols[2], sw: 4 })
  }

  private logo(y: number, k: number, now: number): void {
    const c = this.ctx
    const bob = this.calm ? 0 : Math.sin(now / 600) * 6
    c.save()
    c.translate(CX, y + bob)
    c.scale(k, k)
    label(c, this.sp, '젤리', -300, 0, 210, { fill: ['#ffe3ee', '#ff5c8a'], stroke: '#a80d49', sw: 14, outer: '#ffffff', ow: 11 })
    label(c, this.sp, '블록', 300, 0, 210, { fill: ['#e0f5ff', '#3d9dff'], stroke: '#123f9e', sw: 14, outer: '#ffffff', ow: 11 })
    this.versus(0, 6, 1.15)
    c.restore()
  }

  private versus(x: number, y: number, k: number): void {
    const c = this.ctx
    c.save()
    c.translate(x, y)
    c.scale(k, k)
    this.sp.draw(c, 'vs-star', -110, -110, 220, 220, (g) => {
      star(g, 110, 110, 106, 0.62, 10, -0.2)
      g.fillStyle = '#ffffff'
      g.fill()
      star(g, 110, 110, 95, 0.62, 10, -0.2)
      g.fillStyle = vgrad(g, 10, 200, '#8a4bff', '#3a12a8')
      g.fill()
    })
    c.rotate(-0.07)
    label(c, this.sp, 'VS', 0, 0, 86, { fill: ['#fff7a8', '#ff8a1f'], stroke: '#8c1a0e', sw: 8, outer: '#ffffff', ow: 5 })
    c.restore()
  }

  private drawMenu(now: number): void {
    const c = this.ctx
    drawMascot(c, 0, 285, 900, 2.35, 'happy', this.calm ? 200 : now * 0.45)
    drawMascot(c, 1, VW - 285, 900, 2.35, 'happy', this.calm ? 200 : now * 0.45 + 300)
    this.logo(270, 1, now)
    this.card('rules', CX - 440, 450, 880, 306, ['rgba(44,20,110,0.94)', 'rgba(28,10,78,0.94)'])
    const lines = [
      '한 경기는 최대 3판, 먼저 2판을 이기면 승리!',
      `판마다 ${KIND_LABEL.puyo}와 ${KIND_LABEL.tetris} 중 하나를 골라요.`,
      '연쇄와 줄 지우기로 상대에게 방해를 보내요.',
      '끝까지 버틴 사람이 이겨요. 90초 뒤엔 속도 2배!',
    ]
    lines.forEach((l, i) => {
      c.fillStyle = ['#ff7ba6', '#ffd23f', '#7bea55', '#5cb6ff'][i]
      star(c, CX - 385, 508 + i * 64, 17)
      c.fill()
      label(c, this.sp, l, CX - 350, 509 + i * 64, 36, { fill: '#ffffff' }, 'left')
    })
    const w = 520
    const h = 150
    const pressed = this.hit('menu:start', CX - w / 2, 812, w, h)
    const off = this.candy('start', CX - w / 2, 812, w, h, 75, ['#ffe46b', '#ff9a1f', '#a84300'], pressed)
    label(c, this.sp, '시작하기', CX, 812 + h / 2 + off, 80, { fill: '#ffffff', stroke: '#a84300', sw: 8 })
    this.soundButton(CX, 28, 250, 80)
  }

  private kindCard(p: Side, kind: Kind, x: number, y: number, w: number, h: number, now: number): void {
    const c = this.ctx
    const m = this.m
    const on = m.choice[p] === kind
    const locked = m.ready[p]
    const pressed = !locked && this.hit(`pick:${p}:${kind}`, x, y, w, h)
    const s = SIDE[p]
    c.save()
    c.globalAlpha = locked && !on ? 0.65 : 1
    const cx = x + w / 2
    const cy = y + h / 2
    c.translate(cx, cy)
    const k = pressed ? 0.95 : on ? 1.05 : 0.97
    c.scale(k, k)
    c.translate(-cx, -cy)
    if (on) this.card(`on${p}`, x, y, w, h, [s.hi, s.lo])
    else this.card('off', x, y, w, h, ['#4a2a96', '#2b1266'], '#b9a4ea')
    const wob = on && !this.calm ? Math.sin(now / 180) * 6 : 0
    if (kind === 'puyo') {
      drawJelly(c, this.sp, 1, cx - 82, cy - 118 + wob, 82, 2)
      drawJelly(c, this.sp, 1, cx, cy - 118 + wob, 82, 8)
      drawJelly(c, this.sp, 3, cx - 82, cy - 36 + wob, 82)
      drawJelly(c, this.sp, 4, cx, cy - 36 + wob, 82)
    } else {
      drawPiece(c, this.sp, 3, cx, cy - 72 + wob, 50)
      drawPiece(c, this.sp, 1, cx, cy + 14 + wob, 50)
    }
    label(c, this.sp, KIND_LABEL[kind], cx, y + h - 58, 46, { fill: '#ffffff', stroke: on ? s.edge : '#1b0a48', sw: 6 })
    c.restore()
  }

  private nameTag(p: Side, x: number, y: number, size: number): void {
    label(this.ctx, this.sp, SIDE_NAME[p], x, y, size, {
      fill: ['#ffffff', SIDE[p].hi],
      stroke: SIDE[p].lo,
      sw: size * 0.13,
      outer: '#ffffff',
      ow: size * 0.07,
    })
  }

  private drawPick(now: number): void {
    const c = this.ctx
    const m = this.m
    for (const p of [0, 1] as const) {
      const cx = p === 0 ? 425 : VW - 425
      const mood: Mood = m.ready[p] ? 'happy' : 'idle'
      drawMascot(c, p, cx + (p === 0 ? -205 : 205), 300, 1.15, mood, now)
      this.nameTag(p, cx + (p === 0 ? 60 : -60), 220, 74)
      this.kindCard(p, 'puyo', cx - 300, 330, 285, 380, now)
      this.kindCard(p, 'tetris', cx + 15, 330, 285, 380, now)
      const rw = 420
      const rh = 130
      const ry = 780
      const enabled = m.choice[p] !== null
      const pressed = enabled && this.hit(`pick:${p}:ready`, cx - rw / 2, ry, rw, rh)
      const cols: [string, string, string] = m.ready[p] ? ['#b9f77c', '#2fb344', '#0c5a2a'] : ['#ffe46b', '#ff9a1f', '#a84300']
      c.save()
      c.globalAlpha = enabled ? 1 : 0.45
      const off = this.candy(m.ready[p] ? 'rdy1' : 'rdy0', cx - rw / 2, ry, rw, rh, 65, cols, pressed)
      label(c, this.sp, m.ready[p] ? '준비 완료!' : '준비', cx, ry + rh / 2 + off, 60, { fill: '#ffffff', stroke: cols[2], sw: 7 })
      c.restore()
    }
    const sec = Math.max(0, Math.ceil(m.pickMs / 1000))
    this.card('pickmid', CX - 165, 200, 330, 560, ['rgba(60,26,140,0.95)', 'rgba(32,12,88,0.95)'])
    label(c, this.sp, `${m.round}번째 판`, CX, 262, 46, { fill: '#ffe46b' })
    const hot = sec <= 3
    label(c, this.sp, String(sec), CX, 415, 220, {
      fill: hot ? ['#ffe0d6', '#ff4a4a'] : ['#ffffff', '#ffd84a'],
      stroke: hot ? '#8c0a26' : '#b34700',
      sw: 11,
    })
    rr(c, CX - 125, 545, 250, 26, 13)
    c.fillStyle = '#1a0a4a'
    c.fill()
    rr(c, CX - 121, 549, Math.max(18, 242 * Math.max(0, m.pickMs / PICK_MS)), 18, 9)
    c.fillStyle = hot ? '#ff5c5c' : '#7bea55'
    c.fill()
    const [k0, k1] = m.choice
    if (k0 && k1 && k0 !== k1) {
      label(c, this.sp, KIND_LABEL[k0], CX, 616, 38, { fill: SIDE[0].hi })
      label(c, this.sp, '대', CX, 656, 26, { fill: '#ffffff' })
      label(c, this.sp, KIND_LABEL[k1], CX, 696, 38, { fill: SIDE[1].hi })
    } else {
      label(c, this.sp, k0 && k1 ? `${KIND_LABEL[k0]} 대결!` : '고르는 중…', CX, 632, 40, { fill: '#ffffff' })
      label(c, this.sp, '못 고르면 랜덤!', CX, 690, 28, { fill: '#cbb8ff' })
    }
    this.soundButton(CX, 800, 250, 84)
  }

  private drawPad(p: Side, enabled: boolean): void {
    const c = this.ctx
    const s = SIDE[p]
    this.nameTag(p, PAD_X[p] + PAD_B + PAD_GAP / 2, PAD_Y - 58, 46)
    PAD_BUTTONS.forEach((b, i) => {
      const x = PAD_X[p] + (i % 2) * (PAD_B + PAD_GAP)
      const y = PAD_Y + Math.floor(i / 2) * (PAD_B + PAD_GAP + 8)
      const pressed = enabled && this.hit(`pad:${p}:${b.a}`, x, y, PAD_B, PAD_B, { p, a: b.a })
      const drop = b.a === 'drop'
      const cols: [string, string, string] = drop ? ['#ffe46b', '#ff9a1f', '#a84300'] : [s.hi, s.lo, s.edge]
      const off = this.candy(drop ? 'pad-drop' : `pad${p}`, x, y, PAD_B, PAD_B, 38, cols, pressed)
      drawIcon(c, b.icon, x + PAD_B / 2, y + 64 + off, 70, '#ffffff')
      label(c, this.sp, b.label, x + PAD_B / 2, y + PAD_B - 26 + off, 25, { fill: '#ffffff', stroke: cols[2], sw: 4 })
    })
  }

  private drawGame(now: number): void {
    const c = this.ctx
    const m = this.m
    if (!m.boards) return
    const over = m.phase === 'roundEnd' || m.phase === 'matchEnd'
    for (const p of [0, 1] as const) {
      const b = m.boards[p]
      const res = over && m.lastWinner !== -1 ? (m.lastWinner === p ? 'win' : 'lose') : null
      const mood = this.views[p].mood(b, res)
      drawMascot(c, p, BX[p] + (p === 0 ? 88 : BW - 88), BY - 16, 0.98, mood, now)
      this.bubble(p, KIND_LABEL[b.kind], BX[p] + (p === 0 ? 266 : BW - 266), 112, mood === 'happy', now)
      this.views[p].draw(c, this.sp, b, now, this.calm)
      this.drawPad(p, m.phase === 'play')
    }
    this.drawHud(now)
    for (const p of [0, 1] as const) this.views[p].drawExtras(c, this.sp, m.boards[p], now)
    this.fx.draw(c, this.sp)
    this.drawFastBanner()
    if (m.phase === 'play') for (const p of [0, 1] as const) this.views[p].drawPopup(c, this.sp, m.boards[p])
  }

  /** 캐릭터 옆 종목 말풍선 */
  private bubble(p: Side, s: string, x: number, y: number, excited: boolean, now: number): void {
    const c = this.ctx
    c.save()
    c.translate(x, y)
    const k = excited && !this.calm ? 1.06 + Math.sin(now / 90) * 0.04 : 1
    c.scale(k, k)
    c.rotate(p === 0 ? -0.05 : 0.05)
    this.sp.draw(c, `bub${p}`, -120, -62, 240, 130, (g) => {
      const paint = (o: number) => {
        rr(g, 8 + o, 8 + o, 224 - o * 2, 92 - o * 2, 40)
        g.fill()
        g.beginPath()
        g.moveTo(p === 0 ? 40 : 200, 78)
        g.lineTo(p === 0 ? 6 + o : 234 - o, 118 - o * 2)
        g.lineTo(p === 0 ? 84 : 156, 94 - o)
        g.fill()
      }
      g.fillStyle = '#ffffff'
      paint(0)
      g.fillStyle = vgrad(g, 8, 110, SIDE[p].hi, SIDE[p].mid)
      paint(6)
    })
    label(c, this.sp, s, 0, -8, 43, { fill: '#ffffff', stroke: SIDE[p].edge, sw: 6 })
    c.restore()
  }

  private drawHud(now: number): void {
    const c = this.ctx
    const m = this.m
    this.versus(CX, 96, 0.92)

    this.card('timer', CX - 145, 632, 290, 132, ['rgba(60,26,140,0.95)', 'rgba(32,12,88,0.95)'])
    if (m.roundMs >= ROUND_LIMIT_MS) {
      const k = 1 + 0.05 * Math.sin(now / 120)
      c.save()
      c.translate(CX, 698)
      c.scale(k, k)
      label(c, this.sp, `속도 ×${m.speed().toFixed(1)}`, 0, 0, 58, { fill: ['#fff3a0', '#ff6a3d'], stroke: '#8c0a26', sw: 7 })
      c.restore()
    } else {
      const left = Math.ceil((ROUND_LIMIT_MS - m.roundMs) / 1000)
      label(c, this.sp, '속도 2배까지', CX, 662, 25, { fill: '#d9c9ff' })
      const hot = left <= 10
      label(c, this.sp, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, CX, 714, 66, {
        fill: hot ? ['#ffe0d6', '#ff4a4a'] : ['#ffffff', '#ffe46b'],
      })
    }

    this.soundButton(CX - 74, 806, 142, 78, false)
    const armed = performance.now() < this.homeArmedUntil && (m.phase === 'play' || m.phase === 'countdown')
    const pressed = this.hit('home', CX + 4, 806, 142, 78)
    const cols: [string, string, string] = armed ? ['#ff9a8a', '#e0213f', '#7a0a20'] : ['#c9a2ff', '#7b3fe0', '#3c1590']
    const off = this.candy(armed ? 'home1' : 'home0', CX + 4, 806, 142, 78, 39, cols, pressed)
    label(c, this.sp, armed ? '한 번 더!' : '처음으로', CX + 75, 845 + off, 29, { fill: '#ffffff', stroke: cols[2], sw: 4 })

    // 승리 별
    this.card('win', CX - 172, 936, 344, 98, ['#33156f', '#1b0a48'])
    label(c, this.sp, '승', CX, 985, 46, { fill: '#ffffff' })
    ;[-122, -66, 66, 122].forEach((dx, i) => {
      const got = i < 2 ? i < m.wins[0] : 3 - i < m.wins[1]
      this.sp.draw(c, `win${got}`, CX + dx - 32, 953, 64, 64, (g) => {
        star(g, 32, 34, 28)
        g.lineJoin = 'round'
        g.lineWidth = 6
        g.strokeStyle = got ? '#ffffff' : '#7a62b8'
        g.stroke()
        g.fillStyle = got ? vgrad(g, 6, 58, '#fff3a0', '#ffa51f') : '#2a1160'
        g.fill()
      })
    })
  }

  private drawFastBanner(): void {
    const c = this.ctx
    const m = this.m
    const sinceFast = m.roundMs - ROUND_LIMIT_MS
    if (sinceFast >= 0 && sinceFast < 1700 && m.phase === 'play') {
      c.save()
      c.globalAlpha = Math.min(1, (1700 - sinceFast) / 300, sinceFast / 120 + 0.2)
      this.bigText('속도 2배!', CX, 440, 130, ['#fff3a0', '#ff5a3d'], '#8c0a26')
      c.restore()
    }
  }

  private bigText(s: string, x: number, y: number, size: number, fill: [string, string], stroke: string): void {
    label(this.ctx, this.sp, s, x, y, size, { fill, stroke, sw: size * 0.09, outer: '#ffffff', ow: size * 0.055 })
  }

  private drawCountdown(): void {
    const c = this.ctx
    const ms = this.m.countMs
    const n = Math.max(1, Math.ceil(ms / 1000))
    const t = 1 - (ms - (n - 1) * 1000) / 1000
    c.save()
    c.translate(CX, VH / 2 - 60)
    const k = t < 0.2 ? 1.7 - (t / 0.2) * 0.7 : 1
    c.scale(k, k)
    c.globalAlpha = Math.min(1, t * 6, (1 - t) * 6 + 0.1)
    this.bigText(String(n), 0, 0, 330, ['#fff7a8', '#ff8a1f'], '#a3231a')
    c.restore()
  }

  private drawRoundEnd(): void {
    const c = this.ctx
    const w = this.m.lastWinner
    const y = 500
    this.sp.draw(c, `band${w}`, -200, y - 160, VW + 400, 320, (g) => {
      g.fillStyle = 'rgba(255,255,255,0.95)'
      g.fillRect(0, 30, VW + 400, 260)
      g.fillStyle = w === -1 ? vgrad(g, 40, 280, '#7b4fe0', '#3c1590') : vgrad(g, 40, 280, SIDE[w].mid, SIDE[w].lo)
      g.fillRect(0, 40, VW + 400, 240)
    })
    if (w === -1) this.bigText('동시에 탈락! 이 판은 다시 해요', CX, y, 92, ['#ffffff', '#e4d6ff'], '#2a0f6e')
    else this.bigText(`${SIDE_NAME[w]} 승리!`, CX, y, 150, ['#ffffff', '#fff0a0'], SIDE[w].edge)
  }

  private drawMatchEnd(now: number): void {
    const c = this.ctx
    const w = this.m.matchWinner ?? 0
    c.fillStyle = 'rgba(24,6,72,0.8)'
    c.fillRect(-VW, -VH, VW * 3, VH * 3)
    // 뒤에서 퍼지는 빛
    c.save()
    c.translate(CX, 560)
    c.rotate(this.calm ? 0 : now / 9000)
    c.fillStyle = 'rgba(255,226,120,0.13)'
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6)
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(-130, -1100)
      c.lineTo(130, -1100)
      c.fill()
    }
    c.restore()
    c.fillStyle = 'rgba(255,240,190,0.25)'
    circle(c, CX, 490, 225)
    c.fill()
    drawMascot(c, w, CX, 700, 1.95, 'happy', now)
    this.bigText(`${SIDE_NAME[w]} 우승!`, CX, 170, 150, ['#fff7a8', '#ffa51f'], '#a3231a')
    label(c, this.sp, `${this.m.wins[0]} : ${this.m.wins[1]}`, CX, 770, 84, { fill: '#ffffff', stroke: '#3c1590', sw: 8 })
    this.soundButton(VW - 175, 36, 250, 84)
    const bw = 420
    const bh = 140
    const by = 860
    const pa = this.hit('end:again', CX - bw - 25, by, bw, bh)
    const o1 = this.candy('again', CX - bw - 25, by, bw, bh, 70, ['#ffe46b', '#ff9a1f', '#a84300'], pa)
    label(c, this.sp, '한 번 더!', CX - bw / 2 - 25, by + bh / 2 + o1, 66, { fill: '#ffffff', stroke: '#a84300', sw: 7 })
    const pm = this.hit('end:menu', CX + 25, by, bw, bh)
    const o2 = this.candy('tomenu', CX + 25, by, bw, bh, 70, ['#c9a2ff', '#7b3fe0', '#3c1590'], pm)
    label(c, this.sp, '처음으로', CX + bw / 2 + 25, by + bh / 2 + o2, 66, { fill: '#ffffff', stroke: '#3c1590', sw: 7 })
    this.fx.draw(c, this.sp)
  }
}
