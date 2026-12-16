import data from './verses.json'

export const { poets, couplets, phrases } = data

// Everything that is written in the flower: every line of every couplet, plus a few short
// phrases cut from them that fill the petal tips, where a whole line cannot fit.
// `c` is the couplet it belongs to, `group` is who gets an equal share of the flower.
export const entries = [
  ...couplets.flatMap((c, i) => c.lines.map((text) => ({ text, c: i, group: poets[c.poet].few ? 'few' : c.poet }))),
  ...phrases.map((p) => ({ ...p, phrase: true, group: 'phrase' })),
]
// couplets in the order Next and Previous walk through them: one poet after another, never twice in a row
const byPoet = Object.values(Object.groupBy ? Object.groupBy(couplets.map((c, i) => ({ c, i })), ({ c }) => c.poet)
  : couplets.reduce((m, c, i) => ({ ...m, [c.poet]: [...(m[c.poet] || []), { c, i }] }), {}))
const longest = Math.max(...byPoet.map((l) => l.length))
export const walk = Array.from({ length: longest }, (_, n) => byPoet.map((l) => l[n]?.i)).flat().filter((i) => i !== undefined)
export const entryOf = (c) => entries.findIndex((e) => e.c === c)
