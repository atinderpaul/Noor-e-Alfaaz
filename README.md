# Noor-e-Alfaaz

एक ख़ाकसार की जानिब से उसकी मुन्तज़िर के लिए।

A 3D flower drawn entirely with lines of Urdu poetry in Devanagari. Every petal, leaf and the stem is made of verses: 432 couplets by Ghalib, Mir, Zauq, Momin, Zafar, Dagh, Dard, Akbar Allahabadi, Iqbal, Hasrat Mohani and Jigar Moradabadi, plus six opening lines of ghazals sung by Nusrat Fateh Ali Khan. Each poet gets an equal share of the flower.

Behind it is the real night sky over Delhi: about 3,000 stars at their true positions, brightness and colour, with the main constellations drawn in. It opens as Orion rises.

Click any line to read the full couplet with its poet.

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
| Turn | Drag | One finger (two fingers up close) | Shift + arrow keys |
| Move | Right-drag | Two fingers (one finger up close) | Arrow keys |
| Zoom | Scroll | Pinch | + and - |

The coloured dot at the top right switches the flower between teal and pink.

`R` replays the growth, `H` hides the buttons, `Esc` closes the panel. **All verses** lists every verse by poet; pick one and the view flies to it.

## Change the poetry

Everything is in `src/utils/verses.json`:

- `poets`: names and dates shown in the panel, and where the verses come from
- `couplets`: the verses. Every line of every couplet is drawn in the flower.
- `phrases`: short fragments for the small gaps. `c` is the number of the couplet it comes from, counting from 0.

## Credits

- Verses are taken from [Rekhta](https://www.rekhta.org).
- The flower is based on "The language of love" from [creative-code-reels](https://github.com/Argupta99/creative-code-reels) by **Arpita Tech AI**.
- Star positions and constellation lines come from [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn (BSD licence, in `src/utils/sky.LICENSE`).
- Built with React Three Fiber, three.js and GSAP. Font: Noto Serif Devanagari (SIL Open Font License).
