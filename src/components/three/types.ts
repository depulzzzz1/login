import type { AnimationClip, Group, Mesh } from 'three';

export type CharacterMood =
  | 'idle'
  | 'watching'
  | 'curious'
  | 'password'
  | 'peek'
  | 'loading'
  | 'error'
  | 'success'
  | 'welcome';

export type FacialExpression =
  | 'relaxed'
  | 'focused'
  | 'curious'
  | 'happy'
  | 'sleepy'
  | 'surprised'
  | 'embarrassed'
  | 'sad';

export type CharacterSceneView = 'login' | 'register' | 'forgot-password' | 'dashboard';

export interface HairStrandSpringNode {
  pivot: Group;
  restRotX: number;
  restRotZ: number;
  swayFactor: number;
  phase: number;
}

export interface ChibiRigRefs {
  root: Group;
  bodyPivot: Group;
  torsoGroup: Group;
  headPivot: Group;
  hairGroup: Group;
  hairSpringNodes: HairStrandSpringNode[];
  leftArmPivot: Group;
  rightArmPivot: Group;
  leftLegPivot: Group;
  rightLegPivot: Group;
  leftEyePivot: Group;
  rightEyePivot: Group;
  leftEyelid: Mesh;
  rightEyelid: Mesh;
  leftEyelidCover: Mesh;
  rightEyelidCover: Mesh;
  leftBrow: Mesh;
  rightBrow: Mesh;
  mouthMesh: Mesh;
  blushGroup: Group;
  errorMarkGroup: Group;
  sparkleGroup: Group;
  clips: AnimationClip[];
  dispose: () => void;
}

export interface CameraTargetPreset {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  characterX: number;
  characterRotY: number;
}
