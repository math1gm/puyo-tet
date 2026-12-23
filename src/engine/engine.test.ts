import { describe, expect, it } from 'vitest'
import { stepNote } from '../audio/sfx'
import { Match, createBoard } from './match'
import { PuyoBoard } from './puyo'
import { TetrisBoard } from './tetris'
import { GARBAGE_RATE } from './types'

const isFalling = (b: PuyoBoard): boolean => b.phase === 'fall'

function runUntilFall(b: PuyoBoard) {
  for (let i = 0; i < 200 && !isFalling(b) && !b.dead; i++) b.update(100, 1)
}

describe('TetrisBoard', () => {
  it('4줄을 한 번에 지우면 4줄 분량(×환산비율)의 공격을 만든다', () => {
    const b = new TetrisBoard(1)
    for (let y = 18; y < 22; y++) for (let x = 1; x < 10; x++) b.grid[y][x] = 8
    b.cur = { t: 1, r: 1, x: -2, y: 0 } // 세로 I 블록, 맨 왼쪽 열
    b.press('drop', true)
    expect(b.takeAttack()).toBe(4 * GARBAGE_RATE)
    expect(b.grid[21].every((c) => c === 0)).toBe(true)
  })

  it('방해가 쌓여 있으면 줄을 못 지운 뒤 아래에서 올라온다', () => {
    const b = new TetrisBoard(2)
    b.addPending(2 * GARBAGE_RATE)
    b.cur = { t: 2, r: 0, x: 3, y: 0 }
    b.press('drop', true)
    const garbageRows = b.grid.filter((row) => row.some((c) => c === 8)).length
    expect(garbageRows).toBe(2)
    expect(b.pending).toBe(0)
  })

  it('들어올 방해는 내 공격으로 상쇄된다', () => {
    const b = new TetrisBoard(3)
    b.addPending(10)
    expect(b.cancel(4)).toBe(0)
    expect(b.pending).toBe(6)
    expect(b.cancel(10)).toBe(4)
    expect(b.pending).toBe(0)
  })
})

describe('PuyoBoard', () => {
  it('같은 색 4개가 이어지면 터진다', () => {
    const b = new PuyoBoard(1)
    for (let y = 9; y < 13; y++) b.grid[y][0] = 1
    b.phase = 'settle'
    b.timer = 0
    runUntilFall(b)
    expect(b.grid.every((row) => row[0] === 0)).toBe(true)
  })

  it('2연쇄가 이어지고 공격량이 계산된다', () => {
    const b = new PuyoBoard(1)
    for (let x = 1; x <= 4; x++) b.grid[12][x] = 1 // 1색 가로 4개
    b.grid[11][1] = 2
    b.grid[10][1] = 2
    b.grid[9][1] = 2
    b.grid[12][0] = 2 // 낙하 후 연결되어 2연쇄
    b.phase = 'settle'
    b.timer = 0
    let chainMax = 0
    for (let i = 0; i < 200 && !isFalling(b) && !b.dead; i++) {
      b.update(100, 1)
      chainMax = Math.max(chainMax, b.chain)
    }
    expect(chainMax).toBe(2)
    expect(b.takeAttack()).toBe(5) // (40 + 320) / 70
  })

  it('방해 뿌요가 위에서 떨어진다', () => {
    const b = new PuyoBoard(1)
    b.addPending(6)
    b.phase = 'settle'
    b.timer = 0
    runUntilFall(b)
    const count = b.grid.flat().filter((c) => c === 9).length
    expect(count).toBe(6)
    expect(b.pending).toBe(0)
  })
})

describe('Match', () => {
  it('먼저 2판 이기면 경기가 끝난다', () => {
    const m = new Match()
    m.newMatch()
    m.choose(0, 'puyo')
    m.choose(1, 'tetris')
    m.toggleReady(0)
    m.toggleReady(1)
    expect(m.phase).toBe('countdown')
    expect(m.kinds).toEqual(['puyo', 'tetris'])
    for (let i = 0; i < 100; i++) m.update(50)
    expect(m.phase).toBe('play')
    m.boards![1].dead = true
    m.update(16)
    expect(m.phase).toBe('roundEnd')
    expect(m.wins).toEqual([1, 0])
  })

  it('시간이 지나면 속도가 2배가 된다', () => {
    const m = new Match()
    m.roundMs = 0
    expect(m.speed()).toBe(1)
    m.roundMs = 90_000
    expect(m.speed()).toBe(2)
  })

  it('같은 종목끼리도 보드를 만들 수 있다', () => {
    expect(createBoard('puyo', 1).kind).toBe('puyo')
    expect(createBoard('tetris', 1).kind).toBe('tetris')
  })
})

describe('소리 신호', () => {
  it('연쇄·줄 수가 늘수록 음이 높아진다', () => {
    for (let i = 1; i < 14; i++) expect(stepNote(i + 1)).toBeGreaterThan(stepNote(i))
  })

  it('같은 색 젤리가 이어지면 merge, 아니면 신호가 없다', () => {
    const run = (color: number) => {
      const b = new PuyoBoard(1)
      b.grid[12][0] = 1
      b.phase = 'settle'
      b.timer = 0
      runUntilFall(b)
      b.events.length = 0
      b.grid[12][1] = color
      b.phase = 'settle'
      b.timer = 0
      runUntilFall(b)
      return b.events.filter((e) => e.t === 'merge').length
    }
    expect(run(1)).toBe(1)
    expect(run(2)).toBe(0)
  })

  it('판이 끝나면 승패 소리, 경기가 끝나면 우승 소리를 낸다', () => {
    const heard: string[] = []
    const m = new Match((n) => heard.push(n))
    m.newMatch()
    m.choose(0, 'puyo')
    m.choose(1, 'tetris')
    m.toggleReady(0)
    m.toggleReady(1)
    for (let i = 0; i < 70; i++) m.update(50)
    m.wins = [1, 0]
    m.boards![1].dead = true
    for (let i = 0; i < 80; i++) m.update(50)
    expect(heard).toEqual(expect.arrayContaining(['chooseJelly', 'chooseBlock', 'ready', 'count', 'go', 'ko', 'roundWin', 'matchWin']))
  })
})
