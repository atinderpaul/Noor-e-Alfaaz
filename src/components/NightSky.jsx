import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import sky from '../utils/sky.json'

// The real night sky over Delhi: every star bright enough to see, at its catalogue position,
// brightness and colour, with the well-known constellations drawn in faint lines.
// It opens as Orion rises in the east and turns about the pole star, a full night in 40 minutes.
const LATITUDE = 28.61
const START = 0.6 // local sidereal time, hours
const DAY = 40 * 60 // seconds for one turn of the sky
const HEADING = -57 // turns the compass so that Orion stands beside the flower in the resting view
const RADIUS = 60
const RAD = Math.PI / 180

const equatorial = (ra, dec) => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)]

// star colour from its B-V index: blue-white, white, yellow, orange
const COLOURS = [[-0.3, '#a9c4ff'], [0, '#d3e0ff'], [0.4, '#fbf8ff'], [0.8, '#ffeccf'], [1.4, '#ffc98f'], [2, '#ffae73']].map(([t, c]) => [t, new THREE.Color(c)])
function colour(bv, out) {
  for (let i = 1; i < COLOURS.length; i++) {
    if (bv <= COLOURS[i][0] || i === COLOURS.length - 1) {
      const [a, ca] = COLOURS[i - 1], [b, cb] = COLOURS[i]
      return out.copy(ca).lerp(cb, THREE.MathUtils.clamp((bv - a) / (b - a), 0, 1))
    }
  }
}

// equatorial -> world (x east, y up, z south), for a given sidereal time
const L = new THREE.Matrix4(), T = new THREE.Matrix4()
function orient(out, lst) {
  const th = lst * 15 * RAD, f = LATITUDE * RAD
  const c = Math.cos(th), s = Math.sin(th), cf = Math.cos(f), sf = Math.sin(f)
  L.set(
    -s, c, 0, 0,
    cf * c, cf * s, sf, 0,
    sf * c, sf * s, -cf, 0,
    0, 0, 0, 1
  )
  out.setFromMatrix4(T.makeRotationY(HEADING * RAD).multiply(L))
}

const head = `
  uniform mat3 uSky; varying float vA;
  vec3 place(vec3 e, out float up) { vec3 d = uSky * e; up = d.y; return d * ${RADIUS.toFixed(1)}; }
`

export default function NightSky({ uniforms }) {
  const size = useThree((s) => s.size), dpr = useThree((s) => s.viewport.dpr)
  const { stars, lines, u } = useMemo(() => {
    const n = sky.stars.length / 4
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), mag = new Float32Array(n)
    const c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const [ra, dec, m, bv] = sky.stars.slice(i * 4, i * 4 + 4)
      pos.set(equatorial(ra / 100, dec / 100), i * 3)
      colour(bv / 10, c).toArray(col, i * 3)
      mag[i] = m / 10
    }
    const sg = new THREE.BufferGeometry()
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    sg.setAttribute('tint', new THREE.BufferAttribute(col, 3))
    sg.setAttribute('mag', new THREE.BufferAttribute(mag, 1))

    const seg = []
    for (const chains of Object.values(sky.lines)) {
      for (const p of chains) {
        for (let i = 2; i < p.length; i += 2) {
          // stop a little short of each star, as on a printed star map
          const a = new THREE.Vector3(...equatorial(p[i - 2] / 100, p[i - 1] / 100)), b = new THREE.Vector3(...equatorial(p[i] / 100, p[i + 1] / 100))
          const gap = Math.min(0.012 / a.distanceTo(b), 0.3)
          seg.push(...a.clone().lerp(b, gap), ...a.clone().lerp(b, 1 - gap))
        }
      }
    }
    const lg = new THREE.BufferGeometry()
    lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3))

    const u = { uSky: { value: new THREE.Matrix3() }, uTime: uniforms.uTime, uFade: uniforms.uDust, uPx: { value: 1 } }
    const common = { uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }
    return {
      u,
      stars: new THREE.Points(sg, new THREE.ShaderMaterial({
        ...common,
        vertexShader: `${head}
          attribute vec3 tint; attribute float mag; uniform float uTime, uPx, uFade; varying vec3 vC;
          void main() {
            float up; vec3 p = place(position, up);
            float b = clamp((5.8 - mag) / 7.2, 0.0, 1.0);
            float low = smoothstep(0.0, 0.22, up);                       // thicker air near the horizon: dimmer, twinkles more
            float tw = 1.0 + mix(0.3, 0.1, low) * sin(uTime * (2.0 + fract(mag * 7.3 + position.x * 91.0) * 3.0) + position.y * 300.0);
            vA = uFade * (0.42 + 1.0 * sqrt(b)) * mix(0.45, 1.0, low) * smoothstep(0.0, 0.03, up) * tw;
            vC = tint;
            gl_PointSize = uPx * (2.4 + 15.0 * pow(b, 1.7));
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: `
          varying float vA; varying vec3 vC;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float a = smoothstep(0.62, 0.28, d) + 0.35 * pow(max(0.0, 1.0 - d), 2.0);
            gl_FragColor = vec4(vC * min(a, 1.0) * vA, 1.0);
          }`,
      })),
      lines: new THREE.LineSegments(lg, new THREE.ShaderMaterial({
        ...common,
        vertexShader: `${head} uniform float uFade;
          void main() {
            float up; vec3 p = place(position, up);
            vA = uFade * smoothstep(0.0, 0.12, up) * 0.12;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vec3(0.55, 0.66, 1.0) * vA, 1.0); }',
      })),
    }
  }, [uniforms])

  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  useFrame(() => {
    orient(u.uSky.value, START + (still ? 0 : (uniforms.uTime.value / DAY) * 24))
    u.uPx.value = dpr * THREE.MathUtils.clamp(Math.min(size.height / 900, 1.4), 0.85, 1.4)
  })
  return (
    <>
      <primitive object={stars} frustumCulled={false} />
      <primitive object={lines} frustumCulled={false} />
    </>
  )
}
