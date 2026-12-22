import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { isMathSubject } from '../lib/subjects.ts';

export type Model3DTheme = 'fractions' | 'blocks' | 'geometry' | 'clock' | 'science' | 'book';

interface VideoLesson3DStageProps {
  subject: string;
  visualMode?: string;
  isPlaying: boolean;
  progress: number; // 0..1 within current scene
  sceneIndex?: number;
  reducedMotion?: boolean;
  className?: string;
}

export function resolve3DTheme(subject: string, visualMode = ''): Model3DTheme {
  const s = subject.toLowerCase();
  const vm = visualMode.toLowerCase();
  if (s.includes('science') || s.includes('physics') || s.includes('bio') || s.includes('chem')) {
    return 'science';
  }
  if (!isMathSubject(subject)) {
    return 'book';
  }
  if (vm === 'fractions' || vm === 'decimals' || vm === 'percentage') return 'fractions';
  if (vm === 'geometry' || vm === 'area_volume' || vm === 'symmetry' || vm === 'data') return 'geometry';
  if (vm === 'time' || vm === 'measurement' || vm === 'money') return 'clock';
  return 'blocks';
}

export function get3DThemeLabel(theme: Model3DTheme): string {
  switch (theme) {
    case 'fractions':
      return '3D Fraction Slices';
    case 'blocks':
      return '3D Place-Value Blocks';
    case 'geometry':
      return '3D Solid Shapes';
    case 'clock':
      return '3D Learning Clock';
    case 'science':
      return '3D Orbit Explorer';
    case 'book':
      return '3D Storybook';
  }
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface BuiltRig {
  group: THREE.Group;
  update: (time: number, progress: number) => void;
}

function buildFractionsRig(): BuiltRig {
  const group = new THREE.Group();

  // Beveled ceramic plate resting at y=0
  const plateBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.15, 1.85, 0.2, 48),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.3, metalness: 0.05 }),
  );
  plateBase.position.y = 0.1;
  plateBase.receiveShadow = true;
  group.add(plateBase);

  const plateRim = new THREE.Mesh(
    new THREE.TorusGeometry(2.05, 0.08, 12, 48),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.65 }),
  );
  plateRim.rotation.x = Math.PI / 2;
  plateRim.position.y = 0.22;
  group.add(plateRim);

  // 8 beveled wedge slices
  const sliceCount = 8;
  const sliceColors = [0x14b8a6, 0xf59e0b, 0x0ea5e9, 0xf43f5e, 0x10b981, 0xa855f7, 0xfb923c, 0x2dd4bf];
  const slices: THREE.Group[] = [];
  const gap = 0.055;
  const sliceAngle = (Math.PI * 2) / sliceCount - gap;

  for (let i = 0; i < sliceCount; i += 1) {
    const startA = i * ((Math.PI * 2) / sliceCount);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.absarc(0, 0, 1.55, startA, startA + sliceAngle, false);
    shape.lineTo(0, 0);

    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    geom.rotateX(-Math.PI / 2);

    const mesh = new THREE.Mesh(
      geom,
      new THREE.MeshStandardMaterial({
        color: sliceColors[i % sliceColors.length]!,
        roughness: 0.42,
        metalness: 0.08,
      }),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const midA = startA + sliceAngle / 2;
    // Topping bead on top of each slice
    const bead = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.22, metalness: 0.1 }),
    );
    bead.position.set(Math.cos(midA) * 0.92, 0.54, -Math.sin(midA) * 0.92);

    const sliceGrp = new THREE.Group();
    sliceGrp.add(mesh, bead);
    sliceGrp.position.y = 0.22;
    sliceGrp.userData = { midA, index: i };
    group.add(sliceGrp);
    slices.push(sliceGrp);
  }

  // Gold center pin
  const pin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.14, 0.72, 20),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.85 }),
  );
  pin.position.y = 0.56;
  group.add(pin);

  const update = (time: number, progress: number) => {
    const activeCount = Math.max(1, Math.min(sliceCount, Math.floor(progress * (sliceCount + 1)) + 1));
    slices.forEach((sg) => {
      const idx = sg.userData['index'] as number;
      const midA = sg.userData['midA'] as number;
      const lifted = idx < activeCount;
      const liftAmt = lifted ? 0.32 + Math.sin(time * 2.6 + idx * 0.7) * 0.07 : 0;
      const radialPush = lifted ? 0.18 : 0;
      sg.position.y = THREE.MathUtils.lerp(sg.position.y, 0.22 + liftAmt, 0.12);
      sg.position.x = THREE.MathUtils.lerp(sg.position.x, Math.cos(midA) * radialPush, 0.12);
      sg.position.z = THREE.MathUtils.lerp(sg.position.z, -Math.sin(midA) * radialPush, 0.12);
    });
  };

  return { group, update };
}

