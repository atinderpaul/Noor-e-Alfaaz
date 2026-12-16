import { useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import gsap from 'gsap'
import { STEM } from '../utils/petalCoordinates'

const DEG = Math.PI / 180
const smooth = THREE.MathUtils.smoothstep
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Scripted cinematography while the flower grows (values tweened by the master timeline),
 * then hands over to free movement: turn, pan anywhere, and zoom right up to a single line.
 * Also aims the torch, which comes on by itself as the camera gets close.
 */
export default function CameraController({ cam, uniforms, flower, pick, free, onFree, onPick, apiRef }) {
  const { camera, size, gl } = useThree()
  const controls = useRef()
  const target = useRef(new THREE.Vector3(0, 1, 0))
  const curve = useMemo(() => new THREE.CubicBezierCurve3(STEM.P0, STEM.P1, STEM.P2, STEM.P3), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const dir = useMemo(() => new THREE.Vector3(), [])

  const view = useMemo(() => new URLSearchParams(window.location.search).get('view')?.split(',').map(Number), [])

  // the timeline's current shot, as a target and a camera position
  const shot = (toTarget, toPos) => {
    // follow the bud as the stem lifts it; keep the whole sculpture in frame on any aspect
    curve.getPoint(uniforms.uGrow.value, tmp)
    tmp.y += 0.3 + 0.5 * uniforms.uBudScale.value
    toTarget.set(0, cam.ty, 0).lerp(tmp, cam.follow)
    const r = cam.radius / Math.min(1, (size.width / size.height) * 0.95)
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
    camera.getWorldDirection(uniforms.uTorchDir.value)
    // the sway slows to a stop up close, so a line holds still while it is read
    uniforms.uSwayTime.value += Math.min(dt, 0.05) * (calm() ? 0 : 1 - smooth(uniforms.uTorch.value, 0, 0.6))
  })

  useEffect(() => {
    const c = controls.current
    if (!free || !c) return
    c.target.copy(target.current)
    c.autoRotate = !calm()
    c.update()
  }, [free])

  useEffect(() => {
    const el = gl.domElement
    const fine = window.matchMedia('(hover: hover)').matches
    const P1 = flower.attributes.iPos1
    const stopTurning = () => { if (controls.current) controls.current.autoRotate = false; gsap.killTweensOf([camera.position, controls.current?.target]) }

    // put the orbit centre at the depth of the line under the pointer: the view does not
    // change, but turning, panning and zooming now work relative to what is being looked at
    const refocus = (x, y) => {
      const c = controls.current
      if (!free || !c || uniforms.uBloom.value < 0.99) return
      const id = pick.current?.(x, y) ?? -1
      if (id < 0) return
      camera.getWorldDirection(dir)
      const depth = tmp.fromArray(P1, id * 3).sub(camera.position).dot(dir)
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
    }
    const onUp = (e) => {
      pointers = Math.max(0, pointers - 1)
      if (!down || e.type === 'pointercancel') return
      const still = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && e.timeStamp - down.t < 600
      down = null
      if (!still) { if (!free) onFree(); return }
      const id = pick.current?.(e.clientX, e.clientY) ?? -1
      if (id >= 0) { if (!free) onFree(); onPick(id) }
    }
    const onMove = (e) => {
      if (!fine || e.buttons || e.timeStamp - lastHover < 70) return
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
    el.setAttribute('aria-label', 'Flower made of Hindi and Urdu poetry. Arrow keys move, Shift and arrow keys turn, plus and minus zoom, Enter opens the line in the middle of the view. Every line is also in the All lines list.')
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
      maxDistance={60}
      maxPolarAngle={Math.PI * 0.94}
      enablePan
      screenSpacePanning
      zoomSpeed={2}
      zoomToCursor
    />
  )
}
