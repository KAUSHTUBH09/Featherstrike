import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type AssistantOrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface AssistantOrb3DProps {
  state: AssistantOrbState;
  /** 'launcher' renders a crisp compact orb for the floating trigger; 'stage' renders the full neural viewport */
  variant?: 'launcher' | 'stage';
  /** Optional ref supplying real-time audio level (0..1) and optional 64-bin spectrum */
  audioDataRef?: React.MutableRefObject<{
    level: number;
    bins: Float32Array;
  }>;
  className?: string;
}

const _dummy = new THREE.Object3D();
const _targetCoreColor = new THREE.Color();
const _targetRimColor = new THREE.Color();
const _targetAccentColor = new THREE.Color();

const STATE_PALETTES: Record<
  AssistantOrbState,
  { core: number; rim: number; accent: number; spin: number; pulse: number }
> = {
  idle: { core: 0x0b2e59, rim: 0x38bdf8, accent: 0xd8ff3e, spin: 0.45, pulse: 0.08 },
  listening: { core: 0x064e63, rim: 0x22d3ee, accent: 0x7dd3fc, spin: 1.05, pulse: 0.22 },
  thinking: { core: 0x452a06, rim: 0xfbbf24, accent: 0xd8ff3e, spin: 2.1, pulse: 0.18 },
  speaking: { core: 0x16380a, rim: 0xd8ff3e, accent: 0x38bdf8, spin: 1.35, pulse: 0.34 },
};

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(216,255,62,0.85)');
    grad.addColorStop(0.65, 'rgba(56,189,248,0.28)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const CORE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uEnergy;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying float vDisplacement;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  void main() {
    float wave1 = noise(normal * 2.4 + vec3(uTime * 0.55, uTime * 0.32, -uTime * 0.4));
    float wave2 = sin(position.y * 8.0 - uTime * 3.8) * 0.04;
    float wave3 = sin(position.x * 6.0 + position.z * 6.0 + uTime * 2.9) * 0.03;
    float disp = (wave1 - 0.5) * (0.09 + uEnergy * 0.24) + (wave2 + wave3) * (0.4 + uEnergy * 1.9);
    vec3 displaced = position + normal * disp;
    vDisplacement = disp;
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uRimColor;
  uniform vec3 uAccentColor;
  uniform float uEnergy;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying float vDisplacement;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPos);
    float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.1);
    float scan = 0.5 + 0.5 * sin(vNormal.y * 22.0 - uTime * 4.5);
    float ridge = smoothstep(0.015, 0.14, abs(vDisplacement));

    vec3 base = mix(uCoreColor * 0.85, uRimColor, fresnel * 0.92 + ridge * 0.55);
    base = mix(base, uAccentColor, fresnel * fresnel * (0.55 + uEnergy * 0.75) + scan * 0.08 * uEnergy);
    base += uAccentColor * (uEnergy * 0.24 * (0.35 + fresnel));

    float alpha = 0.94;
    gl_FragColor = vec4(base, alpha);
  }