function buildPlaceValueBlocksRig(): BuiltRig {
  const group = new THREE.Group();

  // Warm wooden tray base
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.22, 2.5),
    new THREE.MeshStandardMaterial({ color: 0x92623a, roughness: 0.68, metalness: 0.04 }),
  );
  tray.position.y = 0.11;
  tray.receiveShadow = true;
  group.add(tray);

  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(4.3, 0.08, 2.6),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.75 }),
  );
  trim.position.y = 0.04;
  group.add(trim);

  // 100s golden flat block
  const hundredMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.32, metalness: 0.35 });
  const hundredBlock = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.35, 0.28), hundredMat);
  hundredBlock.position.set(-1.15, 0.9, -0.5);
  hundredBlock.castShadow = true;
  group.add(hundredBlock);

  // 10s teal rods
  const rods: THREE.Mesh[] = [];
  const rodMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.38, metalness: 0.12 });
  for (let i = 0; i < 4; i += 1) {
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.15, 0.24), rodMat);
    rod.position.set(0.0 + i * 0.34, 0.78, -0.25 + (i % 2) * 0.3);
    rod.castShadow = true;
    rod.userData = { baseY: 0.78, idx: i };
    group.add(rod);
    rods.push(rod);
  }

  // 1s colorful unit cubes
  const unitColors = [0xf43f5e, 0x38bdf8, 0xa855f7, 0x10b981, 0xfb923c, 0xeab308];
  const cubes: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i += 1) {
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.26, 0.26),
      new THREE.MeshStandardMaterial({ color: unitColors[i]!, roughness: 0.28, metalness: 0.15 }),
    );
    const col = i % 2;
    const row = Math.floor(i / 2);
    const bx = 1.4 + col * 0.36;
    const by = 0.35 + row * 0.3;
    cube.position.set(bx, by, 0.25);
    cube.castShadow = true;
    cube.userData = { baseY: by, idx: i };
    group.add(cube);
    cubes.push(cube);
  }

  const update = (time: number, progress: number) => {
    hundredBlock.position.y = 0.92 + Math.sin(time * 1.8) * 0.08;
    hundredBlock.rotation.y = Math.sin(time * 0.8) * 0.12;
    rods.forEach((rod) => {
      const idx = rod.userData['idx'] as number;
      const baseY = rod.userData['baseY'] as number;
      const bounce = Math.sin(time * 2.5 + idx * 0.85) * 0.1;
      const pulseScale = 0.85 + Math.min(0.22, progress * 0.3);
      rod.scale.y = pulseScale + Math.sin(time * 2 + idx) * 0.06;
      rod.position.y = baseY + bounce;
    });
    cubes.forEach((cube) => {
      const idx = cube.userData['idx'] as number;
      const baseY = cube.userData['baseY'] as number;
      cube.position.y = baseY + Math.max(0, Math.sin(time * 3.2 + idx * 0.9)) * 0.18;
      cube.rotation.y = time * 1.2 + idx;
    });
  };

  return { group, update };
}

