import { useEffect, useRef } from 'react'
import { sound } from './audio/sound'
import { GameUi } from './ui/gameUi'

/** 화면의 모든 UI(보드·버튼·메뉴)는 이 캔버스 하나에 직접 그린다. */
export default function App() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ui = new GameUi(ref.current!)
    if (import.meta.env.DEV) Object.assign(window, { __ui: ui, __sound: sound })
    return () => ui.dispose()
  }, [])

  return <canvas ref={ref} role="application" aria-label="젤리 VS 블록 2인 대결 게임" />
}
