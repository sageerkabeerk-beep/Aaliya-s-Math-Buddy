import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type TeacherExpression = 'welcoming' | 'explaining' | 'pointing' | 'encouraging' | 'celebrating';

interface Classroom3DProps {
  teacherName: string;
  avatarStyle: 'classic_teal' | 'warm_amber' | 'academic_slate';
  chapterTitle: string;
  blackboardLines: string[];
  expression: TeacherExpression;
  isSpeaking: boolean;
  visualMode: string;
  reducedMotion?: boolean;
}

const AVATAR_PALETTES = {
  classic_teal: { kurta: 0x0f766e, shawl: 0xd97706, boardBg: '#123d42' },
  warm_amber: { kurta: 0xb45309, shawl: 0x0f766e, boardBg: '#1e3a3f' },
  academic_slate: { kurta: 0x334155, shawl: 0x0d9488, boardBg: '#1b2b38' },
} as const;

function drawBlackboardTexture(
  canvas: HTMLCanvasElement,
  chapterTitle: string,
  lines: string[],
  teacherName: string,
  boardBg: string,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = boardBg;
  ctx.fillRect(0, 0, w, h);

  // Subtle chalk dust texture lines
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  for (let y = 24; y < h; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Chalkboard border line
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // Header
  ctx.fillStyle = '#fcd34d';
  ctx.font = 'bold 34px "DM Sans", sans-serif';
  ctx.fillText(chapterTitle.slice(0, 38), 48, 82);

  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '20px "JetBrains Mono", monospace';
  ctx.fillText(`${teacherName} · Step-by-Step Blackboard`, 48, 118);

  // Divider
  ctx.strokeStyle = 'rgba(252,211,77,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 138);
  ctx.lineTo(w - 48, 138);
  ctx.stroke();

  // Chalk lines with gentle wrapping
  ctx.fillStyle = '#f8fafc';
  ctx.font = '28px "DM Sans", sans-serif';
  let y = 192;
  const maxLines = 6;
  const items = lines.length > 0 ? lines.slice(0, maxLines) : ['Ask me a question or press Next Step!'];

  for (const raw of items) {
    const line = String(raw).trim();
    const words = line.split(/\s+/);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > w - 104 && current) {
        ctx.fillText(current, 52, y);
        y += 40;
        current = word;
        if (y > h - 46) break;
      } else {
        current = test;
      }
    }
    if (current && y <= h - 46) {
      ctx.fillText(current, 52, y);
      y += 48;
    }
    if (y > h - 46) break;
  }
}

