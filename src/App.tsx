import { useEffect, useRef } from 'react'
import { GameUi } from './ui/gameUi'

/** 화면의 모든 UI(보드·버튼·메뉴)는 이 캔버스 하나에 직접 그린다. */
export default function App() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ui = new GameUi(ref.current!)
    return () => ui.dispose()
  }, [])

  return <canvas ref={ref} role="application" aria-label="뿌요뿌요 × 테트리스 대결 게임" />
}
