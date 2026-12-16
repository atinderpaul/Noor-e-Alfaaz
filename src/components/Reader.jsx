import { useEffect, useRef, useState } from 'react'
import { poets, couplets, entries } from '../utils/verses'

const all = couplets.map((c, i) => ({ ...c, i }))
const groups = Object.entries(poets).map(([key, poet]) => ({ key, poet, items: all.filter((c) => c.poet === key) }))
const main = groups.filter((g) => !g.poet.few)
const sung = groups.filter((g) => g.poet.few)

const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

function Verse({ entry, onList, onStep }) {
  const { text, c, phrase } = entries[entry]
  const couplet = couplets[c]
  const poet = poets[couplet.poet]
  const heading = useRef()
  const [copied, setCopied] = useState('')
  useEffect(() => {
    // keep the focus on Next / Previous while someone is stepping through
    if (!document.activeElement?.closest('.steps')) heading.current?.focus({ preventScroll: true })
    setCopied('')
  }, [entry])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${couplet.lines.join('\n')}\n— ${poet.hi}`)
      setCopied('Copied')
    } catch {
      setCopied('Could not copy. Select the text instead.')
    }
  }
  return (
    <>
      <div className="verse" key={entry}>
        <blockquote lang="hi" cite={poet.source} ref={heading} tabIndex={-1}>
          {couplet.lines.map((l) => (
            <p key={l} className={l === text || (phrase && l.includes(text)) ? 'chosen' : undefined}>{l}</p>
          ))}
        </blockquote>
        <h2>
          <span lang="hi">{poet.hi}</span>
          <span className="en">{poet.en}</span>
        </h2>
        {poet.years && <p className="quiet">{poet.years}, {poet.place}</p>}
        {couplet.sungBy && <p className="quiet">Sung by {couplet.sungBy}</p>}
        {couplet.firstLine && <p className="quiet">Opening line of the ghazal</p>}
        <p><a href={poet.source} target="_blank" rel="noreferrer">{poet.sourceName}<span className="sr"> (opens in a new tab)</span></a></p>
      </div>
      <div className="steps">
        <button type="button" className="round" onClick={() => onStep(-1)} aria-label="Previous verse"><Icon d="M15 5l-7 7 7 7" /></button>
        <button type="button" className="round" onClick={() => onStep(1)} aria-label="Next verse"><Icon d="M9 5l7 7-7 7" /></button>
        <button type="button" onClick={copy}>Copy</button>
        <button type="button" className="back" onClick={onList}>All verses</button>
        <span role="status" className="quiet">{copied}</span>
      </div>
    </>
  )
}

const Rows = ({ items, onChoose }) => (
  <ul>
    {items.map((c) => (
      <li key={c.i}><button type="button" lang="hi" onClick={() => onChoose(c.i)}>{c.lines[0]}</button></li>
    ))}
  </ul>
)

function List({ onChoose }) {
  const heading = useRef()
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  return (
    <div className="list">
      <h2 ref={heading} tabIndex={-1}>All verses</h2>
      <p className="quiet">Pick one and the view flies to it. It turns gold everywhere it appears.</p>
      {main.map(({ key, poet, items }) => (
        <details key={key} name="poet">
          <summary><span lang="hi">{poet.hi}</span><span className="en">{poet.en}</span></summary>
          <Rows items={items} onChoose={onChoose} />
        </details>
      ))}
      <details name="poet">
        <summary><span>Nusrat Fateh Ali Khan</span><span className="en">Opening lines of ghazals he sang</span></summary>
        <Rows items={sung.flatMap((g) => g.items)} onChoose={onChoose} />
      </details>
      <details name="poet" className="help">
        <summary><span>Moving around</span></summary>
        <p className="mouse">Drag to turn, right-drag to move, scroll to zoom. On the keyboard: arrow keys move, Shift and arrow keys turn, + and - zoom, Enter opens the line in the middle of the view.</p>
        <p className="touch">Drag to turn the flower. Up close, one finger slides along the lines and two fingers turn or pinch. Tap a line to read it.</p>
        <p>The stars are the real sky over Delhi, starting as Orion rises.</p>
      </details>
    </div>
  )
}

/** Verse panel: on the right on wide screens, a sheet from the bottom on upright phones. Not a modal. */
export default function Reader({ panel, onClose, onList, onChoose, onStep }) {
  const box = useRef(), scroll = useRef(), drag = useRef(null)
  useEffect(() => { scroll.current?.scrollTo(0, 0) }, [panel])
  // pull the sheet down by its handle to put it away
  const grab = {
    onPointerDown: (e) => { drag.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId) },
    onPointerMove: (e) => { if (drag.current !== null) box.current.style.transform = `translateY(${Math.max(0, e.clientY - drag.current)}px)` },
    onPointerUp: (e) => {
      const far = drag.current !== null && e.clientY - drag.current > 70
      drag.current = null
      box.current.style.transform = ''
      if (far) onClose()
    },
    onPointerCancel: () => { drag.current = null; box.current.style.transform = '' },
  }
  return (
    <aside ref={box} className={panel.list ? 'reader tall' : 'reader'} role="dialog" aria-label={panel.list ? 'All verses' : 'Selected verse'}>
      <div className="grab" {...grab} />
      <button type="button" className="round close" onClick={onClose} aria-label="Close panel"><Icon d="M6 6l12 12M18 6L6 18" /></button>
      <div className="scroll" ref={scroll}>
        {panel.list ? <List onChoose={onChoose} /> : <Verse entry={panel.entry} onList={onList} onStep={onStep} />}
      </div>
    </aside>
  )
}
