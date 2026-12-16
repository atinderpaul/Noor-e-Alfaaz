import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import languages from './utils/languageData.json'
import { loadFonts } from './utils/fonts'
import { buildAtlas } from './utils/textAtlas'
import { buildFlower } from './utils/petalCoordinates'
import Experience from './components/Experience'
import Reader from './components/Reader'

const GL = { antialias: false, powerPreference: 'high-performance' }
const CAMERA = { fov: 38, near: 0.05, far: 250, position: [3, 2, 4] }
const DPR = [1, 2]

// Nothing is drawn over the flower while it grows. Afterwards: click a line to read it.
// Keys: R replays the growth, H hides or shows the buttons (for recording), Esc closes the panel.
export default function App() {
  const [data, setData] = useState(null)
  const [playId, setPlayId] = useState(0)
  const [free, setFree] = useState(false)
  const [bar, setBar] = useState(true)
  const [panel, setPanel] = useState(null) // { text, id } | { text, everywhere } | { list: true }
  const api = useRef()

  useEffect(() => {
    loadFonts(new Set(languages.map((l) => l.font))).then((stacks) => {
      const atlas = buildAtlas(languages, stacks)
      const small = Math.min(window.innerWidth, window.innerHeight) < 700
      const t0 = performance.now()
      const flower = buildFlower(atlas.entries, { density: small ? 0.6 : 1 })
      console.info(`[flower] ${flower.count} sentences · ${flower.languages} languages · ${(performance.now() - t0) | 0} ms`)
      setData({ atlas, flower })
    })
  }, [])

  const close = useCallback(() => {
    setPanel(null)
    document.querySelector('canvas')?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'r') { setPanel(null); setFree(false); setPlayId((n) => n + 1) }
      if (k === 'h') setBar((b) => !b)
      if (k === 'escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  const onFree = useCallback(() => setFree(true), [])
  const onPick = useCallback((id) => setPanel({ id, text: data.atlas.entries[data.flower.phraseIds[id]].text }), [data])
  const onList = useCallback(() => setPanel({ list: true }), [])
  const onChoose = useCallback((c) => {
    const text = c.lines.find((l) => data.atlas.entries.some((e) => e.text === l))
    setPanel({ text, everywhere: true })
  }, [data])

  // which quad, or which line everywhere, is marked in gold
  const mark = useMemo(() => ({
    id: panel?.id ?? -1,
    uv: panel?.everywhere ? data.atlas.entries.find((e) => e.text === panel.text).uv : null,
  }), [panel, data])

  return (
    <>
      <Canvas dpr={DPR} gl={GL} camera={CAMERA}>
        {data && (
          <Experience key={playId} atlas={data.atlas} flower={data.flower} playId={playId}
            free={free} onFree={onFree} onPick={onPick} mark={mark} apiRef={api} />
        )}
      </Canvas>
      {free && bar && (
        <div className={panel ? 'bar beside' : 'bar'}>
          <p>
            <span className="mouse">Click a line to read it. Drag to turn, right-drag to move, scroll to zoom.</span>
            <span className="touch">Tap a line to read it. Drag to turn, use two fingers to move and zoom.</span>
          </p>
          <button type="button" onClick={onList}>All lines</button>
          <button type="button" onClick={() => api.current?.reset()}>Reset view</button>
        </div>
      )}
      {panel && <Reader panel={panel} onClose={close} onList={onList} onChoose={onChoose} />}
    </>
  )
}
