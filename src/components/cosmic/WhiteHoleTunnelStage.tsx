import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createSafeWebGLRenderer, disposeSceneResources } from './webglUtils.ts';

interface WhiteHoleTunnelStageProps {
  /** Scroll progress 0..1 across sticky White Hole -> Color Emergence -> Wormhole Tunnel -> White Breakout */
  progress: number;
  className?: string;
}

const WORMHOLE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WORMHOLE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  varying vec2 vUv;

  vec3 spectrum(float t) {
    // Rich psychedelic spectrum: crimson, orange, cyan, violet, lime, magenta
    vec3 a = vec3(0.5, 0.5, 0.5);
    vec3 b = vec3(0.5, 0.5, 0.5);
    vec3 c = vec3(1.0, 1.0, 1.0);
    vec3 d = vec3(0.0, 0.33, 0.67);
    return a + b * cos(6.28318 * (c * t + d));
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);

    // 1. Monochrome White Hole phase (0.0 -> 0.42)
    float whitePhase = 1.0 - smoothstep(0.38, 0.48, uProgress);
    float coreBlack = smoothstep(0.08, 0.145, r);
    float whiteRing = exp(-pow((r - 0.165) * 26.0, 2.0)) * 1.4;
    float whiteHalo = exp(-max(0.0, r - 0.16) * 5.2) * 0.55;
    float rays = 0.8 + 0.2 * sin(a * 16.0 - uTime * 2.5 + r * 14.0);
    vec3 whiteHoleCol = vec3((whiteRing + whiteHalo * rays) * coreBlack);

    // 2. Wavy Multicolor Psychedelic Kaleidoscope Wormhole Tunnel (0.48 -> 0.90)
    float tunnelPhase = smoothstep(0.45, 0.62, uProgress) * (1.0 - smoothstep(0.86, 0.97, uProgress));
    float petals = 7.0;
    float wave = 0.16 * sin(a * petals + uTime * 2.2 - r * 8.0) +
                 0.09 * cos(a * (petals * 2.0) - uTime * 1.8 + r * 12.0);
    float warpedR = max(0.02, r + wave * (0.35 + 0.65 * r));
    float logR = 0.42 / warpedR - uTime * 0.85 - uProgress * 6.0;

    float foldA = abs(sin(a * petals * 0.5 + sin(logR * 1.6) * 0.6));
    vec3 chroma = spectrum(logR * 0.28 + foldA * 0.42 + uTime * 0.08);
    float rib = 0.55 + 0.45 * sin(logR * 9.0 + foldA * 5.0);
    vec3 tunnelCol = chroma * rib * smoothstep(0.04, 0.22, r);

    // Subtle off-white flash / breakout envelope
    float flash = exp(-pow((uProgress - 0.46) * 18.0, 2.0)) * 0.92;
    float finalWhite = smoothstep(0.84, 0.96, uProgress);

    vec3 outCol = mix(vec3(0.0), whiteHoleCol, whitePhase);
    outCol = mix(outCol, tunnelCol, tunnelPhase);
    outCol = mix(outCol, vec3(0.949, 0.949, 0.941), clamp(flash + finalWhite, 0.0, 1.0));

    gl_FragColor = vec4(outCol, 1.0);
  }
