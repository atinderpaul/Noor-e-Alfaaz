# Noor-e-Alfaaz

A 3D flower drawn entirely with lines of Urdu poetry in Devanagari. Every petal, leaf and the stem is made of verses by Zauq, Ghalib, Mir, Dagh, Momin, Zafar, Akbar Allahabadi and Hasrat Mohani, plus opening lines of ghazals sung by Nusrat Fateh Ali Khan.

Click any line to read the full couplet with its poet and source.

## Run it

```bash
npm install
npm run dev            # then open the link it prints
npm run build          # production build in dist/
npm run build:single   # one self-contained HTML file in dist-single/
```

No install: download `love-flower-standalone.html` and double-click it.

## Controls

| Action | Mouse | Touch | Keyboard |
|---|---|---|---|
| Open a line | Click | Tap | Enter (line in the middle of the view) |
| Turn | Drag | One finger | Shift + arrow keys |
| Move | Right-drag | Two fingers | Arrow keys |
| Zoom | Scroll | Pinch | + and - |

`R` replays the growth, `H` hides the buttons, `Esc` closes the panel. **All lines** lists every verse by poet.

## Change the poetry

- `src/utils/languageData.json`: the lines drawn in the flower
- `src/utils/verses.json`: couplets, poets and sources shown in the panel. Every line in the flower needs a matching couplet here.

## Credits

- Verses are taken from [Rekhta](https://www.rekhta.org). Each one links to its source page.
- The flower is based on "The language of love" from [creative-code-reels](https://github.com/Argupta99/creative-code-reels) by **Arpita Tech AI**.
- Built with React Three Fiber, three.js and GSAP. Fonts: Noto Serif Devanagari and other Noto fonts (SIL Open Font License).
