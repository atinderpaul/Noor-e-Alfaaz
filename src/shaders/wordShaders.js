// Every sentence is one instanced quad. The vertex shader flies it along a curved path,
// lands it on its petal/leaf/stem guide, unfolds it about its hinge, bends it onto the
// surface, carries the head up the growing stem and lights it. Two passes share it:
//   SOLID — the sentences themselves (alpha-to-coverage glyphs)
//   GLOW  — a faint additive trail on sentences while they travel

const vertex = /* glsl */ `
  attribute vec3 iPos0, iPos1, iTan0, iTan1, iNrm0, iNrm1, iHinge, iPink;
  attribute vec4 iUV, iShape, iFrom, iColor, iMeta;

  uniform float uTime, uGrow, uAssemble, uBudScale, uBloom, uLeaf, uLeafOpen, uSway;
  uniform vec3 uB0, uB1, uB2, uB3, uHeadBase;
  uniform float uSwayTime, uSel, uHover, uPink;
  uniform vec2 uSelUv;

  varying vec2 vUv;
  varying vec4 vRect;
  varying vec3 vColor;
  varying float vVis, vFly, vFace, vMark, vTone;
  varying vec3 vWp, vBase;
  flat varying float vId;

  vec3 bez(float t) {
    float s = 1.0 - t;
    return s*s*s*uB0 + 3.0*s*s*t*uB1 + 3.0*s*t*t*uB2 + t*t*t*uB3;
  }
  mat3 rotZX(float az, float ax) {
    float cz = cos(az), sz = sin(az), cx = cos(ax), sx = sin(ax);
    return mat3(cz, sz, 0., -sz, cz, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., cx, sx, 0., -sx, cx);
  }

  void main() {
    float comp = iMeta.x;
    float seed = iColor.w;
    vUv = uv;
    vRect = iUV;
    vec2 p = position.xy;
    float len = iShape.x, h = iShape.y;

    // ---- where in its life is this sentence?
    float local, uo;
    if (comp < 0.5) {                    // stem: sentences arrive just behind the growing tip
      local = clamp((uGrow * 1.07 - iFrom.w) / 0.07, 0.0, 1.0);
      uo = 1.0;
    } else if (comp < 1.5) {             // leaves
      local = clamp((uLeaf - iFrom.w * 0.72) / 0.28, 0.0, 1.0);
      uo = smoothstep(0.0, 1.0, clamp((uLeafOpen - iMeta.y * 0.6) / 0.4, 0.0, 1.0));
    } else {                             // centre, petals, sepals
      local = clamp((uAssemble - iFrom.w * 0.94) / 0.06, 0.0, 1.0);
      uo = comp < 2.5 ? 1.0 : smoothstep(0.0, 1.0, clamp((uBloom - iMeta.y) / 0.26, 0.0, 1.0));
    }

    // ---- unfold: rotate about the petal/leaf hinge, preserving distance
    vec3 d0 = iPos0 - iHinge, d1 = iPos1 - iHinge;
    vec3 target = iHinge + normalize(mix(d0, d1, uo) + 1e-6) * mix(length(d0), length(d1), uo);
    vec3 T = normalize(mix(iTan0, iTan1, uo));
    vec3 N = normalize(mix(iNrm0, iNrm1, uo));
    N = normalize(N - dot(N, T) * T);

    // ---- the head rides the tip of the growing stem; the bud itself grows
    float scale = 1.0;
    if (comp > 1.5) {
      target = bez(uGrow) + uBudScale * (target - uHeadBase);
      scale = uBudScale;
    }

    // ---- gentle breathing sway about the base of the stem
    float sw = iMeta.z * uSway;
    mat3 R = rotZX(sw * 0.028 * sin(uSwayTime * 0.5), sw * 0.02 * sin(uSwayTime * 0.37 + 1.3));
    target = R * target; T = R * T; N = R * N;
    vec3 B = cross(N, T);

    // ---- text always reads left to right on screen: the letters turn inside their quad,
    //      the quad itself (and so the flower's shape) stays as it is
    if (local > 0.7) {
      vec3 vp = (viewMatrix * vec4(target, 1.0)).xyz, vt = mat3(viewMatrix) * T;
      bool back = dot(N, cameraPosition - target) < 0.0;
      bool left = vp.x * vt.z - vt.x * vp.z < 0.0;
      if (left) vUv.x = 1.0 - vUv.x;
      if (left != back) vUv.y = 1.0 - vUv.y;
    }

    len *= scale; h *= scale;
    vec3 surf = T * (p.x * len) + B * (p.y * h)
              + N * (iShape.z * scale * 4.0 * p.x * p.x + iShape.w * scale * 4.0 * p.y * p.y);

    // ---- the journey: a curved path from the surrounding dark into place
    float e = 1.0 - pow(1.0 - local, 3.0);
    vec3 O = target + iFrom.xyz;
    if (O.y < 0.2) O.y = 0.2 + fract(seed * 13.0);
    vec3 swirl = vec3(sin(seed * 81.0), 0.4 + cos(seed * 37.0) * 0.5, cos(seed * 53.0)) * 0.9;
    vec3 C = mix(O, target, 0.45) + swirl + cross(normalize(target - O + 1e-5), vec3(0.0, 1.0, 0.0)) * 1.1;
    vec3 pos = (1.0 - e) * (1.0 - e) * O + 2.0 * (1.0 - e) * e * C + e * e * target;

    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float settle = smoothstep(0.55, 1.0, local);
    vec3 bill = (camRight * p.x * len + camUp * p.y * h) * mix(0.35, 1.0, e);
    vec3 wp = pos + mix(bill, surf, settle);

    vVis = smoothstep(0.02, 0.45, local);
    vFly = 1.0 - settle;

    // ---- light: soft key, pale rim, low ambient (teal, or pink when uPink is 1)
    vec3 V = normalize(cameraPosition - wp);
    vec3 L = normalize(vec3(0.45, 0.85, 0.55));
    float diff = abs(dot(N, L));
    float rim = pow(1.0 - abs(dot(N, V)), 3.0);
    vec3 base = mix(iColor.rgb, iPink, uPink);
    vColor = base * (0.28 + 0.8 * diff) * mix(vec3(0.96, 1.0, 0.99), vec3(1.0, 0.95, 0.97), uPink)
           + mix(vec3(0.62, 1.0, 0.93), vec3(1.0, 0.86, 0.62), uPink) * rim * 0.12 * (0.3 + dot(base, vec3(0.33)));
    if (wp.y < 0.0) vVis = 0.0;

    // ---- reading aids: the torch, and the mark on the line being read (colour only)
    vWp = wp; vBase = base; vFace = abs(dot(N, V));
    vId = float(gl_InstanceID);
    vTone = mix(0.34, 1.0, fract(seed * 7.0));   // neighbours differ in brightness under the torch, so each line stands apart
    vMark = abs(vId - uSel) < 0.5 || distance(iUV.xy, uSelUv) < 1e-5 ? 1.0 : (abs(vId - uHover) < 0.5 ? 0.6 : 0.0);

    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
    // the chosen line (or the one under the pointer) keeps its place but is drawn in front, so overlapping lines cannot hide it
    if (vMark > 0.5 && gl_Position.w > 0.05) gl_Position.z = mix(gl_Position.z, -gl_Position.w, 0.9);
  }
`