function buildGeometrySolidsRig(): BuiltRig {
  const group = new THREE.Group();

  // Turntable pedestal
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 2.5, 0.24, 48),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.08 }),
  );
  base.position.y = 0.12;
  base.receiveShadow = true;
  group.add(base);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.32, 0.06, 12, 48),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.85 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.24;
  group.add(ring);

  const solids: THREE.Object3D[] = [];

  // Cube
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.76, 0.76),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.3, metalness: 0.12 }),
  );
  cube.castShadow = true;
  solids.push(cube);

  // Pyramid (4-sided cone)
  const pyramid = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 0.98, 4),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.15 }),
  );
  pyramid.castShadow = true;
  solids.push(pyramid);

  // Cylinder
  const cylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 0.94, 28),
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.34, metalness: 0.1 }),
  );
  cylinder.castShadow = true;
  solids.push(cylinder);

  // Torus
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(0.4, 0.16, 18, 32),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.26, metalness: 0.25 }),
  );
  torus.castShadow = true;
  solids.push(torus);

  solids.forEach((s, i) => {
    const a = (i * Math.PI * 2) / solids.length;
    s.position.set(Math.cos(a) * 1.25, 0.95, Math.sin(a) * 1.25);
    s.userData = { angle: a, idx: i };
    group.add(s);
  });

  // Central gleaming sphere with gold belt
  const centerGrp = new THREE.Group();
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 32, 24),
    new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.18, metalness: 0.5 }),
  );
  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.045, 12, 36),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.85 }),
  );
  belt.rotation.x = 0.65;
  centerGrp.add(sphere, belt);
  centerGrp.position.y = 1.15;
  group.add(centerGrp);

  const update = (time: number) => {
    centerGrp.position.y = 1.15 + Math.sin(time * 2.1) * 0.14;
    centerGrp.rotation.y = time * 0.9;
    solids.forEach((s) => {
      const idx = s.userData['idx'] as number;
      s.rotation.y = time * 1.1 + idx;
      s.rotation.x = idx === 3 ? time * 0.7 : 0;
      s.position.y = 0.9 + Math.sin(time * 2.2 + idx * 1.4) * 0.16;
    });
  };

  return { group, update };
}

function buildClockRig(): BuiltRig {
  const group = new THREE.Group();

  // Wooden base stand
  const stand = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.28, 1.0),
    new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.7, metalness: 0.05 }),
  );
  stand.position.y = 0.14;
  stand.receiveShadow = true;
  group.add(stand);

  const clockGrp = new THREE.Group();
  clockGrp.position.y = 1.55;

  // Brass casing rim
  const caseBody = new THREE.Mesh(
    new THREE.CylinderGeometry(1.32, 1.32, 0.34, 48),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.24, metalness: 0.82 }),
  );
  caseBody.rotation.x = Math.PI / 2;
  caseBody.castShadow = true;
  clockGrp.add(caseBody);

  // Cream dial face
  const dial = new THREE.Mesh(
    new THREE.CylinderGeometry(1.16, 1.16, 0.38, 48),
    new THREE.MeshStandardMaterial({ color: 0xfffdf5, roughness: 0.45, metalness: 0.02 }),
  );
  dial.rotation.x = Math.PI / 2;
  clockGrp.add(dial);

  // 12 raised hour pegs
  const pegMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.35, metalness: 0.3 });
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI * 2) / 12;
    const peg = new THREE.Mesh(new THREE.BoxGeometry(0.07, i % 3 === 0 ? 0.19 : 0.11, 0.06), pegMat);
    peg.position.set(Math.sin(a) * 0.94, Math.cos(a) * 0.94, 0.21);
    peg.rotation.z = -a;
    clockGrp.add(peg);
  }

  // Hour hand pivot
  const hourPivot = new THREE.Group();
  hourPivot.position.z = 0.24;
  const hourBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.56, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.5 }),
  );
  hourBar.position.y = 0.22;
  hourPivot.add(hourBar);
  clockGrp.add(hourPivot);

  // Minute hand pivot
  const minPivot = new THREE.Group();
  minPivot.position.z = 0.27;
  const minBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.82, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.28, metalness: 0.45 }),
  );
  minBar.position.y = 0.36;
  minPivot.add(minBar);
  clockGrp.add(minPivot);

  // Red second hand
  const secPivot = new THREE.Group();
  secPivot.position.z = 0.3;
  const secBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.92, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.3, metalness: 0.3 }),
  );
  secBar.position.y = 0.38;
  secPivot.add(secBar);
  clockGrp.add(secPivot);

  const hub = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.85 }),
  );
  hub.position.z = 0.3;
  clockGrp.add(hub);

  group.add(clockGrp);

  const update = (time: number, progress: number) => {
    const minuteAngle = -(progress * Math.PI * 2 + time * 0.45);
    minPivot.rotation.z = minuteAngle;
    hourPivot.rotation.z = minuteAngle / 12 - Math.PI / 6;
    secPivot.rotation.z = -time * 1.4;
    clockGrp.position.y = 1.55 + Math.sin(time * 1.5) * 0.04;
  };

  return { group, update };
}

