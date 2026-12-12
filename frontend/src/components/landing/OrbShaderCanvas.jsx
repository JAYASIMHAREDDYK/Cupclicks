import React, { useEffect, useRef, useState } from 'react';

const VERTEX_SHADER = `
  attribute vec3 aPosition;
  attribute float aLayer;
  attribute float aTint;
  attribute float aSize;

  uniform mat4 uProjection;
  uniform mat4 uView;
  uniform float uTime;
  uniform float uLoopDuration;
  uniform float uNoiseFreq;
  uniform float uNoiseAmp;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform float uRotationSpeed;
  uniform float uBreathAmp;
  uniform float uBreathSpeed;

  varying float vDepth;
  varying float vDensity;
  varying float vTint;
  varying float vSize;

  const float LAYER_NOISE_OFFSET = 9.0;

  vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + 2.0 * C.xxx;
    vec3 x3 = x0 - D.yyy;
    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0))
      + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 1.0 / 7.0;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  vec3 snoiseVec3(vec3 x) {
    float s = snoise(x);
    float s1 = snoise(vec3(x.y - 19.1, x.z + 33.4, x.x + 5.2));
    float s2 = snoise(vec3(x.z + 74.2, x.x - 124.5, x.y + 99.4));
    return vec3(s, s1, s2);
  }

  vec3 loopedNoise(vec3 p) {
    float angle = (uTime / uLoopDuration) * 6.28318530718;
    vec3 a = snoiseVec3(p);
    vec3 b = snoiseVec3(p + vec3(41.13, 82.23, 113.75));
    return a * cos(angle) + b * sin(angle);
  }

  vec3 curlNoise(vec3 p) {
    const float e = 0.01;
    vec3 dx = vec3(e, 0.0, 0.0);
    vec3 dy = vec3(0.0, e, 0.0);
    vec3 dz = vec3(0.0, 0.0, e);
    vec3 px0 = loopedNoise(p - dx); vec3 px1 = loopedNoise(p + dx);
    vec3 py0 = loopedNoise(p - dy); vec3 py1 = loopedNoise(p + dy);
    vec3 pz0 = loopedNoise(p - dz); vec3 pz1 = loopedNoise(p + dz);
    float x = (py1.z - py0.z) - (pz1.y - pz0.y);
    float y = (pz1.x - pz0.x) - (px1.z - px0.z);
    float z = (px1.y - px0.y) - (py1.x - py0.x);
    return vec3(x, y, z) / (2.0 * e);
  }

  mat3 rotationY(float a) {
    float s = sin(a);
    float c = cos(a);
    return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  }

  void main() {
    float layerSigned = aLayer - 0.5;
    vec3 noiseInput = aPosition * uNoiseFreq + vec3(layerSigned * LAYER_NOISE_OFFSET);
    vec3 disp = curlNoise(noiseInput) * uNoiseAmp;
    vec3 pos = aPosition + disp;

    pos *= 1.0 + uBreathAmp * sin(uTime * uBreathSpeed);
    pos = rotationY(uTime * uRotationSpeed) * pos;

    vec4 mv = uView * vec4(pos, 1.0);
    gl_Position = uProjection * mv;
    gl_PointSize = clamp(uSize * uPixelRatio * aSize * (1.0 / max(0.3, -mv.z)), 1.0, 32.0);

    vDepth = -mv.z;
    vDensity = length(disp);
    vTint = aTint;
    vSize = aSize;
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  uniform vec3 uColor;
  uniform vec3 uColorAccent;
  uniform float uOpacity;
  uniform float uNear;
  uniform float uFar;

  varying float vDepth;
  varying float vDensity;
  varying float vTint;
  varying float vSize;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;

    float big = clamp((vSize - 1.0) / 2.0, 0.0, 1.0);
    float falloff = mix(4.6, 2.2, big);
    float sprite = exp(-d * falloff);

    float depthFade = clamp((uFar - vDepth) / max(0.01, uFar - uNear), 0.0, 1.0);
    depthFade = 0.42 + 0.58 * depthFade;

    float densityBoost = 0.65 + 0.35 * smoothstep(0.04, 0.75, vDensity);
    vec3 col = mix(uColor, uColorAccent, vTint);

    float alpha = sprite * depthFade * densityBoost * uOpacity * mix(0.96, 0.55, big);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

function createPerspectiveMatrix(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function createLookAtMatrix(eyeX, eyeY, eyeZ, targetX, targetY, targetZ) {
  let zx = eyeX - targetX;
  let zy = eyeY - targetY;
  let zz = eyeZ - targetZ;
  const zLen = Math.hypot(zx, zy, zz) || 1;
  zx /= zLen; zy /= zLen; zz /= zLen;

  let xx = zz;
  let xy = 0;
  let xz = -zx;
  const xLen = Math.hypot(xx, xy, xz) || 1;
  xx /= xLen; xy /= xLen; xz /= xLen;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eyeX + xy * eyeY + xz * eyeZ),
    -(yx * eyeX + yy * eyeY + yz * eyeZ),
    -(zx * eyeX + zy * eyeY + zz * eyeZ),
    1,
  ]);
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function OrbShaderCanvas({
  className = '',
  particleCount = 52000,
  pointSize = 19,
  panX = 0,
  panY = 0,
  zoom = 1,
  glow = 1,
  accentHex = [0.88, 0.56, 0.08],
}) {
  const hostRef = useRef(null);
  const [fallback, setFallback] = useState(false);
  const motionRef = useRef({ panX, panY, zoom, glow });
  motionRef.current = { panX, panY, zoom, glow };

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';

    let gl;
    try {
      gl = canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      gl = null;
    }

    if (!gl) {
      setFallback(true);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setFallback(true);
      return;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setFallback(true);
      return;
    }

    setFallback(false);
    container.appendChild(canvas);

    const sphereRadius = 1.65;
    const goldenAngle = Math.PI * (1 + Math.sqrt(5));
    const positions = new Float32Array(particleCount * 3);
    const layers = new Float32Array(particleCount);
    const tints = new Float32Array(particleCount);
    const sizes = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      const phi = Math.acos(1 - (2 * i) / particleCount);
      const theta = goldenAngle * i;
      const hash1 = 43758.5453 * Math.sin(12.9898 * i);
      const jitter = (hash1 - Math.floor(hash1) - 0.5) * 0.08;
      const r = sphereRadius + jitter;
      const sinPhi = Math.sin(phi);

      positions[3 * i] = r * sinPhi * Math.cos(theta);
      positions[3 * i + 1] = r * sinPhi * Math.sin(theta);
      positions[3 * i + 2] = r * Math.cos(phi);
      layers[i] = 0.5;

      const hash2 = 43758.5453 * Math.sin(78.233 * i + 1.7);
      tints[i] = hash2 - Math.floor(hash2) < 0.16 ? 1.0 : 0.0;

      const hash3 = 43758.5453 * Math.sin(39.346 * i + 4.1);
      const u = hash3 - Math.floor(hash3);
      sizes[i] = u < 0.14 ? 2.2 + 5.5 * u : 0.85 + 0.4 * u;
    }

    const bindFloatAttr = (data, name, size) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(program, name);
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      }
      return buf;
    };

    gl.useProgram(program);
    const bPos = bindFloatAttr(positions, 'aPosition', 3);
    const bLayer = bindFloatAttr(layers, 'aLayer', 1);
    const bTint = bindFloatAttr(tints, 'aTint', 1);
    const bSize = bindFloatAttr(sizes, 'aSize', 1);

    const uLoc = (n) => gl.getUniformLocation(program, n);
    const locs = {
      uProjection: uLoc('uProjection'),
      uView: uLoc('uView'),
      uTime: uLoc('uTime'),
      uLoopDuration: uLoc('uLoopDuration'),
      uNoiseFreq: uLoc('uNoiseFreq'),
      uNoiseAmp: uLoc('uNoiseAmp'),
      uSize: uLoc('uSize'),
      uPixelRatio: uLoc('uPixelRatio'),
      uRotationSpeed: uLoc('uRotationSpeed'),
      uBreathAmp: uLoc('uBreathAmp'),
      uBreathSpeed: uLoc('uBreathSpeed'),
      uColor: uLoc('uColor'),
      uColorAccent: uLoc('uColorAccent'),
      uOpacity: uLoc('uOpacity'),
      uNear: uLoc('uNear'),
      uFar: uLoc('uFar'),
    };

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const fov = (44 * Math.PI) / 180;
    let camBaseDist = 5.4;
    let aspect = 1;

    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      aspect = w / h;
      const halfY = fov / 2;
      const halfX = Math.atan(Math.tan(halfY) * aspect);
      camBaseDist = (sphereRadius * 1.38) / Math.tan(Math.min(halfY, halfX));
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let targetMX = 0;
    let targetMY = 0;
    let curMX = 0;
    let curMY = 0;
    let curPanX = motionRef.current.panX;
    let curPanY = motionRef.current.panY;
    let curZoom = motionRef.current.zoom;
    let curGlow = motionRef.current.glow;

    const onPointerMove = (e) => {
      targetMX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetMY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    if (!reducedMotion) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }

    const onContextLost = (e) => {
      e.preventDefault();
      setFallback(true);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);

    let rafId = 0;
    let running = true;
    let visible = true;
    const startMs = performance.now();

    const renderFrame = () => {
      if (!running || !visible) return;
      const elapsed = reducedMotion ? 0 : (performance.now() - startMs) / 1000;
      const target = motionRef.current;

      curPanX += (target.panX - curPanX) * 0.08;
      curPanY += (target.panY - curPanY) * 0.08;
      curZoom += (target.zoom - curZoom) * 0.08;
      curGlow += (target.glow - curGlow) * 0.08;
      curMX += (targetMX - curMX) * 0.05;
      curMY += (targetMY - curMY) * 0.05;

      const camZ = camBaseDist * curZoom;
      const near = Math.max(0.1, camZ - 2.5 * sphereRadius - 1.2);
      const far = camZ + 2.5 * sphereRadius + 2.0;

      const proj = createPerspectiveMatrix(fov, aspect, near, far);
      const view = createLookAtMatrix(
        curPanX - 0.28 * curMX,
        curPanY + 0.28 * curMY,
        camZ,
        curPanX,
        curPanY,
        0
      );

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniformMatrix4fv(locs.uProjection, false, proj);
      gl.uniformMatrix4fv(locs.uView, false, view);
      gl.uniform1f(locs.uTime, elapsed);
      gl.uniform1f(locs.uLoopDuration, 15.0);
      gl.uniform1f(locs.uNoiseFreq, 0.65);
      gl.uniform1f(locs.uNoiseAmp, 0.15);
      gl.uniform1f(locs.uSize, pointSize);
      gl.uniform1f(locs.uPixelRatio, dpr);
      gl.uniform1f(locs.uRotationSpeed, 0.045);
      gl.uniform1f(locs.uBreathAmp, 0.09);
      gl.uniform1f(locs.uBreathSpeed, 1.45);
      gl.uniform3f(locs.uColor, 0.82, 0.33, 0.14);
      gl.uniform3f(locs.uColorAccent, accentHex[0], accentHex[1], accentHex[2]);
      gl.uniform1f(locs.uOpacity, 0.96 * curGlow);
      gl.uniform1f(locs.uNear, near);
      gl.uniform1f(locs.uFar, far);

      gl.drawArrays(gl.POINTS, 0, particleCount);
      rafId = requestAnimationFrame(renderFrame);
    };

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible && running) {
          cancelAnimationFrame(rafId);
          rafId = requestAnimationFrame(renderFrame);
        }
      },
      { threshold: 0 }
    );
    io.observe(container);

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      gl.deleteBuffer(bPos);
      gl.deleteBuffer(bLayer);
      gl.deleteBuffer(bTint);
      gl.deleteBuffer(bSize);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (canvas.parentNode === container) container.removeChild(canvas);
    };
  }, [particleCount, pointSize, accentHex]);

  return (
    <div ref={hostRef} className={`pointer-events-none relative h-full w-full ${className}`}>
      {fallback && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <div
            className="h-[440px] w-[440px] rounded-full opacity-75 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(254,240,138,0.8) 0%, rgba(254,215,170,0.6) 44%, rgba(255,253,249,0) 74%)',
            }}
          />
        </div>
      )}
    </div>
  );
}
