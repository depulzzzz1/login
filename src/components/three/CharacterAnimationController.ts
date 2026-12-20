import * as THREE from 'three';
import { armDirQuat } from './buildProceduralChibi';
import { resolveMoodClipName } from './CharacterInteraction';
import { classifyMorphTarget, classifyRigBone, type GlbMorphKind } from './glbRigAdapter';
import { stepSpring, type SpringState } from './springPhysics';
import type { CharacterMood, ChibiRigRefs, FacialExpression } from './types';

const PEEK_LEFT_QUAT = armDirQuat(0.14, 0.74, 0.66);
const PEEK_RIGHT_QUAT = armDirQuat(0.35, -0.58, 0.73);

interface MorphBinding {
  mesh: THREE.Mesh;
  index: number;
  kind: GlbMorphKind;
}

interface GlbBoneNode {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  phase: number;
}

function resolveExpression(mood: CharacterMood): FacialExpression {
  switch (mood) {
    case 'watching':
      return 'focused';
    case 'curious':
    case 'loading':
      return 'curious';
    case 'password':
      return 'embarrassed';
    case 'peek':
      return 'curious';
    case 'success':
    case 'welcome':
      return 'happy';
    case 'error':
      return 'sad';
    case 'idle':
    default:
      return 'relaxed';
  }
}

export class CharacterAnimationController {
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private activeAction: THREE.AnimationAction | null = null;
  private mood: CharacterMood = 'idle';
  private rig: ChibiRigRefs | null;
  private morphBindings: MorphBinding[] = [];
  private glbHeadBone: GlbBoneNode | null = null;
  private glbNeckBone: GlbBoneNode | null = null;
  private glbLeftEyeBone: GlbBoneNode | null = null;
  private glbRightEyeBone: GlbBoneNode | null = null;
  private glbHairBones: GlbBoneNode[] = [];
  private glbMotionRoot: THREE.Object3D;
  private glbBaseY = 0;
  private hasGlbClips = false;
  private hairSpringsX: SpringState[] = [];
  private hairSpringsZ: SpringState[] = [];
  private prevHeadRotY = 0;
  private prevHeadRotX = 0;
  private blinkTimer = 3.2;
  private blinkProgress = -1;
  private gazeX = 0;
  private gazeY = 0;
  private targetGazeX = 0;
  private targetGazeY = 0;
  private moodElapsed = 0;
  private elapsed = 0;

  constructor(
    root: THREE.Object3D,
    clips: THREE.AnimationClip[],
    proceduralRig: ChibiRigRefs | null,
    options?: { motionRoot?: THREE.Object3D; baseY?: number },
  ) {
    this.mixer = new THREE.AnimationMixer(root);
    this.rig = proceduralRig;
    this.glbMotionRoot = options?.motionRoot ?? root;
    this.glbBaseY = options?.baseY ?? 0;
    this.hasGlbClips = clips.length > 0;

    clips.forEach((clip) => {
      const action = this.mixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      this.actions.set(clip.name.toLowerCase(), action);
    });

    if (proceduralRig) {
      this.hairSpringsX = proceduralRig.hairSpringNodes.map(() => ({ value: 0, velocity: 0 }));
      this.hairSpringsZ = proceduralRig.hairSpringNodes.map(() => ({ value: 0, velocity: 0 }));
    } else {
      // Auto-discover facial morph targets (9 channels) and skeletal rig bones on imported GLB models
      root.traverse((obj) => {
        const boneRole = (obj as THREE.Bone).isBone || obj.type === 'Bone' ? classifyRigBone(obj.name) : null;
        if (boneRole === 'head' && !this.glbHeadBone) {
          this.glbHeadBone = { bone: obj, restQuat: obj.quaternion.clone(), phase: 0 };
        } else if (boneRole === 'neck' && !this.glbNeckBone) {
          this.glbNeckBone = { bone: obj, restQuat: obj.quaternion.clone(), phase: 0 };
        } else if (boneRole === 'leftEye' && !this.glbLeftEyeBone) {
          this.glbLeftEyeBone = { bone: obj, restQuat: obj.quaternion.clone(), phase: 0 };
        } else if (boneRole === 'rightEye' && !this.glbRightEyeBone) {
          this.glbRightEyeBone = { bone: obj, restQuat: obj.quaternion.clone(), phase: 0 };
        } else if (boneRole === 'hair') {
          this.glbHairBones.push({
            bone: obj,
            restQuat: obj.quaternion.clone(),
            phase: this.glbHairBones.length * 0.7,
          });
        }

        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
        for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
          const kind = classifyMorphTarget(name);
          if (kind) {
            this.morphBindings.push({ mesh, index, kind });
          }
        }
      });

      this.hairSpringsX = this.glbHairBones.map(() => ({ value: 0, velocity: 0 }));
      this.hairSpringsZ = this.glbHairBones.map(() => ({ value: 0, velocity: 0 }));
    }