function buildScienceOrbitRig(): BuiltRig {
  const group = new THREE.Group();
  group.position.y = 1.25;

  // Glowing Sun / Nucleus
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 32, 24),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.3,
      metalness: 0.1,
    }),
  );
  group.add(sun);

  const orbitConfigs = [
    { r: 1.15, tiltX: 0.32, tiltZ: 0.2, color: 0x38bdf8, size: 0.2, speed: 1.4, ringColor: 0x7dd3fc },
    { r: 1.75, tiltX: -0.4, tiltZ: 0.5, color: 0x10b981, size: 0.26, speed: 0.9, ringColor: 0x5eead4 },
    { r: 2.25, tiltX: 0.55, tiltZ: -0.35, color: 0xf97316, size: 0.22, speed: 0.65, ringColor: 0xfde68a },
  ];

  const planets: Array<{ pivot: THREE.Group; speed: number; mesh: THREE.Object3D }> = [];

  orbitConfigs.forEach((cfg, i) => {
    const orbitGrp = new THREE.Group();
    orbitGrp.rotation.set(cfg.tiltX, 0, cfg.tiltZ);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r, 0.025, 10, 64),
      new THREE.MeshStandardMaterial({
        color: cfg.ringColor,
        roughness: 0.4,
        metalness: 0.5,
        transparent: true,
        opacity: 0.65,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    orbitGrp.add(ring);

    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(cfg.size, 24, 18),
      new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.38, metalness: 0.12 }),
    );
    planet.position.x = cfg.r;
    planet.castShadow = true;

    // Saturn ring on 3rd planet
    if (i === 2) {
      const satRing = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.size * 1.6, 0.04, 8, 28),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45, metalness: 0.2 }),
      );
      satRing.rotation.x = Math.PI / 2.6;
      planet.add(satRing);
    }

    const pivot = new THREE.Group();
    pivot.add(planet);
    orbitGrp.add(pivot);
    group.add(orbitGrp);
    planets.push({ pivot, speed: cfg.speed, mesh: planet });
  });

  const update = (time: number) => {
    sun.scale.setScalar(1 + Math.sin(time * 2.8) * 0.05);
    planets.forEach((p, idx) => {
      p.pivot.rotation.y = time * p.speed + idx * 1.8;
      p.mesh.rotation.y = time * 1.2;
    });
  };

  return { group, update };
}

function buildStorybookRig(): BuiltRig {
  const group = new THREE.Group();

  // Warm wooden stand pedestal
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.2, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x7c4d25, roughness: 0.72, metalness: 0.05 }),
  );
  base.position.y = 0.1;
  base.receiveShadow = true;
  group.add(base);

  const bookGrp = new THREE.Group();
  bookGrp.position.y = 0.45;
  bookGrp.rotation.x = -0.35;

  // Teal hardcover left & right
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.55, metalness: 0.12 });
  const leftCover = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.12, 1.9), coverMat);
  leftCover.position.set(-0.75, 0, 0);
  const rightCover = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.12, 1.9), coverMat);
  rightCover.position.set(0.75, 0, 0);
  bookGrp.add(leftCover, rightCover);

  // Page stacks
  const pageMat = new THREE.MeshStandardMaterial({ color: 0xfffdf5, roughness: 0.85, metalness: 0.0 });
  const leftPages = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.22, 1.74), pageMat);
  leftPages.position.set(-0.68, 0.15, 0);
  const rightPages = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.22, 1.74), pageMat);
  rightPages.position.set(0.68, 0.15, 0);
  bookGrp.add(leftPages, rightPages);

  // Flipping single page pivot
  const flipPivot = new THREE.Group();
  flipPivot.position.set(0, 0.28, 0);
  const turningPage = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.04, 1.72), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78, metalness: 0.0 }));
  turningPage.position.set(0.64, 0, 0);
  flipPivot.add(turningPage);
  bookGrp.add(flipPivot);

  // Gold bookmark ribbon
  const ribbon = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.04, 2.2),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.55 }),
  );
  ribbon.position.set(0.08, 0.29, 0.18);
  bookGrp.add(ribbon);

  group.add(bookGrp);

  // Orbiting golden star octahedrons
  const stars: THREE.Mesh[] = [];
  const starMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.8 });
  for (let i = 0; i < 4; i += 1) {
    const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), starMat);
    st.userData = { idx: i };
    group.add(st);
    stars.push(st);
  }

  const update = (time: number) => {
    const flipWave = (Math.sin(time * 1.4) + 1) / 2;
    flipPivot.rotation.z = flipWave * Math.PI * 0.92;
    stars.forEach((st) => {
      const idx = st.userData['idx'] as number;
      const a = time * 0.9 + (idx * Math.PI) / 2;
      st.position.set(Math.cos(a) * 1.75, 1.35 + Math.sin(time * 2.2 + idx) * 0.25, Math.sin(a) * 1.15);
      st.rotation.y = time * 2 + idx;
      st.rotation.x = time * 1.3;
    });
  };

  return { group, update };
}

