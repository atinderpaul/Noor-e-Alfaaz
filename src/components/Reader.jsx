import { useEffect, useRef, useState } from 'react'
import verses from '../utils/verses.json'

const { poets, couplets } = verses
const groups = Object.entries(poets).map(([key, poet]) => ({ key, poet, items: couplets.filter((c) => c.poet === key) }))

/** The couplet a line (or a short phrase cut from a line) belongs to. */
export function findVerse(text) {
  const exact = couplets.find((c) => c.lines.includes(text))
  return { couplet: exact || couplets.find((c) => c.lines.some((l) => l.includes(text))), phrase: exact ? null : text }
}

function Verse({ text, onList }) {
  const { couplet, phrase } = findVerse(text)
  const poet = poets[couplet.poet]
  const heading = useRef()
  const [copied, setCopied] = useState('')
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    setCopied('')
  }, [text])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${couplet.lines.join('\n')}\n— ${poet.hi}`)
      setCopied('Copied')
    } catch {
      setCopied('Could not copy. Select the text instead.')
    }
  }
  const years = [poet.years, poet.place].filter(Boolean).join(', ')
  return (
    <>
      <h2 ref={heading} tabIndex={-1} className="poet">
        <span lang="hi">{poet.hi}</span>
        <span className="poet-en">{poet.en}</span>
      </h2>
      {years && <p className="years">{years}</p>}
      <blockquote lang="hi" cite={poet.source}>
        {couplet.lines.map((l) => (
          <p key={l} className={l.includes(phrase || text) ? 'chosen' : undefined}>{l}</p>
        ))}
      </blockquote>
      {phrase && <p className="note">You picked the phrase <b lang="hi">{phrase}</b>, taken from this verse.</p>}
      {couplet.firstLine && <p className="note">Only the opening line of this ghazal is used in the flower.</p>}
      <dl>
        {couplet.sungBy && (<><dt>Sung by</dt><dd>{couplet.sungBy}</dd></>)}
        <dt>Source</dt>
        <dd><a href={poet.source} target="_blank" rel="noreferrer">{poet.sourceName}<span className="sr"> (opens in a new tab)</span></a></dd>
      </dl>
      <div className="row">
        <button type="button" onClick={copy}>Copy verse</button>
        <button type="button" onClick={onList}>All lines</button>
      </div>
      <p role="status" className="note">{copied}</p>
    </>
  )
}

function List({ onChoose }) {
  const heading = useRef()
  useEffect(() => heading.current?.focus(), [])
  return (
    <>
      <h2 ref={heading} tabIndex={-1} className="poet">All lines</h2>
      <p className="note">Choose a line to read it and light it up in gold everywhere it appears in the flower.</p>
      {groups.map(({ key, poet, items }) => (
        <section key={key} aria-label={poet.en}>
          <h3><span lang="hi">{poet.hi}</span> <span className="poet-en">{poet.en}</span></h3>
          <ul>
            {items.map((c) => (
              <li key={c.lines[0]}><button type="button" lang="hi" onClick={() => onChoose(c)}>{c.lines[0]}</button></li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

/** Side panel on the right. The flower stays usable beside it, so it is not a modal. */
export default function Reader({ panel, onClose, onList, onChoose }) {
  const box = useRef()
  useEffect(() => { box.current?.scrollTo(0, 0) }, [panel])
  return (
    <aside ref={box} className="reader" role="dialog" aria-label={panel.list ? 'All lines' : 'Selected verse'}>
      <button type="button" className="close" onClick={onClose} aria-label="Close panel">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </button>
      {panel.list ? <List onChoose={onChoose} /> : <Verse text={panel.text} onList={onList} />}
    </aside>
  )
}