export function Classroom3D({
  teacherName,
  avatarStyle,
  chapterTitle,
  blackboardLines,
  expression,
  isSpeaking,
  visualMode,
  reducedMotion = false,
}: Classroom3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    expression,
    isSpeaking,
    reducedMotion,
    visualMode,
    avatarStyle,
  });
  const boardRef = useRef<{ canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } | null>(null);
  const materialsRef = useRef<{
    kurta: THREE.MeshStandardMaterial | null;
    shawl: THREE.MeshStandardMaterial | null;
  }>({ kurta: null, shawl: null });

  useEffect(() => {
    stateRef.current = { expression, isSpeaking, reducedMotion, visualMode, avatarStyle };
    const palette = AVATAR_PALETTES[avatarStyle] ?? AVATAR_PALETTES.classic_teal;
    if (materialsRef.current.kurta) materialsRef.current.kurta.color.setHex(palette.kurta);
    if (materialsRef.current.shawl) materialsRef.current.shawl.color.setHex(palette.shawl);
    if (boardRef.current) {
      drawBlackboardTexture(boardRef.current.canvas, chapterTitle, blackboardLines, teacherName, palette.boardBg);
      boardRef.current.texture.needsUpdate = true;
    }
  }, [expression, isSpeaking, reducedMotion, visualMode, avatarStyle, chapterTitle, blackboardLines, teacherName]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef3f6);
    scene.fog = new THREE.Fog(0xeef3f6, 9, 22);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0.35, 1.85, 5.4);
    camera.lookAt(0.25, 1.32, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Balanced studio lighting rig (warm key + cool hemisphere + subtle rim)
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0xd6cfc2, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.8);
    keyLight.position.set(4, 6, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x99f6e4, 0.65);
    rimLight.position.set(-4, 3, -3);
    scene.add(rimLight);

    // Warm wooden floor + soft contact wall
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xcab090, roughness: 0.78, metalness: 0.02 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.92, metalness: 0 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), wallMat);
    backWall.position.set(0, 4, -1.6);
    backWall.receiveShadow = true;
    scene.add(backWall);

    // Digital Blackboard Group
    const palette = AVATAR_PALETTES[stateRef.current.avatarStyle] ?? AVATAR_PALETTES.classic_teal;
    const boardGroup = new THREE.Group();
    boardGroup.position.set(0.85, 1.65, -1.25);

    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 1024;
    boardCanvas.height = 576;
    drawBlackboardTexture(boardCanvas, chapterTitle, blackboardLines, teacherName, palette.boardBg);

    const boardTex = new THREE.CanvasTexture(boardCanvas);
    boardTex.colorSpace = THREE.SRGBColorSpace;
    boardTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    boardRef.current = { canvas: boardCanvas, texture: boardTex };

    const boardSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(3.55, 2.0),
      new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.85, metalness: 0.0 }),
    );
    boardSurface.position.z = 0.06;
    boardGroup.add(boardSurface);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x7c5838, roughness: 0.55, metalness: 0.08 });
    const frameBack = new THREE.Mesh(new THREE.BoxGeometry(3.75, 2.2, 0.1), frameMat);
    frameBack.castShadow = true;
    boardGroup.add(frameBack);

    const chalkTray = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.07, 0.22), frameMat);
    chalkTray.position.set(0, -1.07, 0.12);
    boardGroup.add(chalkTray);

    // Chalk sticks on tray
    const chalkWhite = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }),
    );
    chalkWhite.rotation.z = Math.PI / 2;
    chalkWhite.position.set(-0.6, -1.02, 0.16);
    boardGroup.add(chalkWhite);

    scene.add(boardGroup);

    // Wooden desk with 3D mathematical solids (right side foreground)
    const deskGroup = new THREE.Group();
    deskGroup.position.set(2.25, 0, -0.2);
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.65), frameMat);
    deskTop.position.y = 0.78;
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);

    const legGeo = new THREE.BoxGeometry(0.07, 0.76, 0.07);
    for (const [lx, lz] of [
      [-0.46, -0.25],
      [0.46, -0.25],
      [-0.46, 0.25],
      [0.46, 0.25],
    ]) {
      const leg = new THREE.Mesh(legGeo, frameMat);
      leg.position.set(lx, 0.38, lz);
      leg.castShadow = true;
      deskGroup.add(leg);
    }
    scene.add(deskGroup);

    // Floating rotating geometric solids on desk for math visual grounding
    const solidsGroup = new THREE.Group();
    solidsGroup.position.set(2.25, 1.05, -0.2);
    const cubeSolid = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.35, metalness: 0.15 }),
    );
    cubeSolid.position.set(-0.24, 0, 0);
    cubeSolid.castShadow = true;
    solidsGroup.add(cubeSolid);

    const pyramidSolid = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.3, 4),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42, metalness: 0.1 }),
    );
    pyramidSolid.position.set(0.22, 0.02, 0.04);
    pyramidSolid.castShadow = true;
    solidsGroup.add(pyramidSolid);
    scene.add(solidsGroup);

    // Composite 3D Animated Teacher Avatar (grounded at y=0)
    const teacher = new THREE.Group();
    teacher.position.set(-1.35, 0, -0.15);
    teacher.rotation.y = 0.28;

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc88f68, roughness: 0.65, metalness: 0 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1f1916, roughness: 0.72, metalness: 0.05 });
    const kurtaMat = new THREE.MeshStandardMaterial({ color: palette.kurta, roughness: 0.8, metalness: 0.04 });
    const shawlMat = new THREE.MeshStandardMaterial({ color: palette.shawl, roughness: 0.75, metalness: 0.06 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x2c241d, roughness: 0.55, metalness: 0.1 });
    materialsRef.current = { kurta: kurtaMat, shawl: shawlMat };

    // Ground contact shadow
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 24),
      new THREE.MeshBasicMaterial({ color: 0x3b2f24, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.01;
    teacher.add(shadowDisc);

    // Feet / sandals
    for (const sx of [-0.14, 0.14]) {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.26), shoeMat);
      shoe.position.set(sx, 0.04, 0.04);
      shoe.castShadow = true;
      teacher.add(shoe);
    }

    // Lower kurta skirt (LatheGeometry silhouette)
    const skirtProfile = [
      new THREE.Vector2(0.32, 0.08),
      new THREE.Vector2(0.28, 0.52),
      new THREE.Vector2(0.21, 0.92),
      new THREE.Vector2(0.23, 1.18),
      new THREE.Vector2(0.15, 1.38),
      new THREE.Vector2(0.08, 1.4),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(skirtProfile, 24), kurtaMat);
    body.castShadow = true;
    teacher.add(body);

    // Handloom shawl / stole drape
    const shawl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.88, 0.44), shawlMat);
    shawl.position.set(-0.14, 1.06, 0.03);
    shawl.rotation.z = 0.08;
    teacher.add(shawl);

    // Head group with neck, hair bun, eyes, smile
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.6, 0);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.16, 16), skinMat);
    neck.position.y = -0.14;
    headGroup.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 24, 24), skinMat);
    head.scale.set(0.96, 1.06, 0.95);
    head.castShadow = true;
    headGroup.add(head);

    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.218, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    hairCap.position.y = 0.025;
    hairCap.rotation.x = -0.22;
    headGroup.add(hairCap);

    const hairBun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 16), hairMat);
    hairBun.position.set(0, -0.02, -0.2);
    headGroup.add(hairBun);

    // Eyes
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e1612, roughness: 0.25 });
    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 12), eyeMat);
    leftEye.position.set(-0.072, 0.03, 0.185);
    const rightEye = leftEye.clone();
    rightEye.position.x = 0.072;
    headGroup.add(leftEye, rightEye);

    // Bindi accent
    const bindi = new THREE.Mesh(
      new THREE.CircleGeometry(0.015, 12),
      new THREE.MeshBasicMaterial({ color: 0x991b1b }),
    );
    bindi.position.set(0, 0.09, 0.205);
    headGroup.add(bindi);

    // Mouth / speaking indicator
    const mouth = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.016, 0.04, 6, 8),
      new THREE.MeshStandardMaterial({ color: 0x8f3a34, roughness: 0.6 }),
    );
    mouth.rotation.z = Math.PI / 2;
    mouth.position.set(0, -0.065, 0.19);
    headGroup.add(mouth);

    teacher.add(headGroup);

    // Articulated right arm (points to blackboard)
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.24, 1.32, 0);
    const rightSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.34, 14), kurtaMat);
    rightSleeve.position.y = -0.17;
    rightArmPivot.add(rightSleeve);
    const rightForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.3, 14), skinMat);
    rightForearm.position.set(0, -0.44, 0.05);
    rightForearm.rotation.x = -0.35;
    rightArmPivot.add(rightForearm);
    // Wooden pointer stick
    const pointer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.006, 0.72, 8),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 }),
    );
    pointer.position.set(0.04, -0.58, 0.34);
    pointer.rotation.x = Math.PI / 2.2;
    rightArmPivot.add(pointer);
    teacher.add(rightArmPivot);

    // Articulated left arm (holding notebook / welcoming wave)
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.24, 1.32, 0);
    const leftSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.34, 14), kurtaMat);
    leftSleeve.position.y = -0.17;
    leftArmPivot.add(leftSleeve);
    const leftForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.28, 14), skinMat);
    leftForearm.position.set(0, -0.42, 0.07);
    leftForearm.rotation.x = -0.45;
    leftArmPivot.add(leftForearm);
    const notebook = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.28, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.65 }),
    );
    notebook.position.set(0.04, -0.5, 0.19);
    notebook.rotation.set(-0.4, 0.2, 0.1);
    leftArmPivot.add(notebook);
    teacher.add(leftArmPivot);

    scene.add(teacher);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const { expression: expr, isSpeaking: speaking, reducedMotion: rm } = stateRef.current;

      const motionScale = rm ? 0.12 : 1.0;

      // Smooth breathing & head tilt
      teacher.position.y = Math.sin(t * 1.8) * 0.012 * motionScale;
      const targetHeadY = expr === 'pointing' ? -0.35 : expr === 'welcoming' ? 0.08 : Math.sin(t * 0.9) * 0.08 * motionScale;
      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadY, 4.5, delta);
      headGroup.rotation.x = THREE.MathUtils.damp(
        headGroup.rotation.x,
        speaking ? Math.sin(t * 5.2) * 0.04 * motionScale : 0,
        6,
        delta,
      );

      // Periodic blink
      const blink = Math.sin(t * 0.95) > 0.97 ? 0.18 : 1;
      leftEye.scale.y = blink;
      rightEye.scale.y = blink;

      // Lip animation when speaking
      const mouthTargetScaleY = speaking ? 1.0 + Math.abs(Math.sin(t * 11)) * 1.35 * motionScale : 0.72;
      mouth.scale.y = THREE.MathUtils.damp(mouth.scale.y, mouthTargetScaleY, 12, delta);

      // Arm gestures based on teaching expression
      let rightZ = 0.25;
      let rightX = -0.35;
      let leftZ = -0.18;
      if (expr === 'pointing') {
        rightZ = 0.78;
        rightX = -1.15;
      } else if (expr === 'celebrating') {
        rightZ = 1.65 + Math.sin(t * 6) * 0.18 * motionScale;
        leftZ = -1.65 - Math.sin(t * 6) * 0.18 * motionScale;
      } else if (expr === 'welcoming') {
        rightZ = 1.1 + Math.sin(t * 4.5) * 0.22 * motionScale;
        rightX = -0.45;
      } else if (expr === 'explaining') {
        rightZ = 0.55 + Math.sin(t * 2.4) * 0.12 * motionScale;
        rightX = -0.78;
      }

      rightArmPivot.rotation.z = THREE.MathUtils.damp(rightArmPivot.rotation.z, rightZ, 5, delta);
      rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, rightX, 5, delta);
      leftArmPivot.rotation.z = THREE.MathUtils.damp(leftArmPivot.rotation.z, leftZ, 5, delta);

      // Desk mathematical solids gentle rotation
      cubeSolid.rotation.y += delta * 0.45 * motionScale;
      pyramidSolid.rotation.y -= delta * 0.35 * motionScale;

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 280);
      const h = Math.max(container.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    tick();

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      boardTex.dispose();
      renderer.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
    };
    // Scene initializes once per mount; dynamic updates go through stateRef + boardRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative w-full h-[320px] sm:h-[380px] lg:h-[420px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#EEF3F6]">
      <div ref={mountRef} className="w-full h-full" />
      <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-[#0F172A]/85 text-white text-xs font-medium flex items-center gap-2">
        <span>{teacherName}</span>
        <span aria-hidden="true">·</span>
        <span className="capitalize">{expression}</span>
      </div>
    </div>
  );
}
