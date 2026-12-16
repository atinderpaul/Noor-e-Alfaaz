import { useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import gsap from 'gsap'
import { STEM } from '../utils/petalCoordinates'

const DEG = Math.PI / 180
const smooth = THREE.MathUtils.smoothstep
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1)
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Scripted cinematography while the flower grows (values tweened by the master timeline),
 * then hands over to free movement: turn, pan anywhere, and zoom right up to a single line.
 * Also aims the torch, which comes on by itself as the camera gets close.
 */
export default function CameraController({ cam, uniforms, flower, pick, free, onFree, onPick, mark, apiRef }) {
  const { camera, size, gl } = useThree()
  const controls = useRef()
  const target = useRef(new THREE.Vector3(0, 1, 0))
  const curve = useMemo(() => new THREE.CubicBezierCurve3(STEM.P0, STEM.P1, STEM.P2, STEM.P3), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const dir = useMemo(() => new THREE.Vector3(), [])
  const flying = useRef(false)
  const free2 = useRef({ x: 0, y: 0 }) // centre of the part of the screen the panel leaves free (-1..1)

  const view = useMemo(() => new URLSearchParams(window.location.search).get('view')?.split(',').map(Number), [])

  // the timeline's current shot, as a target and a camera position
  const shot = (toTarget, toPos) => {
    // follow the bud as the stem lifts it; keep the whole sculpture in frame on any aspect
    curve.getPoint(uniforms.uGrow.value, tmp)
    tmp.y += 0.3 + 0.5 * uniforms.uBudScale.value
    toTarget.set(0, cam.ty, 0).lerp(tmp, cam.follow)
    // upright phones: fill the width with the flower instead of shrinking the whole scene to fit
    const aspect = size.width / size.height
    const r = (cam.radius * (aspect < 0.8 ? THREE.MathUtils.lerp(0.78, 1, cam.follow) : 1)) / Math.min(1, Math.max(aspect * 0.95, 0.6))
    const az = cam.az * DEG, el = cam.el * DEG
    toPos.set(
      toTarget.x + r * Math.cos(el) * Math.sin(az),
      Math.max(0.25, toTarget.y + r * Math.sin(el)),
      toTarget.z + r * Math.cos(el) * Math.cos(az)
    )
  }

  useFrame((_, dt) => {
    let close = 0
    if (!free) {
      if (view) Object.assign(cam, { radius: view[0], az: view[1], el: view[2], ty: view[3], follow: 0 })
      shot(target.current, camera.position)
      camera.lookAt(target.current)
    } else if (controls.current) {
      // roam freely around the whole plant, but never lose it or sink through the mirror
      const t = controls.current.target
      tmp.copy(t)
      t.set(THREE.MathUtils.clamp(t.x, -16, 16), THREE.MathUtils.clamp(t.y, -8, 18), THREE.MathUtils.clamp(t.z, -16, 16))
      camera.position.add(t).sub(tmp)
      camera.position.y = Math.max(camera.position.y, 0.06)
      const d = camera.position.distanceTo(t)
      close = 1 - smooth(d, 5, 13)
      uniforms.uFocus.value = d
    }
    const ease = 1 - Math.exp(-Math.min(dt, 0.05) * 6)
    uniforms.uTorch.value += (close - uniforms.uTorch.value) * ease
    uniforms.uTorchPos.value.copy(camera.position)
    // aim the torch at the middle of what is visible beside (or above) the panel
    uniforms.uTorchDir.value.set(free2.current.x, free2.current.y, 0.5).unproject(camera).sub(camera.position).normalize()
    // the sway slows to a stop up close, so a line holds still while it is read
    uniforms.uSwayTime.value += Math.min(dt, 0.05) * (calm() || flying.current ? 0 : 1 - smooth(uniforms.uTorch.value, 0, 0.6))
  })

  useEffect(() => {
    const c = controls.current
    if (!free || !c) return
    c.target.copy(target.current)
    c.autoRotate = !calm()
    c.update()
  }, [free])

  // where a line is right now, its sway included (the same turn as in the vertex shader)
  const locate = (id, key, out) => {
    out.fromArray(flower.attributes[key], id * 3)
    const sw = flower.attributes.iMeta[id * 4 + 2] * uniforms.uSway.value, t = uniforms.uSwayTime.value
    return out.applyAxisAngle(X, sw * 0.02 * Math.sin(t * 0.37 + 1.3)).applyAxisAngle(Z, sw * 0.028 * Math.sin(t * 0.5))
  }

  // a verse was opened: fly to the line and hold it in the free part of the screen
  useEffect(() => {
    const c = controls.current
    const el = document.querySelector('.reader')
    const sheet = window.matchMedia('(max-width: 760px) and (orientation: portrait)').matches
    const right = el && !sheet ? el.offsetWidth / size.width : 0
    const below = el && sheet ? Math.min(el.offsetHeight / size.height, 0.7) : 0
    free2.current = { x: -right, y: below }
    if (!free || !c || mark.entry < 0 || uniforms.uBloom.value < 0.99) return
    const at = flower.attributes
    const near = camera.position.distanceTo(c.target) < 5
    // with a mouse, a line clicked up close is already in view: leave the camera alone
    if (mark.id >= 0 && near && !window.matchMedia('(pointer: coarse)').matches) return

    // the places the line appears: the one that was clicked, or the best few of them all
    let places = [mark.id]
    if (mark.id < 0) {
      const P = new THREE.Vector3(), N = new THREE.Vector3(), V = new THREE.Vector3()
      places = []
      flower.phraseIds.forEach((e, i) => {
        if (e !== mark.entry) return
        P.fromArray(at.iPos1, i * 3); N.fromArray(at.iNrm1, i * 3); V.copy(camera.position).sub(P)
        const far = V.length()
        places.push([at.iShape[i * 4 + 1] * 14 + Math.abs(N.dot(V)) / far * 0.8 - Math.abs(at.iTan1[i * 3 + 1]) * 1.2 - far * 0.06, i])
      })
      places = places.sort((a, b) => b[0] - a[0]).slice(0, 24).map((x) => x[1])
    }

    // try each from a few sides and keep the clearest view: little in front, square on, close to level
    const tan = Math.tan((camera.fov * DEG) / 2), aspect = size.width / size.height
    let best = null
    places.forEach((id, rank) => {
      const P = locate(id, 'iPos1', new THREE.Vector3()), N = locate(id, 'iNrm1', new THREE.Vector3()), T = locate(id, 'iTan1', new THREE.Vector3())
      const V = camera.position.clone().sub(P).normalize()
      if (N.dot(V) < 0) N.negate()
      const len = at.iShape[id * 4], h = at.iShape[id * 4 + 1]
      for (const [side, n, v] of [[0, 0.8, 0.45], [1, 1, 0], [2, 0.4, 0.8], [3, -0.9, 0.3]]) {
        const D = N.clone().multiplyScalar(n).addScaledVector(V, v).normalize()
        D.y = THREE.MathUtils.clamp(D.y, -0.5, 0.85); D.normalize()
        const R = new THREE.Vector3(0, 1, 0).cross(D).normalize(), U = D.clone().cross(R)
        const d = THREE.MathUtils.clamp(Math.max(
          (Math.abs(T.dot(R)) * len + h * 2) / (1.7 * tan * aspect * (1 - right)),
          (Math.abs(T.dot(U)) * len + h * 2) / (1.7 * tan * (1 - below))
        ), 0.4, 7)
        // how much other lettering stands between the eye and the line
        let hidden = 0
        for (let i = 0; i < flower.count; i++) {
          const x = at.iPos1[i * 3] - P.x, y = at.iPos1[i * 3 + 1] - P.y, z = at.iPos1[i * 3 + 2] - P.z
          const k = (x * D.x + y * D.y + z * D.z) / d
          if (k < 0.12 || k > 1.05 || i === id) continue
          const off = Math.hypot(x - D.x * k * d, y - D.y * k * d, z - D.z * k * d), l = at.iShape[i * 4], w = at.iShape[i * 4 + 1]
          if (off < (len * (1 - Math.min(k, 1)) + l) * 0.5) hidden += (l * w) / (len * len * Math.max(1 - k, 0.15) ** 2)
        }
        const cost = Math.min(hidden, 6) + side * 0.15 + rank * 0.03 + 0.02 / h + (D.y < -0.2 ? 0.3 : 0) + (1 - Math.abs(N.dot(D))) * 2.5 + Math.abs(T.dot(U)) * 0.8
        if (!best || cost < best.cost) best = { cost, P, D, R, U, d }
      }
    })
    if (!best) return
    const { P, D, R, U, d } = best
    const t = P.clone().addScaledVector(R, right * d * tan * aspect).addScaledVector(U, -below * d * tan)
    const p = t.clone().addScaledVector(D, d)
    p.y = Math.max(p.y, 0.12)
    c.autoRotate = false
    flying.current = true
    const o = { duration: calm() ? 0 : 1.5, ease: 'power2.inOut', overwrite: true }
    gsap.to(c.target, { x: t.x, y: t.y, z: t.z, ...o })
    gsap.to(camera.position, { x: p.x, y: p.y, z: p.z, ...o, onComplete: () => { flying.current = false } })
  }, [mark, free])

  useEffect(() => {
    const el = gl.domElement
    const fine = window.matchMedia('(hover: hover)').matches
    const stopTurning = () => { if (controls.current) controls.current.autoRotate = false; flying.current = false; gsap.killTweensOf([camera.position, controls.current?.target]) }

    // put the orbit centre at the depth of the line under the pointer: the view does not
    // change, but turning, panning and zooming now work relative to what is being looked at
    const refocus = (x, y) => {
      const c = controls.current
      if (!free || !c || uniforms.uBloom.value < 0.99) return
      const id = pick.current?.(x, y) ?? -1
      if (id < 0) return
      camera.getWorldDirection(dir)
      const depth = locate(id, 'iPos1', tmp).sub(camera.position).dot(dir)
      if (depth > 0.2) c.target.copy(camera.position).addScaledVector(dir, depth)
    }
    const centre = () => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }

    let down = null, pointers = 0, lastWheel = 0, lastHover = 0
    const onWheel = (e) => {
      if (!free) return onFree()
      stopTurning()
      if (e.timeStamp - lastWheel > 120) refocus(e.clientX, e.clientY)
      lastWheel = e.timeStamp
    }
    const onDown = (e) => {
      pointers++
      down = pointers === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null
      uniforms.uHover.value = -1
      if (!free) return
      stopTurning()
      refocus(...centre())
      const c = controls.current
      if (e.pointerType === 'touch' && c) {
        // far away one finger turns the flower; up close it slides along the lines, like a map
        const close = camera.position.distanceTo(c.target) < 5.5
        c.touches.ONE = close ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE
        c.touches.TWO = close ? THREE.TOUCH.DOLLY_ROTATE : THREE.TOUCH.DOLLY_PAN
      }
    }
    const onUp = (e) => {
      pointers = Math.max(0, pointers - 1)
      if (!down || e.type === 'pointercancel') return
      const touch = e.pointerType === 'touch'
      const still = Math.hypot(e.clientX - down.x, e.clientY - down.y) < (touch ? 12 : 6) && e.timeStamp - down.t < 600
      down = null
      if (!still) { if (!free) onFree(); return }
      // a fingertip is wide: take the nearest line within about 24 px
      const id = pick.current?.(e.clientX, e.clientY, touch ? 49 : 15) ?? -1
      if (id >= 0 && !free) onFree()
      onPick(id)
    }
    const onMove = (e) => {
      if (!fine || e.pointerType === 'touch' || e.buttons || e.timeStamp - lastHover < 70) return
      lastHover = e.timeStamp
      const id = pick.current?.(e.clientX, e.clientY) ?? -1
      uniforms.uHover.value = id
      el.style.cursor = id >= 0 ? 'pointer' : 'grab'
    }
    const onLeave = () => { uniforms.uHover.value = -1 }
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const c = controls.current
      const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]
      const zoom = { '+': 0.85, '=': 0.85, '-': 1 / 0.85, _: 1 / 0.85 }[e.key]
      if (!arrow && !zoom && e.key !== 'Enter') return
      e.preventDefault()
      if (!free || !c) return onFree()
      stopTurning()
      if (e.key === 'Enter') {
        const id = pick.current?.(...centre(), 81) ?? -1
        if (id >= 0) onPick(id)
      } else if (zoom) {
        refocus(...centre())
        const off = tmp.copy(camera.position).sub(c.target)
        off.setLength(THREE.MathUtils.clamp(off.length() * zoom, c.minDistance, c.maxDistance))
        camera.position.copy(c.target).add(off)
      } else if (e.shiftKey) {
        const off = tmp.copy(camera.position).sub(c.target)
        const s = new THREE.Spherical().setFromVector3(off)
        s.theta += arrow[0] * 0.12
        s.phi = THREE.MathUtils.clamp(s.phi - arrow[1] * 0.12, 0.05, c.maxPolarAngle)
        camera.position.copy(c.target).add(off.setFromSpherical(s))
      } else {
        const step = camera.position.distanceTo(c.target) * 0.06
        const move = tmp.setFromMatrixColumn(camera.matrix, 0).multiplyScalar(arrow[0] * step)
        move.addScaledVector(dir.setFromMatrixColumn(camera.matrix, 1), arrow[1] * step)
        camera.position.add(move)
        c.target.add(move)
      }
    }

    el.tabIndex = 0
    el.setAttribute('role', 'application')
    el.setAttribute('aria-label', 'Flower made of Hindi and Urdu poetry. Arrow keys move, Shift and arrow keys turn, plus and minus zoom, Enter opens the line in the middle of the view. Every line is also in the All verses list.')
    const on = [['wheel', onWheel, { capture: true, passive: true }], ['pointerdown', onDown, true], ['pointermove', onMove], ['pointerleave', onLeave], ['keydown', onKey]]
    on.forEach(([n, f, o]) => el.addEventListener(n, f, o))
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      on.forEach(([n, f, o]) => el.removeEventListener(n, f, o))
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [gl, camera, free, flower, pick, onFree, onPick, uniforms, dir, tmp])

  useImperativeHandle(apiRef, () => ({
    reset() {
      const c = controls.current
      if (!free || !c) return
      const t = new THREE.Vector3(), p = new THREE.Vector3()
      shot(t, p)
      const o = { duration: calm() ? 0 : 1.6, ease: 'sine.inOut', overwrite: true }
      gsap.to(c.target, { x: t.x, y: t.y, z: t.z, ...o })
      gsap.to(camera.position, { x: p.x, y: p.y, z: p.z, ...o, onComplete: () => { c.autoRotate = !calm() } })
    },
  }))

  return (
    <OrbitControls
      ref={controls}
      enabled={free}
      enableDamping
      dampingFactor={0.08}
      autoRotateSpeed={0.35}
      minDistance={0.3}
      maxDistance={40}
      maxPolarAngle={Math.PI * 0.94}
      enablePan
      screenSpacePanning
      zoomSpeed={2}
      zoomToCursor
    />
  )
}
