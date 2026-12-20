import * as THREE from 'three';
import { createChibiMaterialSet } from './chibiMaterials';
import { buildCharacterClothing } from './CharacterClothing';
import { buildCharacterEyes } from './CharacterEyes';
import { buildCharacterFace } from './CharacterFace';
import { buildCharacterHair } from './CharacterHair';
import type { ChibiRigRefs } from './types';

function makeFourPointStar(size: number, material: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  const outer = size;
  const inner = size * 0.28;
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / 4;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: size * 0.22,
    bevelEnabled: true,
    bevelThickness: size * 0.06,
    bevelSize: size * 0.05,
    bevelSegments: 2,
  });
  geom.center();
  return new THREE.Mesh(geom, material);
}

/** Computes exact quaternion rotating local arm bone (0, -1, 0) to point along dir. */
export function armDirQuat(x: number, y: number, z: number): THREE.Quaternion {
  const dir = new THREE.Vector3(x, y, z).normalize();
  return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
}

function quatArr(q: THREE.Quaternion): number[] {
  return [q.x, q.y, q.z, q.w];
}

function qFrom(x: number, y: number, z: number): number[] {
  return quatArr(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)));
}

function buildChibiAnimationClips(): THREE.AnimationClip[] {
  // 1. Idle — relaxed breathing, soft floating, gentle weight sway
  const idleClip = new THREE.AnimationClip('Idle', 3.4, [
    new THREE.VectorKeyframeTrack('bodyPivot.position', [0, 1.7, 3.4], [
      0, 0.36, 0,
      0, 0.42, 0,
      0, 0.36, 0,
    ]),
    new THREE.VectorKeyframeTrack('torsoGroup.scale', [0, 1.7, 3.4], [
      1, 1, 1,
      1.014, 1.026, 1.014,
      1, 1, 1,
    ]),
    new THREE.QuaternionKeyframeTrack('headPivot.quaternion', [0, 1.7, 3.4], [
      ...qFrom(0, 0, -0.022),
      ...qFrom(0.028, 0.02, 0.024),
      ...qFrom(0, 0, -0.022),
    ]),
    new THREE.QuaternionKeyframeTrack('leftArmPivot.quaternion', [0, 1.7, 3.4], [
      ...quatArr(armDirQuat(-0.24, -0.96, 0.06)),
      ...quatArr(armDirQuat(-0.3, -0.94, 0.08)),
      ...quatArr(armDirQuat(-0.24, -0.96, 0.06)),
    ]),
    new THREE.QuaternionKeyframeTrack('rightArmPivot.quaternion', [0, 1.7, 3.4], [
      ...quatArr(armDirQuat(0.24, -0.96, 0.06)),
      ...quatArr(armDirQuat(0.3, -0.94, 0.08)),
      ...quatArr(armDirQuat(0.24, -0.96, 0.06)),
    ]),
    new THREE.QuaternionKeyframeTrack('leftLegPivot.quaternion', [0, 1.7, 3.4], [
      ...qFrom(-0.04, 0, -0.03),
      ...qFrom(0.05, 0, -0.04),
      ...qFrom(-0.04, 0, -0.03),
    ]),
    new THREE.QuaternionKeyframeTrack('rightLegPivot.quaternion', [0, 1.7, 3.4], [
      ...qFrom(0.04, 0, 0.03),
      ...qFrom(-0.05, 0, 0.04),
      ...qFrom(0.04, 0, 0.03),
    ]),
  ]);

  // 2. Curious — attentive tilt & lean forward toward form
  const curiousClip = new THREE.AnimationClip('Curious', 2.4, [
    new THREE.VectorKeyframeTrack('bodyPivot.position', [0, 1.2, 2.4], [
      0, 0.38, 0.08,
      0, 0.43, 0.12,
      0, 0.38, 0.08,
    ]),
    new THREE.QuaternionKeyframeTrack('headPivot.quaternion', [0, 1.2, 2.4], [
      ...qFrom(0.03, 0.08, 0.12),
      ...qFrom(0.01, 0.04, 0.15),
      ...qFrom(0.03, 0.08, 0.12),
    ]),
    new THREE.QuaternionKeyframeTrack('leftArmPivot.quaternion', [0, 1.2, 2.4], [
      ...quatArr(armDirQuat(-0.18, -0.82, 0.54)),
      ...quatArr(armDirQuat(-0.2, -0.76, 0.62)),
      ...quatArr(armDirQuat(-0.18, -0.82, 0.54)),
    ]),
    new THREE.QuaternionKeyframeTrack('rightArmPivot.quaternion', [0, 1.2, 2.4], [
      ...quatArr(armDirQuat(0.32, -0.9, 0.24)),
      ...quatArr(armDirQuat(0.36, -0.88, 0.28)),
      ...quatArr(armDirQuat(0.32, -0.9, 0.24)),
    ]),
  ]);

  // 3. CoverEyes — raises BOTH articulated hands gracefully up over eyes
  const coverClip = new THREE.AnimationClip('CoverEyes', 1.6, [
    new THREE.VectorKeyframeTrack('bodyPivot.position', [0, 0.8, 1.6], [
      0, 0.35, -0.04,
      0, 0.38, -0.05,
      0, 0.35, -0.04,
    ]),
    new THREE.QuaternionKeyframeTrack('headPivot.quaternion', [0, 0.8, 1.6], [
      ...qFrom(0.1, 0, -0.02),
      ...qFrom(0.12, 0, 0.02),
      ...qFrom(0.1, 0, -0.02),
    ]),
    new THREE.QuaternionKeyframeTrack('leftArmPivot.quaternion', [0, 0.8, 1.6], [
      ...quatArr(armDirQuat(0.14, 0.72, 0.68)),
      ...quatArr(armDirQuat(0.16, 0.75, 0.64)),
      ...quatArr(armDirQuat(0.14, 0.72, 0.68)),
    ]),
    new THREE.QuaternionKeyframeTrack('rightArmPivot.quaternion', [0, 0.8, 1.6], [
      ...quatArr(armDirQuat(-0.14, 0.72, 0.68)),
      ...quatArr(armDirQuat(-0.16, 0.75, 0.64)),
      ...quatArr(armDirQuat(-0.14, 0.72, 0.68)),
    ]),
  ]);

  // 4. Thinking — hand gently near chin while verifying session
  const thinkingClip = new THREE.AnimationClip('Thinking', 2.2, [
    new THREE.VectorKeyframeTrack('bodyPivot.position', [0, 1.1, 2.2], [
      0, 0.37, 0.02,
      0, 0.41, 0.04,
      0, 0.37, 0.02,
    ]),
    new THREE.QuaternionKeyframeTrack('headPivot.quaternion', [0, 1.1, 2.2], [
      ...qFrom(-0.04, -0.08, -0.09),
      ...qFrom(-0.02, -0.04, -0.12),
      ...qFrom(-0.04, -0.08, -0.09),
    ]),
    new THREE.QuaternionKeyframeTrack('rightArmPivot.quaternion', [0, 1.1, 2.2], [
      ...quatArr(armDirQuat(-0.22, 0.36, 0.9)),
      ...quatArr(armDirQuat(-0.24, 0.4, 0.88)),
      ...quatArr(armDirQuat(-0.22, 0.36, 0.9)),
    ]),
    new THREE.QuaternionKeyframeTrack('leftArmPivot.quaternion', [0, 1.1, 2.2], [
      ...quatArr(armDirQuat(-0.26, -0.95, 0.08)),
      ...quatArr(armDirQuat(-0.3, -0.94, 0.08)),
      ...quatArr(armDirQuat(-0.26, -0.95, 0.08)),
    ]),
  ]);

  // 5. Wave — friendly greeting wave (Dashboard welcome!)
  const waveClip = new THREE.AnimationClip('Wave', 1.8, [
    new THREE.VectorKeyframeTrack('bodyPivot.position', [0, 0.9, 1.8], [
      0, 0.38, 0.04,
      0, 0.44, 0.08,
      0, 0.38, 0.04,
    ]),
    new THREE.QuaternionKeyframeTrack('headPivot.quaternion', [0, 0.9, 1.8], [
      ...qFrom(-0.03, 0.04, 0.06),
      ...qFrom(-0.05, 0.06, 0.08),
      ...qFrom(-0.03, 0.04, 0.06),
    ]),
    new THREE.QuaternionKeyframeTrack('rightArmPivot.quaternion', [0, 0.45, 0.9, 1.35, 1.8], [
      ...quatArr(armDirQuat(0.76, 0.56, 0.32)),
      ...quatArr(armDirQuat(0.56, 0.78, 0.28)),
      ...quatArr(armDirQuat(0.84, 0.46, 0.28)),
      ...quatArr(armDirQuat(0.56, 0.78, 0.28)),
      ...quatArr(armDirQuat(0.76, 0.56, 0.32)),
    ]),
    new THREE.QuaternionKeyframeTrack('leftArmPivot.quaternion', [0, 0.9, 1.8], [
      ...quatArr(armDirQuat(-0.26, -0.95, 0.08)),
      ...quatArr(armDirQuat(-0.32, -0.94, 0.1)),
      ...quatArr(armDirQuat(-0.26, -0.95, 0.08)),
    ]),
  ]);

  // 6. Happy — joyful double bounce hop & arms lift
  const happyClip = new THREE.AnimationClip('Happy', 1.2, [
    new THREE.VectorKeyframeTrack('bodyPivot.position', [0, 0.3, 0.6, 0.9, 1.2], [
      0, 0.36, 0,
      0, 0.58, 0.14,
      0, 0.36, 0.08,
      0, 0.5, 0.12,
      0, 0.36, 0,
    ]),
    new THREE.QuaternionKeyframeTrack('headPivot.quaternion', [0, 0.3, 0.6, 0.9, 1.2], [
      ...qFrom(-0.04, 0, 0),
      ...qFrom(-0.08, 0, 0.09),
      ...qFrom(0, 0, -0.08),
      ...qFrom(-0.06, 0, 0.06),
      ...qFrom(-0.04, 0, 0),
    ]),
    new THREE.QuaternionKeyframeTrack('leftArmPivot.quaternion', [0, 0.3, 0.6, 0.9, 1.2], [
      ...quatArr(armDirQuat(-0.82, 0.42, 0.35)),
      ...quatArr(armDirQuat(-0.74, 0.65, 0.25)),
      ...quatArr(armDirQuat(-0.86, 0.32, 0.35)),
      ...quatArr(armDirQuat(-0.72, 0.64, 0.25)),
      ...quatArr(armDirQuat(-0.82, 0.42, 0.35)),
    ]),
    new THREE.QuaternionKeyframeTrack('rightArmPivot.quaternion', [0, 0.3, 0.6, 0.9, 1.2], [
      ...quatArr(armDirQuat(0.82, 0.42, 0.35)),
      ...quatArr(armDirQuat(0.74, 0.65, 0.25)),
      ...quatArr(armDirQuat(0.86, 0.32, 0.35)),
      ...quatArr(armDirQuat(0.72, 0.64, 0.25)),
      ...quatArr(armDirQuat(0.82, 0.42, 0.35)),
    ]),
  ]);

  // 7. Sad — disappointed head shake & subtle slump
  const sadClip = new THREE.AnimationClip('Sad', 1.4, [
    new THREE.VectorKeyframeTrack('bodyPivot.position', [0, 0.35, 0.7, 1.05, 1.4], [
      0, 0.33, -0.04,
      -0.06, 0.31, -0.05,
      0.06, 0.31, -0.05,
      -0.03, 0.32, -0.04,
      0, 0.33, -0.04,
    ]),
    new THREE.QuaternionKeyframeTrack('headPivot.quaternion', [0, 0.35, 0.7, 1.05, 1.4], [
      ...qFrom(0.14, 0, 0),
      ...qFrom(0.16, -0.15, -0.05),
      ...qFrom(0.16, 0.15, 0.05),
      ...qFrom(0.15, -0.07, -0.02),
      ...qFrom(0.14, 0, 0),
    ]),
    new THREE.QuaternionKeyframeTrack('leftArmPivot.quaternion', [0, 0.7, 1.4], [
      ...quatArr(armDirQuat(-0.18, -0.98, 0.02)),
      ...quatArr(armDirQuat(-0.15, -0.98, 0.02)),
      ...quatArr(armDirQuat(-0.18, -0.98, 0.02)),
    ]),
    new THREE.QuaternionKeyframeTrack('rightArmPivot.quaternion', [0, 0.7, 1.4], [
      ...quatArr(armDirQuat(0.18, -0.98, 0.02)),
      ...quatArr(armDirQuat(0.15, -0.98, 0.02)),
      ...quatArr(armDirQuat(0.18, -0.98, 0.02)),
    ]),
  ]);

  // 8. Sitting — relaxed seated leg bend pose clip
  const sittingClip = new THREE.AnimationClip('Sitting', 3.0, [
    new THREE.VectorKeyframeTrack('bodyPivot.position', [0, 1.5, 3.0], [
      0, 0.24, 0,
      0, 0.28, 0,
      0, 0.24, 0,
    ]),
    new THREE.QuaternionKeyframeTrack('leftLegPivot.quaternion', [0, 1.5, 3.0], [
      ...qFrom(-1.2, 0, -0.08),
      ...qFrom(-1.12, 0, -0.1),
      ...qFrom(-1.2, 0, -0.08),
    ]),
    new THREE.QuaternionKeyframeTrack('rightLegPivot.quaternion', [0, 1.5, 3.0], [
      ...qFrom(-1.2, 0, 0.08),
      ...qFrom(-1.28, 0, 0.1),
      ...qFrom(-1.2, 0, 0.08),
    ]),
  ]);

  return [idleClip, curiousClip, coverClip, thinkingClip, waveClip, happyClip, sadClip, sittingClip];
}

