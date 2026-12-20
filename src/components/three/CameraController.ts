import gsap from 'gsap';
import * as THREE from 'three';
import { getCameraPresetForView } from './CharacterInteraction';
import type { CharacterMood, CharacterSceneView } from './types';

export class CameraController {
  public readonly camera: THREE.PerspectiveCamera;
  private basePos = { x: 0.16, y: 1.28, z: 4.18, fov: 36 };
  private baseLook = { x: 0, y: 1.05, z: 0 };
  private baseChar = { x: -0.04, rotY: 0.1 };
  private lastKey = '';
  private activeTweens: gsap.core.Tween[] = [];

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(36, aspect, 0.1, 40);
    this.camera.position.set(this.basePos.x, this.basePos.y, this.basePos.z);
    this.camera.lookAt(this.baseLook.x, this.baseLook.y, this.baseLook.z);
  }

  public resize(width: number, height: number) {
    if (height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  public update(params: {
    delta: number;
    view: CharacterSceneView;
    mood: CharacterMood;
    isMobile: boolean;
    pointerX: number;
    pointerY: number;
    characterRoot: THREE.Object3D | null;
    reducedMotion: boolean;
  }) {
    const dt = Math.min(params.delta, 0.05);
    const key = `${params.view}|${params.mood === 'success' || params.mood === 'welcome' ? 'zoom' : 'std'}|${params.isMobile ? 'm' : 'd'}`;

    // Smooth GSAP camera choreography when switching routes or celebrating auth success
    if (key !== this.lastKey) {
      this.lastKey = key;
      const preset = getCameraPresetForView(params.view, params.mood, params.isMobile);
      this.activeTweens.forEach((t) => t.kill());
      this.activeTweens = [];

      if (params.reducedMotion) {
        this.basePos = { x: preset.position[0], y: preset.position[1], z: preset.position[2], fov: preset.fov };
        this.baseLook = { x: preset.lookAt[0], y: preset.lookAt[1], z: preset.lookAt[2] };
        this.baseChar = { x: preset.characterX, rotY: preset.characterRotY };
      } else {
        this.activeTweens.push(
          gsap.to(this.basePos, {
            x: preset.position[0],
            y: preset.position[1],
            z: preset.position[2],
            fov: preset.fov,
            duration: 0.72,
            ease: 'power3.out',
          }),
          gsap.to(this.baseLook, {
            x: preset.lookAt[0],
            y: preset.lookAt[1],
            z: preset.lookAt[2],
            duration: 0.72,
            ease: 'power3.out',
          }),
          gsap.to(this.baseChar, {
            x: preset.characterX,
            rotY: preset.characterRotY,
            duration: 0.78,
            ease: 'power2.out',
          }),
        );
      }
    }

    const parallaxScale = params.reducedMotion ? 0 : params.isMobile ? 0.08 : 0.22;
    const targetX = this.basePos.x + params.pointerX * parallaxScale;
    const targetY = this.basePos.y + params.pointerY * (parallaxScale * 0.52);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetX, 6.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetY, 6.5, dt);
    this.camera.position.z = this.basePos.z;

    if (Math.abs(this.camera.fov - this.basePos.fov) > 0.04) {
      this.camera.fov = this.basePos.fov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this.baseLook.x, this.baseLook.y, this.baseLook.z);

    if (params.characterRoot) {
      params.characterRoot.position.x = this.baseChar.x;
      params.characterRoot.rotation.y = THREE.MathUtils.damp(
        params.characterRoot.rotation.y,
        this.baseChar.rotY + (params.reducedMotion ? 0 : params.pointerX * 0.14),
        5.5,
        dt,
      );
    }
  }

  public dispose() {
    this.activeTweens.forEach((t) => t.kill());
    this.activeTweens = [];
  }
}
