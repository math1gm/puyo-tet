import { Match, PICK_MS, ROUND_LIMIT_MS } from '../engine/match'
import type { Side } from '../engine/match'
import { CANVAS_H, drawBoard } from '../engine/render'
import { isMuted, setMuted, sfx } from '../engine/sfx'
import { KIND_LABEL } from '../engine/types'
import type { Action, Kind } from '../engine/types'
import { drawIcon, drawKindIcon, rr, text } from './draw'
import type { IconKind } from './draw'

/** 화면 전체(버튼·메뉴 포함)를 캔버스 하나에 직접 그린다. 좌표는 1920×1080 기준. */
const VW = 1920
const VH = 1080

const PAD_B = 150
const PAD_GAP = 20
const PAD_X = [40, 1560]
const PAD_Y = (VH - (3 * PAD_B + 2 * PAD_GAP)) / 2
const BOARD_S = 1.15
const BOARD_X = [380, 1057]
const BOARD_Y = (VH - CANVAS_H * BOARD_S) / 2

const ACCENT = ['#38bdf8', '#fb923c']
const ACCENT_DARK = ['#0c4a6e', '#7c2d12']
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
  { a: 'down', label: '천천히', icon: 'down' },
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
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = Math.round(cssW * this.dpr)
    this.canvas.height = Math.round(cssH * this.dpr)
    this.scale = Math.min(cssW / VW, cssH / VH)
    this.offX = (cssW - VW * this.scale) / 2
    this.offY = (cssH - VH * this.scale) / 2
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
    const k = KEYMAP[e.code]
    if (!k) return
    e.preventDefault()
    if (down && e.repeat) return
    this.m.press(k[0], k[1], down)
  }

  private activate(id: string): void {
    const m = this.m
    if (id === 'menu:start') {
      sfx('pick')
      m.newMatch()
    } else if (id === 'sound') {
      setMuted(!isMuted())
    } else if (id === 'home') {
      const now = performance.now()
      if (m.phase === 'countdown' || m.phase === 'play') {
        if (now < this.homeArmedUntil) m.goMenu()
        else this.homeArmedUntil = now + 2500
      } else m.goMenu()
    } else if (id === 'end:again') m.newMatch()
    else if (id === 'end:menu') m.goMenu()
    else if (id.startsWith('pick:')) {
      const [, p, what] = id.split(':')
      if (what === 'ready') m.toggleReady(Number(p) as Side)
      else m.choose(Number(p) as Side, what as Kind)
    }
  }

  // ---------- 그리기 ----------

  private frame = (now: number): void => {
    const dt = now - this.last
    this.last = now
    this.m.update(dt)
    this.draw(now)
    this.raf = requestAnimationFrame(this.frame)
  }

  private hit(id: string, x: number, y: number, w: number, h: number, hold?: Hit['hold']): boolean {
    this.hits.push({ id, x, y, w, h, hold })
    return this.pressedIds.has(id)
  }

  private draw(now: number): void {
    const c = this.ctx
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.fillStyle = '#0f172a'
    c.fillRect(0, 0, this.canvas.width, this.canvas.height)
    c.setTransform(this.dpr * this.scale, 0, 0, this.dpr * this.scale, this.dpr * this.offX, this.dpr * this.offY)
    this.hits = []

    const ph = this.m.phase
    if (ph === 'menu') this.drawMenu()
    else if (ph === 'pick') this.drawPick()
    else {
      this.drawGame(now)
      if (ph === 'countdown') this.drawCountdown()
      else if (ph === 'roundEnd') this.drawRoundEnd()
      else if (ph === 'matchEnd') this.drawMatchEnd()
    }
  }

  private panel(x: number, y: number, w: number, h: number, fill: string, stroke?: string, lw = 6, r = 28): void {
    const c = this.ctx
    rr(c, x, y, w, h, r)
    c.fillStyle = fill
    c.fill()
    if (stroke) {
      c.strokeStyle = stroke
      c.lineWidth = lw
      c.stroke()
    }
  }

  private soundButton(x: number, y: number, size: number): void {
    const pressed = this.hit('sound', x, y, size, size)
    const c = this.ctx
    this.panel(x, y, size, size, pressed ? '#64748b' : '#334155', undefined, 0, size / 2)
    drawIcon(c, isMuted() ? 'mute' : 'sound', x + size / 2, y + size / 2, size * 0.6, '#f1f5f9')
  }

  private drawMenu(): void {
    const c = this.ctx
    text(c, '뿌요뿌요 × 테트리스 대결', VW / 2, 270, 120, '#f8fafc', 'center', '900')
    const lines = [
      '한 경기는 최대 3판, 먼저 2판을 이기면 승리!',
      '매 판 시작 전에 뿌요뿌요와 테트리스 중 하나를 고르세요.',
      '연쇄와 줄 지우기로 상대에게 방해 블록을 보내요.',
      '보드가 가득 차면 져요. 시간이 지나면 점점 빨라져요!',
    ]
    lines.forEach((l, i) => text(c, l, VW / 2, 440 + i * 62, 40, '#cbd5e1', 'center', 'normal'))
    const w = 560
    const h = 160
    const x = (VW - w) / 2
    const y = 760
    const pressed = this.hit('menu:start', x, y, w, h)
    this.panel(x, y + (pressed ? 6 : 0), w, h, pressed ? '#c026d3' : '#d946ef')
    text(c, '시작하기', VW / 2, y + h / 2 + (pressed ? 6 : 0), 76, '#ffffff', 'center', '900')
    this.soundButton(VW / 2 - 45, 40, 90)
  }

  private kindCard(p: Side, kind: Kind, x: number, y: number, w: number, h: number): void {
    const c = this.ctx
    const m = this.m
    const on = m.choice[p] === kind
    const locked = m.ready[p]
    const pressed = !locked && this.hit(`pick:${p}:${kind}`, x, y, w, h)
    c.save()
    c.globalAlpha = locked && !on ? 0.4 : on ? 1 : 0.85
    const cx = x + w / 2
    const cy = y + h / 2
    c.translate(cx, cy)
    const s = pressed ? 0.96 : on ? 1.05 : 1
    c.scale(s, s)
    c.translate(-cx, -cy)
    if (on) {
      this.panel(x - 14, y - 14, w + 28, h + 28, ACCENT[p], undefined, 0, 40)
    }
    this.panel(x, y, w, h, '#1e293b', on ? '#ffffff' : '#475569', on ? 8 : 5)
    drawKindIcon(c, kind, cx, y + h * 0.42, 190)
    text(c, KIND_LABEL[kind], cx, y + h * 0.84, 46, '#f8fafc')
    c.restore()
  }

  private drawPick(): void {
    const c = this.ctx
    const m = this.m
    for (const p of [0, 1] as const) {
      const cx = p === 0 ? 480 : 1440
      text(c, SIDE_NAME[p], cx, 220, 76, ACCENT[p], 'center', '900')
      this.kindCard(p, 'puyo', cx - 270, 300, 250, 360)
      this.kindCard(p, 'tetris', cx + 20, 300, 250, 360)
      const rw = 400
      const rh = 120
      const rx = cx - rw / 2
      const ry = 740
      const enabled = m.choice[p] !== null
      const pressed = enabled && this.hit(`pick:${p}:ready`, rx, ry, rw, rh)
      c.save()
      c.globalAlpha = enabled ? 1 : 0.35
      this.panel(rx, ry, rw, rh, m.ready[p] ? '#34d399' : pressed ? '#64748b' : '#475569', undefined, 0, 60)
      text(c, m.ready[p] ? '준비 완료!' : '준비', cx, ry + rh / 2, 56, m.ready[p] ? '#052e16' : '#ffffff', 'center', '900')
      c.restore()
    }
    // 가운데: 시간과 대진
    ctxLine(c, 780, 0, 780, VH, '#334155')
    ctxLine(c, 1140, 0, 1140, VH, '#334155')
    const sec = Math.max(0, Math.ceil(m.pickMs / 1000))
    text(c, `${m.round}번째 판`, VW / 2, 290, 40, '#cbd5e1', 'center', 'normal')
    text(c, String(sec), VW / 2, 480, 260, sec <= 3 ? '#f87171' : '#ffffff', 'center', '900')
    this.panel(840, 620, 240, 22, '#334155', undefined, 0, 11)
    this.panel(840, 620, Math.max(22, 240 * (m.pickMs / PICK_MS)), 22, '#e879f9', undefined, 0, 11)
    const k0 = m.choice[0]
    const k1 = m.choice[1]
    const matchup = k0 && k1 ? (k0 === k1 ? `${KIND_LABEL[k0]} 대결` : `${KIND_LABEL[k0]} 대 ${KIND_LABEL[k1]}`) : '고르는 중…'
    text(c, matchup, VW / 2, 720, 38, '#f0abfc')
    text(c, '못 고르면 랜덤!', VW / 2, 790, 32, '#94a3b8', 'center', 'normal')
    this.soundButton(VW / 2 - 40, 900, 80)
  }

  private drawPad(p: Side, enabled: boolean): void {
    const c = this.ctx
    PAD_BUTTONS.forEach((b, i) => {
      const col = i % 2
      const row = Math.floor(i / 2)
      const x = PAD_X[p] + col * (PAD_B + PAD_GAP)
      const y = PAD_Y + row * (PAD_B + PAD_GAP)
      const pressed = enabled && this.hit(`pad:${p}:${b.a}`, x, y, PAD_B, PAD_B, { p, a: b.a })
      c.save()
      c.globalAlpha = enabled ? 1 : 0.35
      this.panel(x, y, PAD_B, PAD_B, pressed ? ACCENT[p] : ACCENT_DARK[p], ACCENT[p], 6, 30)
      const fg = pressed ? '#0f172a' : '#ffffff'
      drawIcon(c, b.icon, x + PAD_B / 2, y + PAD_B * 0.42, 72, fg)
      text(c, b.label, x + PAD_B / 2, y + PAD_B * 0.82, 24, fg)
      c.restore()
    })
  }

  private drawGame(now: number): void {
    const c = this.ctx
    const m = this.m
    for (const p of [0, 1] as const) {
      if (m.boards) {
        c.save()
        c.translate(BOARD_X[p], BOARD_Y)
        c.scale(BOARD_S, BOARD_S)
        drawBoard(c, m.boards[p], p === 0 ? 'left' : 'right', now)
        c.restore()
      }
      this.drawPad(p, m.phase === 'play')
    }
    this.drawHud(now)
  }

  private drawHud(now: number): void {
    const c = this.ctx
    const m = this.m
    const cx = VW / 2
    text(c, `${m.round}번째 판 / 3`, cx, 230, 30, '#cbd5e1')
    // 승리 표시(●)
    const dotX = [-66, -30, 30, 66]
    dotX.forEach((dx, i) => {
      const p = i < 2 ? 0 : 1
      const idx = i < 2 ? i : i - 2
      c.beginPath()
      c.arc(cx + dx, 290, 13, 0, Math.PI * 2)
      if (idx < m.wins[p]) {
        c.fillStyle = ACCENT[p]
        c.fill()
      } else {
        c.strokeStyle = '#64748b'
        c.lineWidth = 4
        c.stroke()
      }
    })
    text(c, ':', cx, 288, 34, '#94a3b8')

    if (m.roundMs >= ROUND_LIMIT_MS) {
      const pulse = 1 + 0.06 * Math.sin(now / 120)
      c.save()
      c.translate(cx, 470)
      c.scale(pulse, pulse)
      this.panel(-90, -45, 180, 90, '#ef4444', undefined, 0, 24)
      text(c, `속도 ×${m.speed().toFixed(1)}`, 0, 2, 36, '#ffffff', 'center', '900')
      c.restore()
    } else {
      const left = Math.max(0, ROUND_LIMIT_MS - m.roundMs)
      const mm = Math.floor(left / 60000)
      const ss = Math.floor((left % 60000) / 1000)
      text(c, '속도 2배까지', cx, 420, 26, '#94a3b8', 'center', 'normal')
      text(c, `${mm}:${String(ss).padStart(2, '0')}`, cx, 490, 76, '#ffffff', 'center', '900')
    }

    this.soundButton(cx - 35, 700, 70)
    const armed = performance.now() < this.homeArmedUntil && (m.phase === 'play' || m.phase === 'countdown')
    const hw = 176
    const hh = 64
    const hx = cx - hw / 2
    const hy = 810
    const pressed = this.hit('home', hx, hy, hw, hh)
    this.panel(hx, hy, hw, hh, armed ? '#ef4444' : pressed ? '#64748b' : '#334155', undefined, 0, 32)
    text(c, armed ? '한 번 더!' : '처음으로', cx, hy + hh / 2, 30, '#f1f5f9')
  }

  private drawCountdown(): void {
    const c = this.ctx
    const ms = this.m.countMs
    const n = Math.max(1, Math.ceil(ms / 1000))
    const frac = ((ms % 1000) / 1000) || 1
    c.save()
    c.globalAlpha = 0.55 + 0.45 * (1 - frac)
    c.font = `900 ${300 * (1 + 0.6 * frac)}px sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineWidth = 18
    c.strokeStyle = '#020617'
    c.strokeText(String(n), VW / 2, VH / 2)
    c.fillStyle = '#ffffff'
    c.fillText(String(n), VW / 2, VH / 2)
    c.restore()
  }

  private drawRoundEnd(): void {
    const c = this.ctx
    const m = this.m
    const w = m.lastWinner
    this.panel(VW / 2 - 560, VH / 2 - 180, 1120, 360, 'rgba(2,6,23,0.9)', undefined, 0, 48)
    const msg = w === -1 ? '동시에 탈락! 이 판은 다시 해요' : `${SIDE_NAME[w]} 승리!`
    text(c, msg, VW / 2, VH / 2 - 50, w === -1 ? 72 : 100, w === -1 ? '#ffffff' : ACCENT[w], 'center', '900')
    text(c, `${m.wins[0]} : ${m.wins[1]}`, VW / 2, VH / 2 + 85, 90, '#e2e8f0')
  }

  private drawMatchEnd(): void {
    const c = this.ctx
    const m = this.m
    const w = m.matchWinner ?? 0
    c.fillStyle = 'rgba(2,6,23,0.92)'
    c.fillRect(0, 0, VW, VH)
    text(c, `${SIDE_NAME[w]} 우승!`, VW / 2, 320, 150, ACCENT[w], 'center', '900')
    text(c, `${m.wins[0]} : ${m.wins[1]}`, VW / 2, 500, 110, '#f1f5f9')
    const bw = 440
    const bh = 140
    const by = 680
    const pa = this.hit('end:again', VW / 2 - bw - 30, by, bw, bh)
    this.panel(VW / 2 - bw - 30, by, bw, bh, pa ? '#c026d3' : '#d946ef', undefined, 0, 70)
    text(c, '한 번 더!', VW / 2 - bw / 2 - 30, by + bh / 2, 64, '#ffffff', 'center', '900')
    const pm = this.hit('end:menu', VW / 2 + 30, by, bw, bh)
    this.panel(VW / 2 + 30, by, bw, bh, pm ? '#64748b' : '#475569', undefined, 0, 70)
    text(c, '처음으로', VW / 2 + 30 + bw / 2, by + bh / 2, 64, '#ffffff', 'center', '900')
  }
}

function ctxLine(c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string): void {
  c.beginPath()
  c.moveTo(x1, y1)
  c.lineTo(x2, y2)
  c.strokeStyle = color
  c.lineWidth = 4
  c.stroke()
}
