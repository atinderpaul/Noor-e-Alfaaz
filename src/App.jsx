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

const savedTheme = () => { try { return localStorage.getItem('flower') === 'pink' ? 'pink' : 'teal' } catch { return 'teal' } }

// Keys: R replays the growth, H hides or shows the buttons (for recording), Esc closes the panel.
export default function App() {
  const [data, setData] = useState(null)
  const [playId, setPlayId] = useState(0)
  const [free, setFree] = useState(false)
  const [bar, setBar] = useState(true)
  const [theme, setTheme] = useState(savedTheme)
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

  // the buttons and the panel follow the flower's colour, and the choice is remembered
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'pink' ? '#070306' : '#030708')
    try { localStorage.setItem('flower', theme) } catch { /* private window: just not remembered */ }
  }, [theme])
  const other = theme === 'pink' ? 'teal' : 'pink'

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
          <Experience key={playId} atlas={data.atlas} flower={data.flower} playId={playId} small={SMALL} theme={theme}
            free={free} onFree={onFree} onPick={onPick} mark={mark} apiRef={api} />
        )}
      </Canvas>
      {bar && (
        <a className="github" href="https://github.com/atinderpaul/Noor-e-Alfaaz" target="_blank" rel="noreferrer" aria-label="Noor-e-Alfaaz on GitHub (opens in a new tab)">
          <svg viewBox="0 0 16 16" width="26" height="26" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" /></svg>
        </a>
      )}
      {bar && (
        <button type="button" className={panel ? 'swap beside' : 'swap'} onClick={() => setTheme(other)} aria-label={`Change the flower to ${other}`} title={`Change the flower to ${other}`}>
          <i className={other} aria-hidden="true" />
        </button>
      )}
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
