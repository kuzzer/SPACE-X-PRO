import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { createSafeWebGLRenderer, disposeSceneResources } from './webglUtils.ts';

interface ObserverCubesStageProps {
  uiTheme?: 'dark' | 'light';
  /** Scroll progress 0..1: 0-0.45 Observer Eye -> 0.45-0.68 Cube Fracture -> 0.68-1.0 Perspective Floor + Cursor Spotlight */
  scrollProgress?: number;
  className?: string;
}

/**
 * Interactive Observer Perception Field:
 * Seamlessly morphs from a hyper-detailed fibrous monochrome Eye tracking the cursor,
 * into fracturing 3D white voxel cubes descending onto an illuminated perspective floor grid
 * with cursor-reactive dynamic shadows.
 */
export const ObserverCubesStage: React.FC<ObserverCubesStageProps> = ({
  uiTheme = 'dark',
  scrollProgress,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef(uiTheme);
  themeRef.current = uiTheme;

  // Fallback internal phase when rendered standalone without sticky scroll driver
  const [internalPhase, setInternalPhase] = useState(0);
  const progress = scrollProgress !== undefined ? Math.max(0, Math.min(1, scrollProgress)) : internalPhase;
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });

  // Precompute 120 realistic iris radial striations
  const irisStrands = useMemo(
    () =>
      Array.from({ length: 120 }, (_, i) => {
        const angle = (i / 120) * Math.PI * 2;
        const inner = 26 + ((i * 7) % 11);
        const outer = 72 + ((i * 13) % 14);
        const alpha = 0.22 + ((i * 19) % 45) / 100;
        return {
          x1: 160 + Math.cos(angle) * inner,
          y1: 160 + Math.sin(angle) * inner,
          x2: 160 + Math.cos(angle) * outer,
          y2: 160 + Math.sin(angle) * outer,
          alpha,
        };
      }),
    []
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'w-full h-full block';
    container.appendChild(canvas);

    const safe = createSafeWebGLRenderer(canvas, { alpha: true, shadows: true });
    if (!safe) {
      return () => canvas.remove();
    }

    const { renderer, isSoftware } = safe;
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 1) / (container.clientHeight || 1),
      0.1,
      80
    );
    camera.position.set(0, 3.6, 8.8);
    camera.lookAt(0, 0.25, 0);

    // Architectural Perspective Floor Grid with Tiled Reflections & Shadow Receiving
    const floorGeo = new THREE.PlaneGeometry(42, 42);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x050507,
      roughness: 0.78,
      metalness: 0.12,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.35;
    floor.receiveShadow = true;
    scene.add(floor);

    const gridHelper = new THREE.GridHelper(36, 28, 0xffffff, 0x3f3f46);
    gridHelper.position.y = -1.33;
    const gridMat = gridHelper.material as THREE.Material | THREE.Material[];
    if (Array.isArray(gridMat)) {
      gridMat.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.22;
      });
    } else {
      gridMat.transparent = true;
      gridMat.opacity = 0.22;
    }
    scene.add(gridHelper);

    // Clustered Matte-White Shaded 3D Geometric Cubes (exact reference match)
    const cubes: Array<{
      mesh: THREE.Mesh;
      basePos: THREE.Vector3;
      explodeDir: THREE.Vector3;
      phase: number;
      speed: number;
      baseScale: number;
    }> = [];

    const cubeCoords: Array<[number, number, number, number]> = [
      [-2.1, -0.55, -0.6, 0.78],
      [-1.1, 0.15, 0.4, 0.64],
      [-0.25, -0.75, -1.25, 0.92],
      [0.85, 0.2, -0.35, 0.72],
      [1.95, -0.45, 0.55, 0.84],
      [0.15, 0.88, 0.9, 0.52],
      [-1.45, 0.95, -0.15, 0.56],
      [1.35, 0.92, -1.1, 0.62],
      [-0.65, -0.15, 1.35, 0.58],
      [2.65, 0.12, -0.9, 0.48],
      [-2.85, 0.35, -1.3, 0.46],
      [0.4, -0.82, 0.15, 0.68],
    ];

    const cubeMat = new THREE.MeshStandardMaterial({
      color: 0xf4f4f5,
      roughness: 0.42,
      metalness: 0.08,
    });

    const edgeMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
    });

    const limit = isSoftware ? 7 : cubeCoords.length;
    for (let i = 0; i < limit; i++) {
      const [x, y, z, s] = cubeCoords[i];
      const geo = new THREE.BoxGeometry(s, s, s);
      const mesh = new THREE.Mesh(geo, cubeMat);
      mesh.position.set(x, y, z);
      mesh.castShadow = !isSoftware;
      mesh.receiveShadow = !isSoftware;

      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
      mesh.add(edges);
      scene.add(mesh);

      const dir = new THREE.Vector3(x, y + 0.4, z).normalize();
      cubes.push({
        mesh,
        basePos: new THREE.Vector3(x, y, z),
        explodeDir: dir,
        phase: i * 1.05,
        speed: 0.35 + (i % 4) * 0.14,
        baseScale: 1,
      });
    }

    // Cursor-Reactive Spotlight + Crisp Rim Light
    const ambient = new THREE.AmbientLight(0xffffff, 0.22);
    scene.add(ambient);

    const spot = new THREE.SpotLight(0xffffff, 52, 32, Math.PI / 4.4, 0.58, 1.3);
    spot.position.set(0, 7.8, 4.8);
    if (!isSoftware) {
      spot.castShadow = true;
      spot.shadow.mapSize.width = 1024;
      spot.shadow.mapSize.height = 1024;
    }
    scene.add(spot);
    scene.add(spot.target);

    const target = { x: 0, y: 0, sx: 0, sy: 0 };
    const onMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      target.x = Math.max(-1.25, Math.min(1.25, nx));
      target.y = Math.max(-1.25, Math.min(1.25, ny));
      setEyeOffset({ x: target.x * 16, y: target.y * 12 });
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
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

      const t = clock.getElapsedTime();
      const p = progressRef.current;
      const isLight = themeRef.current === 'light';

      floorMat.color.setHex(isLight ? 0xe4e4e0 : 0x040406);
      cubeMat.color.setHex(isLight ? 0x18181b : 0xf4f4f5);
      edgeMat.color.setHex(isLight ? 0x000000 : 0xffffff);
      ambient.intensity = isLight ? 0.65 : 0.2;

      target.sx += (target.x - target.sx) * 0.08;
      target.sy += (target.y - target.sy) * 0.08;

      spot.position.x = target.sx * 4.8;
      spot.position.z = 3.8 + target.sy * 2.8;
      spot.target.position.set(target.sx * 2.6, -1.35, target.sy * 2.2);
      spot.target.updateMatrixWorld();

      // Cube stage visibility ramps in sharply during 0.42 -> 0.72
      const cubeReveal = Math.max(0, Math.min(1, (p - 0.36) / 0.3));
      const settle = Math.max(0, Math.min(1, (p - 0.56) / 0.32));
      const floorOpacity = Math.max(0.06, cubeReveal * 0.24);
      if (Array.isArray(gridMat)) {
        gridMat.forEach((m) => (m.opacity = floorOpacity));
      } else {
        gridMat.opacity = floorOpacity;
      }

      // Camera subtly sweeps down from center into the cube floor perspective
      camera.position.y = 2.1 + settle * 1.75 - target.sy * 0.35;
      camera.position.z = 7.4 + settle * 1.6;
      camera.position.x = target.sx * 0.55;
      camera.lookAt(0, -0.35 * settle, 0);

      cubes.forEach((c) => {
        const scatter = (1 - settle) * 2.6 * cubeReveal;
        c.mesh.visible = cubeReveal > 0.02;
        c.mesh.scale.setScalar(Math.max(0.01, cubeReveal));
        c.mesh.position.x = c.basePos.x + c.explodeDir.x * scatter;
        c.mesh.position.y =
          c.basePos.y +
          c.explodeDir.y * scatter +
          Math.sin(t * c.speed + c.phase) * (0.1 + (1 - settle) * 0.14);
        c.mesh.position.z = c.basePos.z + c.explodeDir.z * scatter;
        c.mesh.rotation.x = t * 0.2 * c.speed + c.phase;
        c.mesh.rotation.y = t * 0.3 * c.speed;
      });

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      disposeSceneResources(scene);
      renderer.dispose();
      canvas.remove();
    };
  }, []);

  const isLight = uiTheme === 'light';
  // Eye stays centered crisp 0..0.48, fractures & dissolves away cleanly by 0.65
  const eyeOpacity = progress < 0.45 ? 1 : Math.max(0, 1 - (progress - 0.45) / 0.18);
  const eyeScale = 1 + Math.max(0, progress - 0.35) * 2.4;

  const cubeSizeReadout = progress < 0.42 ? 'continuous' : progress < 0.72 ? '0.06 u' : '0.42 u';

  return (
    <div
      className={`relative w-full h-full overflow-hidden select-none ${className}`}
      onClick={() => {
        if (scrollProgress === undefined) {
          setInternalPhase((prev) => (prev < 0.5 ? 0.88 : 0));
        }
      }}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-Left Video-Exact Telemetry Micro-Readout */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-6 left-6 z-20 font-mono text-[10px] leading-relaxed tracking-[0.12em] ${
          isLight ? 'text-zinc-600' : 'text-zinc-500'
        }`}
      >
        <div>observer</div>
        <div>light follows the cursor</div>
        <div className="tabular-nums">
          cube <span className={isLight ? 'text-black' : 'text-zinc-300'}>{cubeSizeReadout}</span>
        </div>
      </div>

      {/* Hyper-Detailed Monochrome Fibrous Observer Eye (Stage 0.0 -> 0.55) */}
      {eyeOpacity > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
          style={{
            opacity: eyeOpacity,
            transform: `scale(${eyeScale.toFixed(3)})`,
            transition: 'opacity 120ms linear',
          }}
        >
          <div className="relative flex items-center justify-center">
            {/* Soft Monochrome Iris Glow Halo */}
            <div
              className="absolute w-72 h-72 sm:w-96 sm:h-96 rounded-full"
              style={{
                background: isLight
                  ? 'radial-gradient(circle, rgba(0,0,0,0.16) 28%, rgba(0,0,0,0.04) 58%, transparent 72%)'
                  : 'radial-gradient(circle, rgba(255,255,255,0.22) 22%, rgba(255,255,255,0.06) 52%, transparent 72%)',
              }}
            />

            <svg
              viewBox="0 0 320 320"
              className={`w-64 h-64 sm:w-80 sm:h-80 ${isLight ? 'text-black' : 'text-white'}`}
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="observerIrisGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="currentColor" stopOpacity="0.0" />
                  <stop offset="40%" stopColor="currentColor" stopOpacity="0.45" />
                  <stop offset="78%" stopColor="currentColor" stopOpacity="0.72" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0.05" />
                </radialGradient>
              </defs>

              <g transform={`translate(${eyeOffset.x}, ${eyeOffset.y})`}>
                {/* Glowing Fibrous Iris Ring */}
                <circle cx="160" cy="160" r="96" fill="url(#observerIrisGlow)" />
                <circle
                  cx="160"
                  cy="160"
                  r="92"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.32"
                  strokeWidth="1"
                />

                {/* 120 Fine Radial Iris Fibers */}
                {irisStrands.map((s, idx) => (
                  <line
                    key={idx}
                    x1={s.x1}
                    y1={s.y1}
                    x2={s.x2}
                    y2={s.y2}
                    stroke="currentColor"
                    strokeWidth={idx % 3 === 0 ? 1.15 : 0.65}
                    strokeOpacity={s.alpha}
                  />
                ))}

                {/* Deep Obsidian Pupil + Specular Light Glint */}
                <circle
                  cx="160"
                  cy="160"
                  r="33"
                  fill={isLight ? '#F2F2F0' : '#000000'}
                  stroke="currentColor"
                  strokeOpacity="0.65"
                  strokeWidth="1.2"
                />
                <circle
                  cx="148"
                  cy="148"
                  r="4.5"
                  fill="currentColor"
                  fillOpacity="0.92"
                />
                <circle
                  cx="172"
                  cy="170"
                  r="2"
                  fill="currentColor"
                  fillOpacity="0.5"
                />
              </g>
            </svg>
          </div>
        </div>
      )}
    </div>
  );
};