    this.playMood('idle', true);
  }

  public setTargetGaze(x: number, y: number) {
    this.targetGazeX = x;
    this.targetGazeY = y;
  }

  public playMood(nextMood: CharacterMood, immediate = false) {
    if (this.mood === nextMood && !immediate) return;
    this.mood = nextMood;
    this.moodElapsed = 0;

    const preferredName = resolveMoodClipName(nextMood).toLowerCase();
    let nextAction = this.actions.get(preferredName);
    if (!nextAction) {
      for (const [key, action] of this.actions.entries()) {
        if (key.includes(preferredName)) {
          nextAction = action;
          break;
        }
      }
    }
    if (!nextAction) {
      nextAction = this.actions.get('idle') ?? Array.from(this.actions.values())[0];
    }

    if (nextAction && nextAction !== this.activeAction) {
      nextAction.reset();
      nextAction.setEffectiveTimeScale(1);
      nextAction.setEffectiveWeight(1);
      if (this.activeAction && !immediate) {
        this.activeAction.crossFadeTo(nextAction, 0.24, false);
      }
      nextAction.play();
      this.activeAction = nextAction;
    }
  }

  public update(delta: number, reducedMotion: boolean) {
    const dt = Math.min(delta, 0.05);
    this.elapsed += dt;
    this.moodElapsed += dt;

    if (!reducedMotion) {
      this.mixer.update(dt);
    }

    this.gazeX = THREE.MathUtils.damp(this.gazeX, this.targetGazeX, 6.5, dt);
    this.gazeY = THREE.MathUtils.damp(this.gazeY, this.targetGazeY, 6.5, dt);

    const isCovering = this.mood === 'password';
    const isPeeking = this.mood === 'peek';
    const isHappy = this.mood === 'success' || this.mood === 'welcome';
    const expression = resolveExpression(this.mood);

    // Natural eye blink timing with subtle randomness
    let blinkClose = 0;
    if (isCovering) {
      blinkClose = 1;
    } else if (!reducedMotion) {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0 && this.blinkProgress < 0) {
        this.blinkProgress = 0;
      }
      if (this.blinkProgress >= 0) {
        this.blinkProgress += dt * 7.2;
        blinkClose = Math.sin(Math.min(1, this.blinkProgress) * Math.PI);
        if (this.blinkProgress >= 1) {
          this.blinkProgress = -1;
          this.blinkTimer = 2.8 + Math.random() * 2.8;
        }
      }
    }

    // Drive all 9 facial morph target channels automatically on imported GLB rigs
    if (this.morphBindings.length > 0) {
      this.morphBindings.forEach((b) => {
        const infl = b.mesh.morphTargetInfluences!;
        let target = 0;
        if (b.kind === 'blink') target = blinkClose;
        else if (b.kind === 'blinkLeft') target = isPeeking ? 1 : blinkClose;
        else if (b.kind === 'blinkRight') target = isPeeking ? 0 : blinkClose;
        else if (b.kind === 'smile') target = isHappy ? 1 : 0;
        else if (b.kind === 'sad') target = this.mood === 'error' ? 1 : 0;
        else if (b.kind === 'curious') target = expression === 'curious' ? 0.85 : 0;
        else if (b.kind === 'surprised') target = expression === 'surprised' ? 0.9 : 0;
        else if (b.kind === 'focused') target = expression === 'focused' ? 0.75 : 0;
        else if (b.kind === 'sleepy') target = expression === 'sleepy' ? 0.85 : 0;
        infl[b.index] = THREE.MathUtils.damp(infl[b.index], target, 12, dt);
      });
    }

    // Imported GLB animation path: skeletal bones if rigged, subtle organic root choreography if static (e.g. Meshy AI bust)
    if (!this.rig) {
      if (!reducedMotion) {
        const lookWeight = isCovering ? 0.2 : 1;
        if (this.glbNeckBone) {
          this.glbNeckBone.bone.rotation.y += this.gazeX * 0.1 * lookWeight;
          this.glbNeckBone.bone.rotation.x += -this.gazeY * 0.05 * lookWeight;
        }
        if (this.glbHeadBone) {
          this.glbHeadBone.bone.rotation.y += this.gazeX * 0.2 * lookWeight;
          this.glbHeadBone.bone.rotation.x += -this.gazeY * 0.1 * lookWeight;
        }
        if (this.glbLeftEyeBone) {
          this.glbLeftEyeBone.bone.rotation.y += this.gazeX * 0.18 * lookWeight;
          this.glbLeftEyeBone.bone.rotation.x += -this.gazeY * 0.11 * lookWeight;
        }
        if (this.glbRightEyeBone) {
          this.glbRightEyeBone.bone.rotation.y += this.gazeX * 0.18 * lookWeight;
          this.glbRightEyeBone.bone.rotation.x += -this.gazeY * 0.11 * lookWeight;
        }

        const headYaw = this.glbHeadBone?.bone.rotation.y ?? 0;
        const headPitch = this.glbHeadBone?.bone.rotation.x ?? 0;
        const headVelY = dt > 0 ? (headYaw - this.prevHeadRotY) / dt : 0;
        const headVelX = dt > 0 ? (headPitch - this.prevHeadRotX) / dt : 0;
        this.prevHeadRotY = headYaw;
        this.prevHeadRotX = headPitch;

        this.glbHairBones.forEach((node, idx) => {
          const breezeZ = Math.sin(this.elapsed * 1.5 + node.phase) * 0.025;
          const breezeX = Math.cos(this.elapsed * 1.1 + node.phase * 0.7) * 0.018;
          const inertiaZ = THREE.MathUtils.clamp(-headVelY * 0.035, -0.14, 0.14);
          const inertiaX = THREE.MathUtils.clamp(-headVelX * 0.03, -0.12, 0.12);
          this.hairSpringsX[idx] = stepSpring(this.hairSpringsX[idx], breezeX + inertiaX, dt);
          this.hairSpringsZ[idx] = stepSpring(this.hairSpringsZ[idx], breezeZ + inertiaZ, dt);
          node.bone.rotation.x += this.hairSpringsX[idx].value;
          node.bone.rotation.z += this.hairSpringsZ[idx].value;
        });

        // Subtle living motion for unrigged/static GLB sculpts (or clips lacking breathing/look-at)
        const needsRootBreathing = !this.hasGlbClips || !this.glbHeadBone;
        if (needsRootBreathing) {
          const breath = Math.sin(this.elapsed * 2.1);
          const sway = Math.sin(this.elapsed * 1.15);
          let targetRotX = -this.gazeY * 0.14;
          let targetRotZ = sway * 0.022 - this.gazeX * 0.04;
          let targetY = this.glbBaseY + breath * 0.028;
          let targetZ = 0;
          let targetScaleY = 1 + breath * 0.016;

          if (isCovering) {
            targetRotX = 0.09;
            targetRotZ = -0.05;
            targetZ = -0.1;
          } else if (isPeeking) {
            targetRotX = -0.05;
            targetRotZ = 0.085;
            targetZ = 0.08;
          } else if (this.mood === 'curious' || this.mood === 'loading') {
            targetRotZ = 0.065 + sway * 0.015;
            targetZ = 0.05;
          } else if (this.mood === 'error') {
            const shakeDecay = Math.exp(-this.moodElapsed * 2.4);
            targetRotZ = Math.sin(this.moodElapsed * 18) * 0.09 * shakeDecay;
            targetRotX = 0.06;
          } else if (isHappy) {
            targetY += Math.abs(Math.sin(this.elapsed * 4.4)) * 0.06;
            targetScaleY = 1 + Math.sin(this.elapsed * 4.4) * 0.025;
          }

          this.glbMotionRoot.position.y = THREE.MathUtils.damp(this.glbMotionRoot.position.y, targetY, 6, dt);
          this.glbMotionRoot.position.z = THREE.MathUtils.damp(this.glbMotionRoot.position.z, targetZ, 6, dt);
          this.glbMotionRoot.scale.y = THREE.MathUtils.damp(this.glbMotionRoot.scale.y, targetScaleY, 7, dt);
          this.glbMotionRoot.rotation.x = THREE.MathUtils.damp(this.glbMotionRoot.rotation.x, targetRotX, 5.5, dt);
          this.glbMotionRoot.rotation.z = THREE.MathUtils.damp(this.glbMotionRoot.rotation.z, targetRotZ, 5.5, dt);
        }
      }
      return;
    }

    // Additive procedural head tracking layered smoothly over AnimationMixer
    if (!reducedMotion) {
      const lookWeight = isCovering ? 0.2 : 1;
      this.rig.headPivot.rotation.y += this.gazeX * 0.24 * lookWeight;
      this.rig.headPivot.rotation.x += -this.gazeY * 0.13 * lookWeight;
    }

    // Spring-physics secondary motion for layered hair strands & tips!
    const headVelY = dt > 0 ? (this.rig.headPivot.rotation.y - this.prevHeadRotY) / dt : 0;
    const headVelX = dt > 0 ? (this.rig.headPivot.rotation.x - this.prevHeadRotX) / dt : 0;
    this.prevHeadRotY = this.rig.headPivot.rotation.y;
    this.prevHeadRotX = this.rig.headPivot.rotation.x;

    this.rig.hairSpringNodes.forEach((node, idx) => {
      if (reducedMotion) {
        node.pivot.rotation.set(node.restRotX, 0, node.restRotZ);
        return;
      }
      const breezeZ = Math.sin(this.elapsed * 1.6 + node.phase) * 0.032 * node.swayFactor;
      const breezeX = Math.cos(this.elapsed * 1.2 + node.phase * 0.8) * 0.022 * node.swayFactor;
      const inertiaZ = THREE.MathUtils.clamp(-headVelY * 0.045 * node.swayFactor, -0.18, 0.18);
      const inertiaX = THREE.MathUtils.clamp(-headVelX * 0.04 * node.swayFactor, -0.14, 0.14);

      this.hairSpringsX[idx] = stepSpring(this.hairSpringsX[idx], breezeX + inertiaX, dt);
      this.hairSpringsZ[idx] = stepSpring(this.hairSpringsZ[idx], breezeZ + inertiaZ, dt);

      node.pivot.rotation.x = node.restRotX + this.hairSpringsX[idx].value;
      node.pivot.rotation.z = node.restRotZ + this.hairSpringsZ[idx].value;
    });

    // Right arm playful peek override when user toggles Show Password
    if (isPeeking) {
      this.rig.leftArmPivot.quaternion.slerp(PEEK_LEFT_QUAT, 1 - Math.exp(-10 * dt));
      this.rig.rightArmPivot.quaternion.slerp(PEEK_RIGHT_QUAT, 1 - Math.exp(-10 * dt));
    }

    // Eye iris gaze tracking
    const irisX = this.gazeX * 0.026;
    const irisY = this.gazeY * 0.014;
    this.rig.leftEyePivot.position.x = irisX;
    this.rig.leftEyePivot.position.y = -0.006 + irisY;
    this.rig.rightEyePivot.position.x = irisX;
    this.rig.rightEyePivot.position.y = -0.006 + irisY;

    // Soft skin-toned eyelid cover descends smoothly while the curved lash arc glides down!
    const leftClose = isPeeking ? 1 : blinkClose;
    const rightClose = isPeeking ? 0 : blinkClose;

    const applyLid = (lash: THREE.Mesh, cover: THREE.Mesh, close: number) => {
      const targetCoverScaleY = 0.02 + close * 0.98;
      const targetCoverY = 0.078 - close * 0.078;
      cover.scale.y = THREE.MathUtils.damp(cover.scale.y, targetCoverScaleY, 18, dt);
      cover.position.y = THREE.MathUtils.damp(cover.position.y, targetCoverY, 18, dt);
      cover.visible = cover.scale.y > 0.04;

      const targetLashY = 0.004 - close * 0.074;
      lash.position.y = THREE.MathUtils.damp(lash.position.y, targetLashY, 18, dt);
    };

    applyLid(this.rig.leftEyelid, this.rig.leftEyelidCover, leftClose);
    applyLid(this.rig.rightEyelid, this.rig.rightEyelidCover, rightClose);

    // Expressive eyebrow choreography per facial emotion
    let browLift = 0;
    let browTilt = 0.09; // relaxed subtle slant
    if (expression === 'happy') {
      browLift = 0.02;
      browTilt = 0.04;
    } else if (expression === 'curious') {
      browLift = 0.018;
      browTilt = -0.04;
    } else if (expression === 'sad') {
      browLift = -0.01;
      browTilt = -0.18;
    } else if (expression === 'embarrassed') {
      browLift = 0.008;
      browTilt = -0.14;
    } else if (expression === 'focused') {
      browLift = -0.006;
      browTilt = 0.14;
    }

    this.rig.leftBrow.position.y = THREE.MathUtils.damp(this.rig.leftBrow.position.y, 0.122 + browLift, 10, dt);
    this.rig.rightBrow.position.y = THREE.MathUtils.damp(this.rig.rightBrow.position.y, 0.122 + browLift, 10, dt);
    this.rig.leftBrow.rotation.z = THREE.MathUtils.damp(this.rig.leftBrow.rotation.z, Math.PI / 2 + browTilt, 10, dt);
    this.rig.rightBrow.rotation.z = THREE.MathUtils.damp(this.rig.rightBrow.rotation.z, Math.PI / 2 - browTilt, 10, dt);

    // Mouth flips smoothly into joyful smile on success/welcome
    const targetMouthRotZ = isHappy ? Math.PI : 0;
    const targetMouthY = isHappy ? 0.252 : 0.244;
    this.rig.mouthMesh.rotation.z = THREE.MathUtils.damp(this.rig.mouthMesh.rotation.z, targetMouthRotZ, 10, dt);
    this.rig.mouthMesh.position.y = THREE.MathUtils.damp(this.rig.mouthMesh.position.y, targetMouthY, 10, dt);

    // Cheek blush intensity
    const targetBlushOpacity = isHappy ? 0.65 : isCovering ? 0.58 : isPeeking ? 0.35 : 0.18;
    this.rig.blushGroup.children.forEach((child) => {
      const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.damp(mat.opacity, targetBlushOpacity, 6, dt);
    });

    // Sparkles on happy/welcome
    this.rig.sparkleGroup.visible = isHappy;
    if (isHappy && !reducedMotion) {
      this.rig.sparkleGroup.children.forEach((star, i) => {
        star.rotation.z = this.elapsed * (1.5 + i * 0.4);
        const pop = Math.min(1, this.moodElapsed * 4);
        const s = pop * (0.85 + Math.sin(this.elapsed * 4 + i * 1.3) * 0.18);
        star.scale.setScalar(s);
      });
    }

    // Error frustration mark
    this.rig.errorMarkGroup.visible = this.mood === 'error';
    if (this.mood === 'error') {
      const pulse = 0.85 + Math.sin(this.moodElapsed * 12) * 0.12;
      this.rig.errorMarkGroup.scale.setScalar(reducedMotion ? 1 : pulse);
    }
  }

  public dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