const fragHead = /* glsl */ `
  uniform highp sampler2DArray uMap;
  uniform vec2 uAtlasSize;
  varying vec2 vUv;
  varying vec4 vRect;
  varying vec3 vColor;
  varying float vVis, vFly, vFace, vMark, vTone;
  varying vec3 vWp, vBase;
  flat varying float vId;
  vec3 atlasUv() {
    float layer = floor(vRect.x * 0.5 + 1e-4);
    return vec3(mix(vRect.x, vRect.z, vUv.x) - layer * 2.0, mix(vRect.y, vRect.w, vUv.y), layer);
  }
`

export const solidVertex = vertex
export const solidFragment = fragHead + /* glsl */ `
  uniform vec3 uTorchPos, uTorchDir;
  uniform float uTorch, uFocus, uPink;
  void main() {
    if (vVis < 0.002) discard;
    vec3 uv = atlasUv();
    float a = texture(uMap, uv).r;
    // keep thin strokes from vanishing in small mip levels
    vec2 dx = dFdx(uv.xy * uAtlasSize), dy = dFdy(uv.xy * uAtlasSize);
    float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
    a *= 1.0 + lod * 0.28;
    float th = mix(1.0, 0.42, vVis);
    float cov = smoothstep(th - 0.14, th + 0.14, a);
    if (cov < 0.01) discard;
    vec3 col = vColor * (1.0 + 0.45 * vFly) + mix(vec3(0.75, 1.0, 0.95), vec3(1.0, 0.9, 0.75), uPink) * 0.1 * vFly;
    // a torch held at the camera: lights what is in the middle of the view, in the line's own hue
    vec3 ray = vWp - uTorchPos;
    float dist = length(ray);
    float cone = smoothstep(0.955, 0.994, dot(ray / dist, uTorchDir));
    float behind = max(dist / uFocus - 1.0, 0.0) * 3.5;
    float m = max(max(vBase.r, vBase.g), max(vBase.b, 1e-3));
    vec3 lit = mix(vBase / m, mix(vec3(0.88, 1.0, 0.97), vec3(1.0, 0.94, 0.82), uPink), mix(0.16, 0.22, uPink)) * min(1.0, 1.7 * sqrt(m)) * (0.55 + 0.45 * vFace) * vTone;
    col = mix(col, max(col, lit), uTorch * cone / (1.0 + behind * behind));
    col = mix(col, vec3(1.0, 0.80, 0.30), vMark);
    gl_FragColor = vec4(col, cov);
  }
`

export const glowVertex = vertex
export const glowFragment = fragHead + /* glsl */ `
  void main() {
    if (vFly < 0.01 || vVis < 0.01) discard;
    float halo = texture(uMap, atlasUv(), 2.5).r;
    gl_FragColor = vec4(vColor * halo * vFly * vVis * 0.35, 1.0);
  }
`

// PICK — never shown: writes each line's number as a colour, to find the line under the pointer
export const pickFragment = fragHead + /* glsl */ `
  void main() {
    if (vVis < 0.5 || texture(uMap, atlasUv()).r < 0.3) discard;
    float n = vId + 1.0;
    gl_FragColor = vec4(mod(n, 256.0), mod(floor(n / 256.0), 256.0), floor(n / 65536.0), 255.0) / 255.0;
  }
`
