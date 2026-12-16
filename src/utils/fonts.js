import url from '../fonts/lw-devanagari-0.woff2?url'

export const STACK = '"lw-devanagari","Nirmala UI","Noto Serif Devanagari",serif'

export async function loadFonts() {
  try {
    const face = new FontFace('lw-devanagari', `url(${url})`, { weight: '600', style: 'normal' })
    await face.load()
    document.fonts.add(face)
  } catch (e) {
    console.warn('font failed', e)
  }
}