`;

/**
 * Full-bleed WebGL Stage for Section 06 of the Reference Video:
 * White Hole Singularity (black center + glowing white ring) -> Light Flash ->
 * Wavy Multicolor Kaleidoscope Wormhole Tunnel -> Stark #F2F2F0 Canvas Breakout.
 */
export const WhiteHoleTunnelStage: React.FC<WhiteHoleTunnelStageProps> = ({
  progress,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'w-full h-full block';
    container.appendChild(canvas);

    const safe = createSafeWebGLRenderer(canvas, { alpha: false, shadows: false });

    if (!safe) {
      // 2D Canvas fallback preserving the exact 4-phase color choreography
      const ctx = canvas.getContext('2d');
      let raf = 0;
      const start = performance.now();

      const draw2d = (now: number) => {
        raf = requestAnimationFrame(draw2d);
        if (!ctx || document.hidden) return;
        const w = (canvas.width = container.clientWidth || 640);
        const h = (canvas.height = container.clientHeight || 480);
        const p = Math.max(0, Math.min(1, progressRef.current));
        const t = (now - start) * 0.001;
        const cx = w / 2;
        const cy = h / 2;

        if (p > 0.88) {
          ctx.fillStyle = '#F2F2F0';
          ctx.fillRect(0, 0, w, h);
          return;
        }

        ctx.fillStyle = p > 0.42 && p < 0.52 ? '#F2F2F0' : '#000000';
        ctx.fillRect(0, 0, w, h);

        const maxR = Math.min(w, h) * 0.55;
        if (p < 0.48) {
          // White hole ring
          const r = maxR * (0.22 + p * 0.25);
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 4;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
          ctx.fillStyle = '#000000';
          ctx.fill();
        } else {
          // Wavy chromatic wormhole rings
          for (let ring = 12; ring >= 1; ring--) {
            const rad = ((ring / 12 + (t * 0.35 + p * 3) % 1) % 1) * maxR * 1.4;
            const hue = (ring * 32 + t * 80) % 360;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.strokeStyle = `hsla(${hue}, 88%, 60%, 0.78)`;
            ctx.lineWidth = 8;
            ctx.stroke();
          }
        }
      };
      raf = requestAnimationFrame(draw2d);
      return () => {
        cancelAnimationFrame(raf);
        canvas.remove();
      };
    }

    const { renderer, isSoftware } = safe;
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.z = 1;

    const uniforms = {
      uTime: { value: 0 },
      uProgress: { value: 0 },
    };

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const quadMat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: WORMHOLE_VERTEX,
      fragmentShader: WORMHOLE_FRAGMENT,
      depthWrite: false,
    });
    scene.add(new THREE.Mesh(quadGeo, quadMat));

    // Add stippled star/particle stream spiraling into / out of the White Hole
    const starCount = isSoftware ? 350 : 950;
    const starPositions = new Float32Array(starCount * 3);
    const starAngles = new Float32Array(starCount);
    const starRadii = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.24 + Math.random() * 1.15;
      starAngles[i] = a;
      starRadii[i] = r;
      starPositions[i * 3] = Math.cos(a) * r;
      starPositions[i * 3 + 1] = Math.sin(a) * r;
      starPositions[i * 3 + 2] = 0.1;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.014,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    scene.add(starPoints);

    const quadMesh = scene.children[0] as THREE.Mesh;
    const quadMeshResize = (aspect: number) => {
      quadMesh.geometry.dispose();
      quadMesh.geometry = new THREE.PlaneGeometry(2 * Math.max(1, aspect), 2 * Math.max(1, 1 / aspect));
    };

    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const aspect = w / h;
      camera.left = -aspect;
      camera.right = aspect;
      camera.top = 1;
      camera.bottom = -1;
      camera.updateProjectionMatrix();
      quadMeshResize(aspect);
      renderer.setSize(w, h, false);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.getElapsedTime();
      const p = Math.max(0, Math.min(1, progressRef.current));

      uniforms.uTime.value = t;
      uniforms.uProgress.value = p;

      starMat.opacity = p < 0.45 ? 0.85 : Math.max(0, 1 - (p - 0.45) * 4);
      const posAttr = starGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < starCount; i++) {
        starAngles[i] += dt * (0.25 + (1 - Math.min(1, starRadii[i])) * 0.45);
        arr[i * 3] = Math.cos(starAngles[i]) * starRadii[i];
        arr[i * 3 + 1] = Math.sin(starAngles[i]) * starRadii[i];
      }
      posAttr.needsUpdate = true;

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      disposeSceneResources(scene);
      renderer.dispose();
      canvas.remove();
    };
  }, []);

  // Derived Telemetry Readouts matching reference video 01:12–01:25
  const clamped = Math.max(0, Math.min(1, progress));
  const mass = Math.min(1, clamped * 2.2).toFixed(2);
  const colorPct = Math.round(Math.max(0, Math.min(100, (clamped - 0.42) * 320)));
  const romanDims = ['I/V', 'II/V', 'III/V', 'IV/V', 'V/V'];
  const dimLabel = romanDims[Math.min(4, Math.floor(clamped * 4.9))];
  const scaleExp = (1 + clamped * 5).toFixed(2);
  const isBreakout = clamped > 0.84;

  return (
    <div className={`relative w-full h-full overflow-hidden select-none ${className}`}>
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-Left Video-Exact Telemetry Readout */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-6 left-6 z-20 font-mono text-[10px] leading-relaxed tracking-[0.12em] transition-colors duration-300 ${
          isBreakout ? 'text-zinc-700' : 'text-zinc-400'
        }`}
      >
        <div>white hole</div>
        <div className="tabular-nums">mass &nbsp;{mass} M</div>
        <div className="tabular-nums">color {colorPct}%</div>
        <div>dimension {dimLabel}</div>
        <div className="tabular-nums">scale x{scaleExp} · 10⁶</div>
      </div>
    </div>
  );
};
