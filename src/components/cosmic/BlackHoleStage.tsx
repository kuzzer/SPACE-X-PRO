import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createSafeWebGLRenderer, disposeSceneResources } from './webglUtils.ts';

interface BlackHoleStageProps {
  uiTheme?: 'dark' | 'light';
  diveProgress?: number; // 0..1 inward camera dive
  offsetX?: number; // e.g., 0.28 for right-of-center hero framing
  showCometGalaxy?: boolean;
  intensity?: 'preloader' | 'hero' | 'ambient';
  className?: string;
}

const PHOTON_RING_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PHOTON_RING_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uInvert;
  uniform float uDive;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float bayerDither(vec2 coord) {
    vec2 p = mod(floor(coord), 4.0);
    float idx = p.x + p.y * 4.0;
    return fract(sin(idx * 12.9898 + dot(floor(coord * 0.25), vec2(78.233, 37.719))) * 43758.5453);
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float angle = atan(p.y, p.x);

    // Core photon ring + warped upper/lower gravitational Einstein arches
    float baseR = 0.365;
    float archWarp = 0.028 * pow(abs(p.y) / max(r, 0.001), 2.2);
    float targetR = baseR + archWarp;

    float coreRing = exp(-pow((r - targetR) * 28.0, 2.0));
    float secondaryRing = exp(-pow((r - (targetR + 0.045)) * 18.0, 2.0)) * 0.55;
    float innerEdge = smoothstep(baseR - 0.025, baseR + 0.004, r);
    float outerHalo = exp(-max(0.0, r - targetR) * 5.6) * step(baseR - 0.02, r);

    // Subtle upper & lower bent lensing wings
    float verticalArch = exp(-pow((abs(p.y) - 0.41) * 9.5, 2.0)) * exp(-abs(p.x) * 2.2) * 0.55;

    // Fine azimuthal motion & crisp stipple dither grain matching video
    float swirl = 0.78 + 0.22 * sin(angle * 4.0 - uTime * 1.15 + r * 12.0);
    float fineNoise = hash(floor(vUv * 260.0) + floor(uTime * 8.0) * 0.01);
    float stipple = step(0.18, mix(fineNoise, bayerDither(vUv * 320.0), 0.5));

    float alpha = (coreRing * 1.05 + secondaryRing + verticalArch + outerHalo * 0.42 * swirl) * innerEdge;
    alpha *= mix(0.76, 1.0, stipple);
    alpha *= smoothstep(1.0, 0.70, r);

    // Fade outer halo slightly cleanly near extreme dive
    alpha *= mix(1.0, 0.92, uDive);

    vec3 col = mix(vec3(1.0), vec3(0.05), uInvert);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.98));
  }