export function buildProceduralChibi(maxAnisotropy: number): ChibiRigRefs {
  const mats = createChibiMaterialSet(maxAnisotropy);
  const disposables: THREE.BufferGeometry[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const addOutline = (source: THREE.Mesh, scale = 1.03): THREE.Mesh => {
    const hull = new THREE.Mesh(source.geometry, mats.outline);
    hull.scale.setScalar(scale);
    hull.castShadow = false;
    hull.receiveShadow = false;
    source.add(hull);
    return hull;
  };

  const root = new THREE.Group();
  root.name = 'chibiRoot';

  const shadowPlane = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(1.9, 1.9)),
    mats.shadowPlane,
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'bodyPivot';
  bodyPivot.position.set(0, 0.36, 0);
  root.add(bodyPivot);

  // Modular Clothing + Full Body Limbs + Articulated 4-Finger Hands
  const clothing = buildCharacterClothing(mats, trackGeom, addOutline);
  bodyPivot.add(clothing.hipsMesh, clothing.leftLegPivot, clothing.rightLegPivot, clothing.torsoGroup);

  // Head Pivot
  const headPivot = new THREE.Group();
  headPivot.name = 'headPivot';
  headPivot.position.set(0, 0.74, 0);
  bodyPivot.add(headPivot);

  // Modular Vertex-Sculpted Face + TubeGeometry Mouth + Ears
  const face = buildCharacterFace(mats, trackGeom, addOutline);
  headPivot.add(face.group);

  // Modular Layered Anime Eyes + Cornea Gloss + Catchlights + Lash Wings
  const eyes = buildCharacterEyes(mats, trackGeom);
  headPivot.add(eyes.group);

  // Modular Sculpted Crown-Fan Layered Hair + Spring Physics Secondary Locks
  const hair = buildCharacterHair(mats, trackGeom, addOutline);
  headPivot.add(hair.group);

  // Reactive 3D Sparkles (visible on Happy / Success / Welcome)
  const sparkleGroup = new THREE.Group();
  sparkleGroup.visible = false;
  const star1 = makeFourPointStar(0.11, mats.sparkleLavender);
  star1.position.set(-0.78, 0.88, 0.22);
  const star2 = makeFourPointStar(0.13, mats.sparkleGold);
  star2.position.set(0.8, 0.92, 0.18);
  const star3 = makeFourPointStar(0.08, mats.sparkleLavender);
  star3.position.set(0.62, 1.2, 0.26);
  [star1, star2, star3].forEach((s) => {
    trackGeom(s.geometry);
    sparkleGroup.add(s);
  });
  headPivot.add(sparkleGroup);

  // Reactive Comic Error Mark (4 red arcs clearly outside right temple)
  const errorMarkGroup = new THREE.Group();
  errorMarkGroup.visible = false;
  errorMarkGroup.position.set(0.60, 0.92, 0.56);
  for (let i = 0; i < 4; i++) {
    const arc = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(0.068, 0.017, 6, 12, Math.PI * 0.58)),
      mats.errorRed,
    );
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    arc.position.set(Math.cos(angle) * 0.082, Math.sin(angle) * 0.082, 0);
    arc.rotation.z = angle + Math.PI * 0.72;
    errorMarkGroup.add(arc);
  }
  headPivot.add(errorMarkGroup);

  const clips = buildChibiAnimationClips();

  return {
    root,
    bodyPivot,
    torsoGroup: clothing.torsoGroup,
    headPivot,
    hairGroup: hair.group,
    hairSpringNodes: hair.springNodes,
    leftArmPivot: clothing.leftArmPivot,
    rightArmPivot: clothing.rightArmPivot,
    leftLegPivot: clothing.leftLegPivot,
    rightLegPivot: clothing.rightLegPivot,
    leftEyePivot: eyes.leftIrisPivot,
    rightEyePivot: eyes.rightIrisPivot,
    leftEyelid: eyes.leftEyelid,
    rightEyelid: eyes.rightEyelid,
    leftEyelidCover: eyes.leftEyelidCover,
    rightEyelidCover: eyes.rightEyelidCover,
    leftBrow: eyes.leftBrow,
    rightBrow: eyes.rightBrow,
    mouthMesh: face.mouthMesh,
    blushGroup: face.blushGroup,
    errorMarkGroup,
    sparkleGroup,
    clips,
    dispose: () => {
      disposables.forEach((g) => g.dispose());
      mats.dispose();
    },
  };
}
