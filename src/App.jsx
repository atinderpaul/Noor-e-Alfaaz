import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { entries, entryOf, walk } from './utils/verses'
import { loadFonts } from './utils/fonts'
import { buildAtlas } from './utils/textAtlas'
import { buildFlower } from './utils/petalCoordinates'
import Experience from './components/Experience'
import Reader from './components/Reader'

const GL = { antialias: false, powerPreference: 'high-performance' }
const CAMERA = { fov: 38, near: 0.05, far: 250, position: [3, 2, 4] }
const SMALL = Math.min(window.innerWidth, window.innerHeight) < 700
const DPR = [1, SMALL ? 1.75 : 2]

// Keys: R replays the growth, H hides or shows the buttons (for recording), Esc closes the panel.
export default function App() {
  const [data, setData] = useState(null)
  const [playId, setPlayId] = useState(0)
  const [free, setFree] = useState(false)
  const [bar, setBar] = useState(true)
  const [panel, setPanel] = useState(null) // { entry, id } one quad | { entry } the line wherever it is | { list: true }
  const api = useRef()

  useEffect(() => {
    loadFonts().then(() => {
      const atlas = buildAtlas(entries, { small: SMALL })
      const t0 = performance.now()
      const flower = buildFlower(atlas.entries, { density: SMALL ? 0.6 : 1 })
      console.info(`[flower] ${flower.count} placements, ${flower.distinct} of ${entries.length} lines and phrases, ${atlas.layers} text layers, ${(performance.now() - t0) | 0} ms`)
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
  // a tap on empty sky puts the panel away
  const onPick = useCallback((id) => setPanel((p) => (id >= 0 ? { id, entry: data.flower.phraseIds[id] } : p?.list ? p : null)), [data])
  const onList = useCallback(() => setPanel({ list: true }), [])
  const onChoose = useCallback((c) => setPanel({ entry: entryOf(c) }), [])
  const onStep = useCallback((by) => setPanel((p) => {
    const at = walk.indexOf(entries[p.entry].c)
    return { entry: entryOf(walk[(at + by + walk.length) % walk.length]) }
  }), [])

  // which quad, or which line everywhere, is marked in gold
  const mark = useMemo(() => ({
    id: panel?.id ?? -1,
    entry: panel?.entry ?? -1,
    uv: panel && !panel.list && panel.id === undefined ? data.atlas.entries[panel.entry].uv : null,
  }), [panel, data])

  return (
    <>
      <Canvas dpr={DPR} gl={GL} camera={CAMERA}>
        {data && (
          <Experience key={playId} atlas={data.atlas} flower={data.flower} playId={playId} small={SMALL}
            free={free} onFree={onFree} onPick={onPick} mark={mark} apiRef={api} />
        )}
      </Canvas>
      {free && bar && (
        <div className={panel ? 'bar beside' : 'bar'}>
          <button type="button" onClick={onList}>All verses</button>
          <button type="button" onClick={() => { setPanel(null); api.current?.reset() }}>Reset view</button>
        </div>
      )}
      {panel && <Reader panel={panel} onClose={close} onList={onList} onChoose={onChoose} onStep={onStep} />}
    </>
  )
}
