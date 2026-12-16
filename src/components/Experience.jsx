import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import TypographyFlower from './TypographyFlower'
import ReflectiveFloor from './ReflectiveFloor'
import NightSky from './NightSky'
import CameraController from './CameraController'
import { createGrowthTimeline } from '../animations/growthTimeline'
import { STEM } from '../utils/petalCoordinates'

const SCENE = {
  teal: { night: '#030708', ambient: '#e6fffb', key: '#9ff0e6', floor: '#131a1a' },
  pink: { night: '#070306', ambient: '#ffe6ee', key: '#ffb3c8', floor: '#1a1418' },
}

function Lighting({ look }) {
  // lights for the glossy floor; the sentences carry their own key and rim light in-shader
  return (
    <>
      <ambientLight intensity={1} color={look.ambient} />
      <pointLight position={[3, 8, 5]} intensity={40} distance={30} color={look.key} />
      <spotLight position={[-6, 10, -4]} angle={0.5} penumbra={1} intensity={60} color="#ffe2b8" />
    </>
  )
}

export default function Experience({ atlas, flower, playId, free, onFree, onPick, mark, apiRef, small, theme }) {
  const pick = useRef()
  const look = SCENE[theme]
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 }, uGrow: { value: 0 }, uAssemble: { value: 0 }, uBudScale: { value: 0.16 },
      uBloom: { value: 0 }, uLeaf: { value: 0 }, uLeafOpen: { value: 0 }, uSway: { value: 0 }, uDust: { value: 0 },
      uB0: { value: STEM.P0 }, uB1: { value: STEM.P1 }, uB2: { value: STEM.P2 }, uB3: { value: STEM.P3 },
      uHeadBase: { value: flower.headBase },
      uSwayTime: { value: 0 }, uPink: { value: theme === 'pink' ? 1 : 0 }, uSel: { value: -1 }, uHover: { value: -1 }, uSelUv: { value: new THREE.Vector2(-1, -1) },
      uTorch: { value: 0 }, uFocus: { value: 10 }, uTorchPos: { value: new THREE.Vector3() }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) },
    }),
    [flower]
  )
  const cam = useMemo(() => ({}), [])

  useLayoutEffect(() => {
    const tl = createGrowthTimeline(uniforms, cam, { onComplete: onFree })
    // dev helpers: ?seek=12 jumps into the growth, &pause freezes it there
    const q = new URLSearchParams(window.location.search)
    const seek = Number(q.get('seek'))
    if (seek && playId === 0) {
      tl.seek(seek)
      if (q.has('pause')) tl.pause()
    }
    return () => tl.kill()
  }, [uniforms, cam, playId, onFree])

  useEffect(() => {
    uniforms.uSel.value = mark.id
    if (mark.uv) uniforms.uSelUv.value.set(mark.uv[0], mark.uv[1])
    else uniforms.uSelUv.value.set(-1, -1)
  }, [uniforms, mark])

  useFrame((_, dt) => {
    uniforms.uTime.value += Math.min(dt, 0.05)
    // the petals fade from one colour to the other
    uniforms.uPink.value += ((theme === 'pink' ? 1 : 0) - uniforms.uPink.value) * (1 - Math.exp(-Math.min(dt, 0.05) * 5))
  })

  return (
    <>
      <color attach="background" args={[look.night]} />
      <fogExp2 attach="fog" args={[look.night, 0.03]} />
      <Lighting look={look} />
      <TypographyFlower atlas={atlas} flower={flower} uniforms={uniforms} pickRef={pick} />
      <NightSky uniforms={uniforms} />
      <ReflectiveFloor resolution={small ? 512 : 1024} color={look.floor} />
      <CameraController cam={cam} uniforms={uniforms} flower={flower} pick={pick} free={free} onFree={onFree} onPick={onPick} mark={mark} apiRef={apiRef} />
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur luminanceThreshold={0.86} luminanceSmoothing={0.2} intensity={0.35} radius={0.6} />
        <Vignette eskil={false} offset={0.3} darkness={0.6} />
      </EffectComposer>
    </>
  )
}