export function VideoLesson3DStage({
  subject,
  visualMode = '',
  isPlaying,
  progress,
  sceneIndex = 0,
  reducedMotion = false,
  className = '',
}: VideoLesson3DStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ isPlaying, progress, sceneIndex, reducedMotion });
  stateRef.current = { isPlaying, progress, sceneIndex, reducedMotion };

  const [webglFailed, setWebglFailed] = useState(false);
  const theme = resolve3DTheme(subject, visualMode);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(
      theme === 'science' ? 0x0b1f2e : theme === 'book' ? 0x162038 : 0x0d2d2b,
    );
    scene.fog = new THREE.Fog(scene.background.getHex(), 9, 20);

    // Studio environment reflection via RoomEnvironment (zero external assets)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 60);
    camera.position.set(0, 2.75, 5.9);
    camera.lookAt(0, 0.95, 0);

    // Warm classroom studio lighting
    const hemi = new THREE.HemisphereLight(0xfef9c3, 0x0f172a, 1.0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
    keyLight.position.set(4.5, 7, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(512, 512);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x5eead4, 0.75);
    rimLight.position.set(-4, 3, -3.5);
    scene.add(rimLight);

    // Subtle ground disc beneath models
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(6.5, 48),
      new THREE.MeshStandardMaterial({
        color: theme === 'science' ? 0x0e2a3c : theme === 'book' ? 0x1c2847 : 0x113a37,
        roughness: 0.9,
        metalness: 0.02,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.01;
    floor.receiveShadow = true;
    scene.add(floor);

    // Build subject-specific multi-part 3D rig
    const rig: BuiltRig =
      theme === 'fractions'
        ? buildFractionsRig()
        : theme === 'geometry'
          ? buildGeometrySolidsRig()
          : theme === 'clock'
            ? buildClockRig()
            : theme === 'science'
              ? buildScienceOrbitRig()
              : theme === 'book'
                ? buildStorybookRig()
                : buildPlaceValueBlocksRig();
    scene.add(rig.group);

    // Pointer drag-to-orbit support for curious kids
    let userYaw = 0;
    let userPitch = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const dom = renderer.domElement;
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.display = 'block';
    dom.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(dom);

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      userYaw += dx * 0.01;
      userPitch = Math.max(-0.35, Math.min(0.45, userPitch + dy * 0.008));
    };
    const onPointerUp = () => {
      dragging = false;
    };
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      renderer.setSize(rect.width, rect.height, false);
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(container);

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const st = stateRef.current;

      if (!st.reducedMotion) {
        elapsed += dt * (st.isPlaying ? 1.15 : 0.45);
      }

      const autoSpin = st.reducedMotion ? 0 : elapsed * 0.36;
      rig.group.rotation.y = autoSpin + userYaw;
      rig.group.rotation.x = userPitch;
      rig.update(elapsed, st.progress);

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          const mat = mesh.material;
          if (Array.isArray(mat)) {
            mat.forEach((m) => m.dispose());
          } else {
            mat.dispose();
          }
        }
      });
      envRT.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
    };
  }, [theme]);

  if (webglFailed) {
    return (
      <div className={`flex items-center justify-center bg-[#0D2D2B] text-teal-100 text-xs p-4 text-center ${className}`}>
        3D preview is unavailable in this browser. Switch to 2D Animated mode to watch the full visual lesson!
      </div>
    );
  }

  return <div ref={containerRef} className={`w-full h-full cursor-grab active:cursor-grabbing ${className}`} />;
}
