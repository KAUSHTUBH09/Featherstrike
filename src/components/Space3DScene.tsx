import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildIcePlanet,
  buildMoon,
  buildRingedPlanet,
  buildShuttlecockHero,
} from '../lib/threeShuttle';

export function Space3DScene() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Detect software WebGL per renderer string (for cost only, never changing scene objects)
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#030616');
    scene.fog = new THREE.FogExp2('#030616', 0.011);

    const camera = new THREE.PerspectiveCamera(
      52,
      window.innerWidth / window.innerHeight,
      0.1,
      220
    );
    camera.position.set(0, 0.4, 13.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    container.appendChild(renderer.domElement);

    // Zero-dependency procedural studio environment map for crisp metallic collar & feathers
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Balanced 3-point warm/cool lighting rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4d6, 2.2);
    keyLight.position.set(14, 12, 16);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.45);
    rimLight.position.set(-14, 6, -10);
    scene.add(rimLight);

    const accentLight = new THREE.PointLight(0xd8ff3e, 1.1, 30);
    accentLight.position.set(4, 2, 6);
    scene.add(accentLight);

    // 1. Deep 3D Moving Starfield (2,000 crisp stars drifting toward camera)
    const starCount = 2000;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#bae6fd'),
      new THREE.Color('#c7d2fe'),
      new THREE.Color('#fef3c7'),
    ];
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 90;
      starPositions[i * 3 + 1] = (Math.random() - 0.5) * 70;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 110;
      const c = palette[Math.floor(Math.random() * palette.length)];
      starColors[i * 3] = c.r;
      starColors[i * 3 + 1] = c.g;
      starColors[i * 3 + 2] = c.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.22,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // Soft distant nebula orbs (low-opacity atmospheric depth)
    const nebulaMatA = new THREE.MeshBasicMaterial({
      color: 0x1d4ed8,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });
    const nebulaA = new THREE.Mesh(new THREE.SphereGeometry(24, 24, 18), nebulaMatA);
    nebulaA.position.set(-22, 12, -46);
    scene.add(nebulaA);

    const nebulaMatB = new THREE.MeshBasicMaterial({
      color: 0x7e22ce,
      transparent: true,
      opacity: 0.075,
      depthWrite: false,
    });
    const nebulaB = new THREE.Mesh(new THREE.SphereGeometry(28, 24, 18), nebulaMatB);
    nebulaB.position.set(24, -6, -54);
    scene.add(nebulaB);

    // 2. Real Rotating 3D Planets
    const saturn = buildRingedPlanet();
    saturn.position.set(13.5, 5.2, -16);
    scene.add(saturn);

    const icePlanet = buildIcePlanet();
    icePlanet.position.set(-12.5, -2.2, -12);
    scene.add(icePlanet);

    const marsMoon = buildMoon(0.95, '#ea580c', '#431407');
    marsMoon.position.set(8.2, -5.8, -8);
    scene.add(marsMoon);

    const paleMoon = buildMoon(0.65, '#cbd5e1', '#475569');
    paleMoon.position.set(-7.5, 6.2, -10);
    scene.add(paleMoon);

    // 3. Signature Commercial 3D Hero Badminton Shuttlecock
    const { group: shuttle, haloRing, innerRing } = buildShuttlecockHero();
    shuttle.position.set(4.2, 0.2, 2.2);
    shuttle.rotation.set(0.35, -0.5, -0.52);
    scene.add(shuttle);

    // Secondary smaller orbiting shuttlecock accents in far 3D space
    const accentShuttleA = buildShuttlecockHero().group;
    accentShuttleA.scale.setScalar(0.38);
    accentShuttleA.position.set(-8.8, 3.6, -4.5);
    scene.add(accentShuttleA);

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Track scroll progress (0..1) and mouse pointer (-1..1)
    let scrollTarget = 0;
    let scrollCurrent = 0;
    let pointerX = 0;
    let pointerY = 0;
    let smoothPX = 0;
    let smoothPY = 0;

    const updateScrollTarget = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollTarget = THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1);
    };
    const handlePointer = (e: PointerEvent) => {
      pointerX = (e.clientX / window.innerWidth) * 2 - 1;
      pointerY = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    };

    updateScrollTarget();
    window.addEventListener('scroll', updateScrollTarget, { passive: true });
    window.addEventListener('pointermove', handlePointer, { passive: true });
    window.addEventListener('resize', handleResize);

    // Render loop with exact software-WebGL pacing
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function stepScene(delta: number) {
      elapsed += delta;

      // Smooth exponential damping for mouse & scroll
      scrollCurrent = THREE.MathUtils.damp(scrollCurrent, scrollTarget, 4.2, delta);
      smoothPX = THREE.MathUtils.damp(smoothPX, pointerX, 3.6, delta);
      smoothPY = THREE.MathUtils.damp(smoothPY, pointerY, 3.6, delta);

      // Gentle 3D camera dolly & tilt parallax as user scrolls through the site
      camera.position.x = smoothPX * 1.15 + Math.sin(scrollCurrent * Math.PI * 2) * 1.8;
      camera.position.y = 0.4 + smoothPY * 0.7 - scrollCurrent * 2.2;
      camera.position.z = 13.5 - scrollCurrent * 4.8;
      camera.lookAt(smoothPX * 0.35, -scrollCurrent * 1.1, 0);

      // Starfield drift straight past viewer for immersive 3D flight feel
      const posAttr = starGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < starCount; i++) {
        let z = posAttr.getZ(i) + delta * 1.8;
        if (z > 28) z = -82;
        posAttr.setZ(i, z);
      }
      posAttr.needsUpdate = true;
      starField.rotation.z += delta * 0.006;

      // Spin & gently float planets
      saturn.rotation.y += delta * 0.08;
      saturn.position.y = 5.2 + Math.sin(elapsed * 0.35) * 0.45 + scrollCurrent * 2.2;

      icePlanet.rotation.y -= delta * 0.11;
      icePlanet.position.y = -2.2 + Math.cos(elapsed * 0.4) * 0.4 + scrollCurrent * 3.1;

      marsMoon.rotation.y += delta * 0.18;
      marsMoon.position.x = 8.2 + Math.cos(elapsed * 0.45) * 1.1;
      marsMoon.position.y = -5.8 + Math.sin(elapsed * 0.45) * 0.7 + scrollCurrent * 3.8;

      paleMoon.rotation.y += delta * 0.14;
      paleMoon.position.x = -7.5 + Math.sin(elapsed * 0.35) * 0.8;

      // Hero 3D Shuttlecock product-ad choreography across scroll!
      const sweepX = Math.cos(scrollCurrent * Math.PI * 1.5) * 4.8;
      const sweepY = Math.sin(elapsed * 0.9) * 0.42 + (0.3 - scrollCurrent * 1.6);
      const sweepZ = 2.2 + Math.sin(scrollCurrent * Math.PI) * 2.0;

      shuttle.position.set(sweepX + smoothPX * 0.45, sweepY, sweepZ);
      shuttle.rotation.y = elapsed * 0.65 + scrollCurrent * Math.PI * 3.5;
      shuttle.rotation.x = 0.35 + Math.sin(elapsed * 0.7) * 0.18 + smoothPY * 0.25;
      shuttle.rotation.z = -0.52 + Math.cos(scrollCurrent * Math.PI * 2) * 0.32;

      // Counter-rotating luminous energy rings around hero shuttlecock
      haloRing.rotation.z += delta * 0.9;
      innerRing.rotation.y -= delta * 1.25;

      // Accent distant shuttlecock glide
      accentShuttleA.rotation.y -= delta * 0.75;
      accentShuttleA.rotation.x = 0.6 + Math.sin(elapsed * 0.8) * 0.2;
      accentShuttleA.position.y = 3.6 + Math.sin(elapsed * 0.65) * 0.55 - scrollCurrent * 2.0;
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      stepScene(delta);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    if (prefersReducedMotion) {
      stepScene(0);
      renderer.render(scene, camera);
    } else {
      tick();
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('scroll', updateScrollTarget);
      window.removeEventListener('pointermove', handlePointer);
      window.removeEventListener('resize', handleResize);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (!m) return;
            if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
            m.dispose();
          });
        }
      });
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="no-print fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none bg-[#030616]"
    />
  );
}