`;

/**
 * Interactive Three.js Rotating Black Hole with Warped Gravitational Lensing Photon Ring,
 * Dense Stippled/Dithered Accretion Disk, Swirling Orbiting Comet Galaxy & Dive Camera.
 */
export const BlackHoleStage: React.FC<BlackHoleStageProps> = ({
  uiTheme = 'dark',
  diveProgress = 0,
  offsetX = 0,
  showCometGalaxy = false,
  intensity = 'hero',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const diveRef = useRef(diveProgress);
  const offsetXRef = useRef(offsetX);
  const themeRef = useRef(uiTheme);
  diveRef.current = diveProgress;
  offsetXRef.current = offsetX;
  themeRef.current = uiTheme;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'w-full h-full block';
    container.appendChild(canvas);

    const safe = createSafeWebGLRenderer(canvas, { alpha: true, shadows: false });

    if (!safe) {
      // 2D Canvas graceful fallback
      const ctx2d = canvas.getContext('2d');
      let rafFallback = 0;
      const startTs = performance.now();

      const drawFallback = (now: number) => {
        if (!ctx2d) return;
        const w = (canvas.width = container.clientWidth || 640);
        const h = (canvas.height = container.clientHeight || 480);
        const isLight = themeRef.current === 'light';
        ctx2d.clearRect(0, 0, w, h);

        const dive = Math.max(0, Math.min(1, diveRef.current));
        const cx = w * (0.5 + offsetXRef.current * (1 - dive * 0.75));
        const cy = h * 0.5;
        const t = (now - startTs) * 0.001;
        const baseR = Math.min(w, h) * (0.19 + dive * 0.52);

        const count = intensity === 'ambient' ? 220 : 520;
        ctx2d.fillStyle = isLight ? 'rgba(0,0,0,0.72)' : 'rgba(255,255,255,0.82)';
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + t * (0.14 + (i % 5) * 0.035);
          const rad = baseR * (1.22 + ((i * 23) % 100) / 55);
          const px = cx + Math.cos(a) * rad;
          const py = cy + Math.sin(a) * rad * 0.24;
          ctx2d.fillRect(px, py, 1.4, 1.4);
        }

        ctx2d.beginPath();
        ctx2d.arc(cx, cy, baseR * 1.04, 0, Math.PI * 2);
        ctx2d.strokeStyle = isLight ? '#000000' : '#FFFFFF';
        ctx2d.lineWidth = 2.5;
        ctx2d.stroke();

        ctx2d.beginPath();
        ctx2d.arc(cx, cy, baseR, 0, Math.PI * 2);
        ctx2d.fillStyle = isLight ? '#F2F2F0' : '#000000';
        ctx2d.fill();

        rafFallback = requestAnimationFrame(drawFallback);
      };

      rafFallback = requestAnimationFrame(drawFallback);
      return () => {
        cancelAnimationFrame(rafFallback);
        canvas.remove();
      };
    }

    const { renderer, isSoftware } = safe;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      45,
      (container.clientWidth || 1) / (container.clientHeight || 1),
      0.1,
      140
    );
    camera.position.set(0, 1.15, 8.4);

    const blackHoleGroup = new THREE.Group();
    scene.add(blackHoleGroup);

    // 1. Event Horizon Core Sphere
    const voidRadius = intensity === 'preloader' ? 1.3 : 1.45;
    const horizonGeo = new THREE.SphereGeometry(
      voidRadius,
      isSoftware ? 32 : 56,
      isSoftware ? 32 : 56
    );
    const horizonMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
    blackHoleGroup.add(horizonMesh);

    // 2. Gravitational Lensing Photon Halo & Warped Einstein Arches Billboard
    const photonUniforms = {
      uTime: { value: 0 },
      uInvert: { value: themeRef.current === 'light' ? 1.0 : 0.0 },
      uDive: { value: 0 },
    };
    const photonGeo = new THREE.PlaneGeometry(voidRadius * 5.8, voidRadius * 5.8);
    const photonMat = new THREE.ShaderMaterial({
      uniforms: photonUniforms,
      vertexShader: PHOTON_RING_VERTEX,
      fragmentShader: PHOTON_RING_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const photonMesh = new THREE.Mesh(photonGeo, photonMat);
    blackHoleGroup.add(photonMesh);

    // 3. High-Density Stippled / Dithered Horizontal Accretion Disk
    const diskCount = isSoftware
      ? 1600
      : intensity === 'ambient'
      ? 2200
      : intensity === 'preloader'
      ? 4200
      : 6400;
    const diskPositions = new Float32Array(diskCount * 3);
    const diskMeta = new Float32Array(diskCount * 3);

    for (let i = 0; i < diskCount; i++) {
      const band = Math.pow(Math.random(), 1.65);
      const radius = voidRadius * 1.14 + band * 5.6;
      const angle = Math.random() * Math.PI * 2;
      const thickness = (Math.random() - 0.5) * (0.04 + band * 0.19);

      diskPositions[i * 3] = Math.cos(angle) * radius;
      diskPositions[i * 3 + 1] = thickness;
      diskPositions[i * 3 + 2] = Math.sin(angle) * radius;

      diskMeta[i * 3] = radius;
      diskMeta[i * 3 + 1] = angle;
      diskMeta[i * 3 + 2] = 0.48 / Math.pow(radius, 0.78);
    }

    const diskGeo = new THREE.BufferGeometry();
    diskGeo.setAttribute('position', new THREE.BufferAttribute(diskPositions, 3));
    const diskMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: intensity === 'preloader' ? 0.032 : 0.028,
      transparent: true,
      opacity: intensity === 'ambient' ? 0.42 : 0.88,
      sizeAttenuation: true,
      depthWrite: false,
    });
    const diskPoints = new THREE.Points(diskGeo, diskMat);
    diskPoints.rotation.x = 0.16;
    diskPoints.rotation.z = -0.05;
    blackHoleGroup.add(diskPoints);

    // 4. Optional Swirling Galaxy / Comet Particle Cloud floating top-left (exact video match)
    let galaxyGroup: THREE.Group | null = null;
    let galaxyMat: THREE.PointsMaterial | null = null;
    if (showCometGalaxy && !isSoftware) {
      galaxyGroup = new THREE.Group();
      galaxyGroup.position.set(-4.35, 1.55, 0.35);
      galaxyGroup.rotation.set(0.45, -0.22, -0.35);
      scene.add(galaxyGroup);

      const gCount = 850;
      const gPos = new Float32Array(gCount * 3);
      for (let i = 0; i < gCount; i++) {
        const arm = i % 2;
        const r = Math.pow(Math.random(), 1.4) * 1.45;
        const spin = r * 3.1 + arm * Math.PI + (Math.random() - 0.5) * 0.55;
        gPos[i * 3] = Math.cos(spin) * r;
        gPos[i * 3 + 1] = (Math.random() - 0.5) * 0.14;
        gPos[i * 3 + 2] = Math.sin(spin) * r;
      }
      const gGeo = new THREE.BufferGeometry();
      gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
      galaxyMat = new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.036,
        transparent: true,
        opacity: 0.9,
        sizeAttenuation: true,
        depthWrite: false,
      });
      galaxyGroup.add(new THREE.Points(gGeo, galaxyMat));
    }

    // 5. Outer Deep-Space Starfield
    const starCount = isSoftware ? 450 : intensity === 'ambient' ? 750 : 1600;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 7 + Math.random() * 28;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = r * Math.cos(phi);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.042,
      transparent: true,
      opacity: intensity === 'ambient' ? 0.32 : 0.7,
      sizeAttenuation: true,
      depthWrite: false,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    scene.add(starPoints);

    // Smooth Pointer Parallax
    const pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const resize = () => {
      if (!container) return;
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
    let isContextLost = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
    };
    const handleContextRestored = () => {
      isContextLost = false;
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const clock = new THREE.Clock();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lookTarget = new THREE.Vector3(0, 0, 0);

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden || isContextLost) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      const isLight = themeRef.current === 'light';
      horizonMat.color.setHex(isLight ? 0xf2f2f0 : 0x000000);
      diskMat.color.setHex(isLight ? 0x0c0c0f : 0xffffff);
      starMat.color.setHex(isLight ? 0x18181b : 0xffffff);
      if (galaxyMat) galaxyMat.color.setHex(isLight ? 0x0c0c0f : 0xffffff);

      const dive = Math.max(0, Math.min(1, diveRef.current));
      photonUniforms.uInvert.value = isLight ? 1.0 : 0.0;
      photonUniforms.uTime.value = elapsed;
      photonUniforms.uDive.value = dive;

      if (!reducedMotion) {
        const posAttr = diskGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        for (let i = 0; i < diskCount; i++) {
          const r = diskMeta[i * 3];
          let a = diskMeta[i * 3 + 1] + dt * diskMeta[i * 3 + 2];
          if (a > Math.PI * 2) a -= Math.PI * 2;
          diskMeta[i * 3 + 1] = a;
          arr[i * 3] = Math.cos(a) * r;
          arr[i * 3 + 2] = Math.sin(a) * r;
        }
        posAttr.needsUpdate = true;
        starPoints.rotation.y += dt * 0.015;
        if (galaxyGroup) {
          galaxyGroup.rotation.y += dt * 0.18;
        }
      }

      pointer.smoothX += (pointer.x - pointer.smoothX) * 0.06;
      pointer.smoothY += (pointer.y - pointer.smoothY) * 0.06;

      // Shift Black Hole slightly right in Hero when dive = 0, then pull dead-center during dive!
      const frameShiftX = offsetXRef.current * 4.2 * (1 - dive * 0.92);
      blackHoleGroup.position.x = frameShiftX;
      diskPoints.rotation.x = 0.16 + pointer.smoothY * 0.08 - dive * 0.12;
      diskPoints.rotation.z = -0.05 + pointer.smoothX * 0.06;

      const baseZ = intensity === 'preloader' ? 6.9 : 8.5;
      const diveCurve = dive * dive;
      camera.position.z = baseZ - dive * 6.85 - diveCurve * 1.1;
      camera.position.x = pointer.smoothX * 0.42 * (1 - dive * 0.6);
      camera.position.y = (0.95 - pointer.smoothY * 0.28) * (1 - dive * 0.9);
      lookTarget.set(frameShiftX * 0.65, 0, 0);
      camera.lookAt(lookTarget);

      photonMesh.quaternion.copy(camera.quaternion);
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      disposeSceneResources(scene);
      renderer.dispose();
      canvas.remove();
    };
  }, [intensity, showCometGalaxy]);

  return <div ref={containerRef} className={`w-full h-full relative ${className}`} aria-hidden="true" />;
};
