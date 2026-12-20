import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface LavenderLightingBundle {
  environmentTarget: THREE.WebGLRenderTarget;
  particles: THREE.Points;
  updateParticles: (elapsed: number, intensityBoost: number) => void;
  dispose: () => void;
}

function createSoftBokehTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  grad.addColorStop(0.45, 'rgba(182, 158, 252, 0.65)');
  grad.addColorStop(1, 'rgba(153, 128, 240, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function setupLavenderLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  options: { isSoftwareGl: boolean; isMobile: boolean },
): LavenderLightingBundle {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environmentTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environmentTarget.texture;
  scene.environmentIntensity = 0.44;
  pmrem.dispose();

  // Balanced lavender studio ambiance retaining delicate sculptural shadows
  const ambient = new THREE.AmbientLight('#EFEAFF', 0.42);
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight('#FFFFFF', '#B2A0E4', 0.78);
  hemi.position.set(0, 6, 0);
  scene.add(hemi);

  // Soft warm cinematic key light
  const keyLight = new THREE.DirectionalLight('#FFF5EC', 1.28);
  keyLight.position.set(2.5, 4.3, 3.8);
  if (!options.isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.6;
    keyLight.shadow.camera.right = 2.6;
    keyLight.shadow.camera.top = 3.2;
    keyLight.shadow.camera.bottom = -1.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  // Cool violet fill on shadow side
  const fillLight = new THREE.DirectionalLight('#CEC0FA', 0.48);
  fillLight.position.set(-3.2, 1.9, 2.2);
  scene.add(fillLight);

  // Dual rim backlights sculpting hair silhouette strands
  const rimLight = new THREE.DirectionalLight('#8B6CE8', 1.28);
  rimLight.position.set(-1.7, 3.2, -3.1);
  scene.add(rimLight);

  const warmRim = new THREE.DirectionalLight('#F2DCFF', 0.52);
  warmRim.position.set(2.2, 2.6, -2.6);
  scene.add(warmRim);

  // Soft floating bokeh lavender particles (reduced count on mobile)
  const particleCount = options.isMobile ? 20 : 40;
  const positions = new Float32Array(particleCount * 3);
  const baseYs = new Float32Array(particleCount);
  const phases = new Float32Array(particleCount);

  for (let i = 0; i < particleCount; i++) {
    const angle = (i / particleCount) * Math.PI * 2 + (i % 5) * 0.4;
    const radius = 1.2 + ((i * 73) % 100) / 72;
    const y = 0.25 + ((i * 41) % 100) / 46;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(angle) * radius * 0.7 - 0.35;
    baseYs[i] = y;
    phases[i] = (i * 1.17) % (Math.PI * 2);
  }

  const particleGeom = new THREE.BufferGeometry();
  particleGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const bokehTex = createSoftBokehTexture();

  const particleMat = new THREE.PointsMaterial({
    map: bokehTex,
    color: new THREE.Color('#9980F0'),
    size: options.isMobile ? 0.14 : 0.17,
    transparent: true,
    opacity: 0.65,
    sizeAttenuation: true,
    depthWrite: false,
  });

  const particles = new THREE.Points(particleGeom, particleMat);
  scene.add(particles);

  const updateParticles = (elapsed: number, intensityBoost: number) => {
    const attr = particleGeom.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < particleCount; i++) {
      attr.setY(i, baseYs[i] + Math.sin(elapsed * (0.9 + intensityBoost * 0.8) + phases[i]) * 0.085);
    }
    attr.needsUpdate = true;
    particles.rotation.y = elapsed * (0.045 + intensityBoost * 0.08);
    particleMat.opacity = Math.min(0.92, 0.56 + intensityBoost * 0.25);
  };

  return {
    environmentTarget,
    particles,
    updateParticles,
    dispose: () => {
      environmentTarget.dispose();
      particleGeom.dispose();
      particleMat.dispose();
      bokehTex.dispose();
    },
  };
}
