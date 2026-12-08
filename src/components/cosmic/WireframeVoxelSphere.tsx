import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createSafeWebGLRenderer, disposeSceneResources } from './webglUtils.ts';

interface WireframeVoxelSphereProps {
  uiTheme?: 'dark' | 'light';
  /** 0 = pure geodesic wireframe ("01 SKETCH"), 1 = exploding transition ("02 STRUCTURE"), 2 = solid shaded voxel sphere ("03 CODE") */
  mode?: number;
  className?: string;
}

/**
 * Interactive 3D Geodesic Wireframe-to-Voxel Sphere matching the #F2F2F0 video section:
 * Hovering or clicking/stepping smoothly explodes ~506 3D cubes outward and reassembles them
 * between crisp geodesic wireframe lines and shaded geometric voxel cubes.
 */
export const WireframeVoxelSphere: React.FC<WireframeVoxelSphereProps> = ({
  uiTheme = 'light',
  mode = 0,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [localBurst, setLocalBurst] = useState(0);
  const [cubeCountTelemetry, setCubeCountTelemetry] = useState(506);

  // targetMorph: 0 -> wireframe, 0.55 -> exploded transition, 1 -> full solid 506 voxels
  const targetMorph = mode >= 2 ? 1.0 : mode === 1 ? 0.62 : localBurst > 0 ? 1.0 : 0.0;
  const targetMorphRef = useRef(targetMorph);
  const modeRef = useRef(mode);
  const themeRef = useRef(uiTheme);
  targetMorphRef.current = targetMorph;
  modeRef.current = mode;
  themeRef.current = uiTheme;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'w-full h-full block cursor-grab active:cursor-grabbing';
    container.appendChild(canvas);

    const safe = createSafeWebGLRenderer(canvas, { alpha: true, shadows: false });
    if (!safe) {
      return () => canvas.remove();
    }

    const { renderer, isSoftware } = safe;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      38,
      (container.clientWidth || 1) / (container.clientHeight || 1),
      0.1,
      50
    );
    camera.position.set(0, 0.25, 6.35);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Clean Latitude / Longitude Geodesic Wireframe Sphere
    const wireGeo = new THREE.SphereGeometry(1.78, 22, 14);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x0a0a0c,
      wireframe: true,
      transparent: true,
      opacity: 0.72,
    });
    const wireSphere = new THREE.Mesh(wireGeo, wireMat);
    rootGroup.add(wireSphere);

    // 2. Spherical Shell of ~506 Stacked 3D Voxel Cubes (InstancedMesh)
    const voxelData: Array<{
      pos: THREE.Vector3;
      dir: THREE.Vector3;
      phase: number;
    }> = [];

    const gridRange = isSoftware ? 4 : 6;
    const step = isSoftware ? 0.43 : 0.305;
    const radiusMax = 1.76;
    const radiusMin = 1.38;

    for (let x = -gridRange; x <= gridRange; x++) {
      for (let y = -gridRange; y <= gridRange; y++) {
        for (let z = -gridRange; z <= gridRange; z++) {
          const px = x * step;
          const py = y * step;
          const pz = z * step;
          const dist = Math.hypot(px, py, pz);
          if (dist <= radiusMax && dist >= radiusMin) {
            const pos = new THREE.Vector3(px, py, pz);
            voxelData.push({
              pos,
              dir: pos.clone().normalize(),
              phase: (x * 13 + y * 7 + z * 19) * 0.25,
            });
          }
        }
      }
    }

    setCubeCountTelemetry(voxelData.length);

    const boxSize = step * 0.86;
    const voxelGeo = new THREE.BoxGeometry(boxSize, boxSize, boxSize);
    const voxelMat = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      roughness: 0.55,
      metalness: 0.08,
    });
    const instancedVoxels = new THREE.InstancedMesh(voxelGeo, voxelMat, voxelData.length);
    rootGroup.add(instancedVoxels);

    // Architectural Directional Studio Lighting
    const amb = new THREE.AmbientLight(0xffffff, 0.72);
    scene.add(amb);
    const dir1 = new THREE.DirectionalLight(0xffffff, 1.45);
    dir1.position.set(4, 6, 5);
    scene.add(dir1);
    const dir2 = new THREE.DirectionalLight(0x71717a, 0.65);
    dir2.position.set(-5, -3, -4);
    scene.add(dir2);

    // Pointer Drag & Hover Burst
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let rotVelY = 0.0036;
    let rotVelX = 0.001;
    let currentMorph = targetMorphRef.current;

    const onDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      rotVelY = dx * 0.008;
      rotVelX = dy * 0.006;
    };
    const onUp = () => {
      isDragging = false;
    };

    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);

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

    const dummy = new THREE.Object3D();
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;

      const t = clock.getElapsedTime();
      const isLight = themeRef.current === 'light';

      currentMorph += (targetMorphRef.current - currentMorph) * 0.08;
      // Mid-transition explode burst peak around morph = 0.48
      const explodePeak = Math.sin(Math.min(1, currentMorph) * Math.PI);
      const isExplodeMode = modeRef.current === 1;
      const scatterStrength = isExplodeMode ? 0.55 + Math.sin(t * 2.2) * 0.14 : explodePeak * 0.65;

      wireMat.color.setHex(isLight ? 0x18181b : 0xffffff);
      wireMat.opacity = Math.max(0.0, (1 - currentMorph * 1.15) * 0.65);
      wireSphere.visible = wireMat.opacity > 0.02;

      voxelMat.color.setHex(isLight ? 0xd4d4d8 : 0xe4e4e7);

      const voxelOpacityScale = Math.max(0.001, Math.min(1, currentMorph * 1.15));
      instancedVoxels.visible = currentMorph > 0.02;

      for (let i = 0; i < voxelData.length; i++) {
        const d = voxelData[i];
        const radialOffset = scatterStrength * (0.65 + Math.sin(d.phase) * 0.45);
        dummy.position.set(
          d.pos.x + d.dir.x * radialOffset,
          d.pos.y + d.dir.y * radialOffset,
          d.pos.z + d.dir.z * radialOffset
        );
        dummy.rotation.set(
          radialOffset * Math.sin(d.phase),
          radialOffset * Math.cos(d.phase),
          0
        );
        dummy.scale.setScalar(voxelOpacityScale);
        dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;

      if (!isDragging) {
        rotVelY += (0.0036 - rotVelY) * 0.04;
        rotVelX += (0.001 - rotVelX) * 0.04;
      }
      rootGroup.rotation.y += rotVelY;
      rootGroup.rotation.x += rotVelX;

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      disposeSceneResources(scene);
      renderer.dispose();
      canvas.remove();
    };
  }, []);

  const isLight = uiTheme === 'light';
  const showVoxels = targetMorph > 0.3;
  const visibleFaces = cubeCountTelemetry * 3;

  return (
    <div
      className={`relative w-full h-full flex flex-col justify-between ${className}`}
      onMouseEnter={() => setLocalBurst(1)}
      onMouseLeave={() => setLocalBurst(0)}
    >
      <div ref={containerRef} className="w-full h-full min-h-[340px]" />

      {/* Bottom-Right Reference Telemetry Readout */}
      <div
        aria-hidden="true"
        className={`pointer-events-none flex items-center justify-end px-4 pb-2 font-mono text-[10px] tracking-[0.14em] ${
          isLight ? 'text-zinc-500' : 'text-zinc-400'
        }`}
      >
        {showVoxels ? (
          <span className="tabular-nums">
            <strong className={isLight ? 'text-black' : 'text-white'}>{cubeCountTelemetry}</strong> cubes ·{' '}
            <strong className={isLight ? 'text-black' : 'text-white'}>{visibleFaces}</strong> visible faces
          </span>
        ) : (
          <span className="tabular-nums">
            sketch: {cubeCountTelemetry} cubes waiting
          </span>
        )}
      </div>
    </div>
  );
};
