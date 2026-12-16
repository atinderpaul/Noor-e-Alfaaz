import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { solidVertex, solidFragment, glowVertex, glowFragment, pickFragment } from '../shaders/wordShaders'

/**
 * The whole flower — stem, leaves, sepals, every petal and the spiral centre — is one
 * InstancedBufferGeometry of sentence quads, drawn in two passes. No flower mesh exists.
 */
export default function TypographyFlower({ atlas, flower, uniforms, pickRef }) {
  const geometry = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1, 8, 1)
    const g = new THREE.InstancedBufferGeometry()
    g.index = base.index
    g.setAttribute('position', base.getAttribute('position'))
    g.setAttribute('uv', base.getAttribute('uv'))
    const four = new Set(['iUV', 'iShape', 'iFrom', 'iColor', 'iMeta'])
    for (const [k, arr] of Object.entries(flower.attributes)) {
      g.setAttribute(k, new THREE.InstancedBufferAttribute(arr, four.has(k) ? 4 : 3))
    }
    g.instanceCount = flower.count
    return g
  }, [flower])

  const [solid, glow, picker] = useMemo(() => {
    const u = { ...uniforms, uMap: { value: atlas.texture }, uAtlasSize: { value: new THREE.Vector2(atlas.canvas.width, atlas.canvas.height) } }
    return [
      new THREE.ShaderMaterial({ uniforms: u, vertexShader: solidVertex, fragmentShader: solidFragment, side: THREE.DoubleSide, alphaToCoverage: true }),
      new THREE.ShaderMaterial({
        uniforms: u, vertexShader: glowVertex, fragmentShader: glowFragment, side: THREE.DoubleSide,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
      new THREE.ShaderMaterial({
        uniforms: { ...u, uSel: { value: -1 }, uHover: { value: -1 }, uSelUv: { value: new THREE.Vector2(-1, -1) } },
        vertexShader: solidVertex, fragmentShader: pickFragment, side: THREE.DoubleSide }),
    ]
  }, [uniforms, atlas])

  // pick(clientX, clientY) -> number of the line nearest the pointer, or -1. It redraws the few
  // pixels around the pointer with line numbers for colours, so it matches the screen exactly.
  const { gl, camera } = useThree()
  useEffect(() => {
    const scene = new THREE.Scene()
    const mesh = new THREE.Mesh(geometry, picker)
    mesh.frustumCulled = false
    scene.add(mesh)
    const targets = {}
    const old = new THREE.Color()
    pickRef.current = (cx, cy, N = 15) => {
      const rt = (targets[N] ||= { t: new THREE.WebGLRenderTarget(N, N), px: new Uint8Array(N * N * 4) })
      const r = gl.domElement.getBoundingClientRect()
      const prev = gl.getRenderTarget(), alpha = gl.getClearAlpha()
      gl.getClearColor(old)
      camera.setViewOffset(r.width, r.height, cx - r.left - N / 2, cy - r.top - N / 2, N, N)
      gl.setRenderTarget(rt.t)
      gl.setClearColor(0x000000, 0)
      gl.clear()
      gl.render(scene, camera)
      gl.readRenderTargetPixels(rt.t, 0, 0, N, N, rt.px)
      camera.clearViewOffset()
      gl.setRenderTarget(prev)
      gl.setClearColor(old, alpha)
      let best = -1, bd = Infinity
      for (let i = 0; i < N * N; i++) {
        const n = rt.px[i * 4] + rt.px[i * 4 + 1] * 256 + rt.px[i * 4 + 2] * 65536
        const d = Math.hypot((i % N) - (N - 1) / 2, Math.floor(i / N) - (N - 1) / 2)
        if (n && d < bd) { bd = d; best = n - 1 }
      }
      return best
    }
    return () => { pickRef.current = null; Object.values(targets).forEach((x) => x.t.dispose()) }
  }, [gl, camera, geometry, picker, pickRef])

  return (
    <group>
      <mesh geometry={geometry} material={solid} frustumCulled={false} renderOrder={1} />
      <mesh geometry={geometry} material={glow} frustumCulled={false} renderOrder={2} />
    </group>
  )
}
