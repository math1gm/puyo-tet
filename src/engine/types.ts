export type Action = 'left' | 'right' | 'down' | 'drop' | 'rotL' | 'rotR'
export type Kind = 'puyo' | 'tetris'

/** 테트리스 1줄 공격 = 뿌요 방해 뿌요 N개. 실제로 해 보면서 조정하는 환산 비율. */
export const GARBAGE_RATE = 4

export const KIND_LABEL: Record<Kind, string> = { puyo: '말랑젤리', tetris: '네모블록' }

export interface Popup {
  text: string
  ttl: number
  total: number
  /** 연출 크기 (1=작게, 클수록 화려하게) */
  power: number
}

/** 화면 연출용 신호. 좌표는 모두 보이는 칸 기준이며 게임 규칙에는 영향을 주지 않는다. */
export type FxEvent =
  | { t: 'lock'; cells: { x: number; y: number }[] }
  | { t: 'drop'; cells: { x: number; y: number }[]; dist: number }
  | { t: 'fall'; cells: { x: number; from: number; to: number }[] }
  | { t: 'clear'; rows: { y: number; colors: number[] }[]; combo: number }
  | { t: 'pop'; cells: { x: number; y: number; c: number }[]; chain: number }
  | { t: 'garbage'; n: number }
  | { t: 'move'; dir: 'left' | 'right' }
  | { t: 'rotate'; dir: 'rotL' | 'rotR' }
  /** 빨리 내리기로 한 칸 내려감 */
  | { t: 'soft' }
  /** 같은 색 젤리가 새로 이어짐. n = 새로 이어진 곳의 수 */
  | { t: 'merge'; n: number }
  /** 젤리를 모두 없앰 */
  | { t: 'sweep' }

export interface TetrisView {
  kind: 'tetris'
  grid: number[][]
  active: { x: number; y: number; c: number }[]
  ghost: { x: number; y: number }[]
  next: number[]
}

export interface PuyoView {
  kind: 'puyo'
  grid: number[][]
  active: { x: number; y: number; c: number }[]
  flash: boolean[][]
  next: [number, number][]
  chain: number
}

export interface Board {
  readonly kind: Kind
  dead: boolean
  /** 아직 떨어지지 않은 들어올 방해량 (뿌요 방해 뿌요 개수 단위) */
  pending: number
  popup: Popup | null
  /** 보여 주기용 점수. 승패는 버티기로만 정한다. */
  score: number
  events: FxEvent[]
  update(dtMs: number, speed: number): void
  press(a: Action, down: boolean): void
  releaseAll(): void
  /** 마지막 호출 이후 만든 공격량(방해 뿌요 단위)을 꺼낸다 */
  takeAttack(): number
  /** 내가 만든 공격으로 들어올 방해를 상쇄하고, 남은 공격량을 돌려준다 */
  cancel(units: number): number
  addPending(units: number): void
  view(): TetrisView | PuyoView
}