`;

export function AssistantOrb3D({
  state,
  variant = 'stage',
  audioDataRef,
  className = '',
}: AssistantOrb3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<AssistantOrbState>(state);
  const externalAudioRef = useRef(audioDataRef);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    externalAudioRef.current = audioDataRef;
  }, [audioDataRef]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isLauncher = variant === 'launcher';
    const isSoftwareGl = detectSoftwareWebGL();
    const disposables: Array<{ dispose: () => void }> = [];

    const scene = new THREE.Scene();

    const width = Math.max(container.clientWidth, isLauncher ? 64 : 320);
    const height = Math.max(container.clientHeight, isLauncher ? 64 : 210);

    const camera = new THREE.PerspectiveCamera(isLauncher ? 36 : 38, width / height, 0.1, 50);
    camera.position.set(0, 0.08, isLauncher ? 3.35 : 3.55);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Studio reflection environment for machined titanium rings
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();
    disposables.push(envTarget);

    // Balanced 3-point warm/cool studio light rig
    const hemiLight = new THREE.HemisphereLight(0xbce3ff, 0x061529, 1.3);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(3.5, 4, 4);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0xd8ff3e, 3.2, 10, 1.6);
    rimLight.position.set(-2.4, -1.5, 2.2);
    scene.add(rimLight);

    const coolBackLight = new THREE.PointLight(0x38bdf8, 2.6, 10, 1.6);
    coolBackLight.position.set(2.5, 1.8, -2.5);
    scene.add(coolBackLight);

    // Root composite AI core group
    const root = new THREE.Group();
    scene.add(root);

    // 1. Living Neural Energy Core (custom GLSL Fresnel + harmonic displacement)
    const coreGeo = new THREE.IcosahedronGeometry(0.56, isLauncher ? 4 : 5);
    const coreMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uEnergy: { value: 0.08 },
        uCoreColor: { value: new THREE.Color(STATE_PALETTES.idle.core) },
        uRimColor: { value: new THREE.Color(STATE_PALETTES.idle.rim) },
        uAccentColor: { value: new THREE.Color(STATE_PALETTES.idle.accent) },
      },
      vertexShader: CORE_VERTEX_SHADER,
      fragmentShader: CORE_FRAGMENT_SHADER,
      transparent: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    root.add(coreMesh);
    disposables.push(coreGeo, coreMat);

    // 2. Geodesic Structural Lattice (precision geometric wireframe shell)
    const latticeSrcGeo = new THREE.IcosahedronGeometry(0.71, 1);
    const latticeEdges = new THREE.EdgesGeometry(latticeSrcGeo);
    const latticeMat = new THREE.LineBasicMaterial({
      color: 0xd8ff3e,
      transparent: true,
      opacity: 0.34,
    });
    const latticeMesh = new THREE.LineSegments(latticeEdges, latticeMat);
    root.add(latticeMesh);
    disposables.push(latticeSrcGeo, latticeEdges, latticeMat);

    // 3. Machined Brushed Titanium Gimbal Rings
    const titaniumMat = new THREE.MeshPhysicalMaterial({
      color: 0x162436,
      metalness: 0.92,
      roughness: 0.22,
      clearcoat: 0.6,
      clearcoatRoughness: 0.25,
    });
    const accentMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8ff3e,
      emissive: 0x4d6606,
      emissiveIntensity: 0.55,
      metalness: 0.65,
      roughness: 0.28,
    });
    disposables.push(titaniumMat, accentMetalMat);

    // Outer equatorial gimbal
    const outerGimbal = new THREE.Group();
    const outerRingGeo = new THREE.TorusGeometry(0.94, 0.022, 16, 72);
    const outerRing = new THREE.Mesh(outerRingGeo, titaniumMat);
    outerGimbal.add(outerRing);
    disposables.push(outerRingGeo);

    // 12 precision instanced tick markers around outer gimbal
    const tickCount = 12;
    const tickGeo = new THREE.BoxGeometry(0.022, 0.075, 0.022);
    const ticks = new THREE.InstancedMesh(tickGeo, accentMetalMat, tickCount);
    for (let i = 0; i < tickCount; i++) {
      const angle = (i / tickCount) * Math.PI * 2;
      _dummy.position.set(Math.cos(angle) * 0.94, Math.sin(angle) * 0.94, 0);
      _dummy.rotation.set(0, 0, angle + Math.PI / 2);
      const scaleY = i % 3 === 0 ? 1.55 : 0.85;
      _dummy.scale.set(1, scaleY, 1);
      _dummy.updateMatrix();
      ticks.setMatrixAt(i, _dummy.matrix);
    }
    ticks.instanceMatrix.needsUpdate = true;
    ticks.computeBoundingSphere();
    outerGimbal.add(ticks);
    root.add(outerGimbal);
    disposables.push(tickGeo);

    // Mid meridian gimbal
    const midGimbal = new THREE.Group();
    const midRingGeo = new THREE.TorusGeometry(0.84, 0.016, 14, 64);
    const midRing = new THREE.Mesh(midRingGeo, titaniumMat);
    midRing.rotation.x = Math.PI * 0.42;
    midRing.rotation.y = Math.PI * 0.18;
    midGimbal.add(midRing);

    const midAccentGeo = new THREE.TorusGeometry(0.84, 0.006, 8, 64, Math.PI * 0.55);
    const midAccent = new THREE.Mesh(midAccentGeo, accentMetalMat);
    midAccent.rotation.x = Math.PI * 0.42;
    midAccent.rotation.y = Math.PI * 0.18;
    midGimbal.add(midAccent);
    root.add(midGimbal);
    disposables.push(midRingGeo, midAccentGeo);

    // Inner fast gyroscope arc
    const innerGimbal = new THREE.Group();
    const innerRingGeo = new THREE.TorusGeometry(0.75, 0.01, 10, 48);
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.75,
      metalness: 0.5,
      roughness: 0.3,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = Math.PI * 0.5;
    innerGimbal.add(innerRing);
    root.add(innerGimbal);
    disposables.push(innerRingGeo, innerRingMat);

    // 4. Radial Acoustic Equalizer Ring (64 instanced voice-reactive micro-bars)
    const barCount = isLauncher ? 32 : 64;
    const barGeo = new THREE.BoxGeometry(0.018, 1, 0.018);
    const barMat = new THREE.MeshStandardMaterial({
      color: 0xd8ff3e,
      emissive: 0xa3e635,
      emissiveIntensity: 0.7,
      metalness: 0.4,
      roughness: 0.35,
    });
    const eqBars = new THREE.InstancedMesh(barGeo, barMat, barCount);
    eqBars.frustumCulled = false;
    const eqRadius = isLauncher ? 1.07 : 1.13;
    root.add(eqBars);
    disposables.push(barGeo, barMat);

    // 5. Outer Subtle Glass Halo Shell
    const haloGeo = new THREE.SphereGeometry(1.01, 32, 32);
    const haloMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.06,
      roughness: 0.1,
      metalness: 0.1,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.renderOrder = 2;
    root.add(haloMesh);
    disposables.push(haloGeo, haloMat);

    // 6. Orbital Telemetry Micro-Particles
    const particleCount = isLauncher ? 26 : 60;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const r = 1.2 + Math.random() * 0.55;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.75;
      pPositions[i * 3 + 2] = r * Math.cos(phi);
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const particleTex = createSoftParticleTexture();
    const particleMat = new THREE.PointsMaterial({
      size: isLauncher ? 0.09 : 0.085,
      map: particleTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);
    disposables.push(particleGeo, particleTex, particleMat);

    // Pointer gaze tracking (smooth damping)
    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      if (isLauncher) return;
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    const handlePointerLeave = () => {
      pointerX = 0;
      pointerY = 0;
    };
    container.addEventListener('pointermove', handlePointerMove);
    container.addEventListener('pointerleave', handlePointerLeave);

    // Resize observer keeps aspect razor sharp
    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, isLauncher ? 64 : 180);
      const h = Math.max(container.clientHeight, isLauncher ? 64 : 120);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    // Render loop with zero GC & software-WebGL pacing
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let smoothedEnergy = 0.08;
    let smoothedSpin = 0.45;
    let rotX = 0;
    let rotY = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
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
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      const curState = stateRef.current;
      const pal = STATE_PALETTES[curState];
      const ext = externalAudioRef.current?.current;

      // Combine real audio amplitude with graceful procedural cadence per state
      let targetEnergy = pal.pulse;
      if (ext && ext.level > 0.005) {
        targetEnergy = Math.min(1, ext.level * 1.6 + pal.pulse * 0.35);
      } else if (curState === 'speaking') {
        targetEnergy = 0.34 + Math.abs(Math.sin(elapsed * 8.2)) * 0.3 + Math.abs(Math.sin(elapsed * 13.7)) * 0.14;
      } else if (curState === 'listening') {
        targetEnergy = 0.22 + Math.sin(elapsed * 5.2) * 0.09;
      } else if (curState === 'thinking') {
        targetEnergy = 0.18 + Math.sin(elapsed * 7.4) * 0.08;
      } else {
        targetEnergy = 0.07 + Math.sin(elapsed * 1.6) * 0.03;
      }

      smoothedEnergy = THREE.MathUtils.damp(smoothedEnergy, targetEnergy, 10, dt);
      smoothedSpin = THREE.MathUtils.damp(smoothedSpin, pal.spin, 4, dt);

      // Smooth color transitions across states
      _targetCoreColor.setHex(pal.core);
      _targetRimColor.setHex(pal.rim);
      _targetAccentColor.setHex(pal.accent);
      coreMat.uniforms.uCoreColor.value.lerp(_targetCoreColor, 1 - Math.exp(-5 * dt));
      coreMat.uniforms.uRimColor.value.lerp(_targetRimColor, 1 - Math.exp(-5 * dt));
      coreMat.uniforms.uAccentColor.value.lerp(_targetAccentColor, 1 - Math.exp(-5 * dt));
      coreMat.uniforms.uTime.value = elapsed;
      coreMat.uniforms.uEnergy.value = smoothedEnergy;

      latticeMat.color.lerp(_targetAccentColor, 1 - Math.exp(-5 * dt));
      barMat.color.lerp(_targetAccentColor, 1 - Math.exp(-6 * dt));
      barMat.emissive.lerp(_targetRimColor, 1 - Math.exp(-6 * dt));
      barMat.emissiveIntensity = 0.5 + smoothedEnergy * 1.4;
      accentMetalMat.color.lerp(_targetAccentColor, 1 - Math.exp(-6 * dt));
      rimLight.color.lerp(_targetAccentColor, 1 - Math.exp(-5 * dt));
      rimLight.intensity = 2.4 + smoothedEnergy * 4.5;
      coolBackLight.color.lerp(_targetRimColor, 1 - Math.exp(-5 * dt));

      // Smoothly breathe core scale with voice amplitude
      const coreScale = 1 + smoothedEnergy * 0.12 + Math.sin(elapsed * 2.1) * 0.02;
      coreMesh.scale.setScalar(coreScale);
      latticeMesh.rotation.y += dt * smoothedSpin * 0.35;
      latticeMesh.rotation.x += dt * smoothedSpin * 0.18;

      // Gyroscopic gimbal kinematics
      outerGimbal.rotation.z += dt * smoothedSpin * 0.5;
      outerGimbal.rotation.x = Math.sin(elapsed * 0.45) * 0.18;
      midGimbal.rotation.y -= dt * smoothedSpin * 0.85;
      midGimbal.rotation.z += dt * smoothedSpin * 0.32;
      innerGimbal.rotation.x += dt * smoothedSpin * 1.4;
      innerGimbal.rotation.y += dt * smoothedSpin * 0.9;

      // Subtle floating levitation + pointer tracking
      root.position.y = Math.sin(elapsed * 1.8) * 0.045;
      rotY = THREE.MathUtils.damp(rotY, pointerX * 0.38, 4, dt);
      rotX = THREE.MathUtils.damp(rotX, pointerY * 0.24, 4, dt);
      root.rotation.y = rotY;
      root.rotation.x = rotX;

      // Update 64 radial acoustic waveform bars
      for (let i = 0; i < barCount; i++) {
        const angle = (i / barCount) * Math.PI * 2;
        const binIndex = Math.min(63, Math.floor((i / barCount) * 64));
        const freqVal =
          ext && ext.bins && ext.bins.length > binIndex && ext.level > 0.005
            ? ext.bins[binIndex]
            : Math.abs(Math.sin(elapsed * (3.2 + smoothedSpin * 2.2) + i * 0.48)) *
              (smoothedEnergy * 0.95);
        const h = Math.max(0.035, 0.045 + freqVal * (curState === 'speaking' ? 0.34 : 0.22));
        const r = eqRadius + h * 0.45;
        _dummy.position.set(Math.cos(angle) * r, Math.sin(angle) * r, 0);
        _dummy.rotation.set(0, 0, angle - Math.PI / 2);
        _dummy.scale.set(1, h, 1);
        _dummy.updateMatrix();
        eqBars.setMatrixAt(i, _dummy.matrix);
      }
      eqBars.instanceMatrix.needsUpdate = true;

      // Drift orbital particles
      particles.rotation.y -= dt * (0.1 + smoothedSpin * 0.14);
      particles.rotation.x = Math.sin(elapsed * 0.3) * 0.12;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className={`select-none ${className}`}
    />
  );
}
