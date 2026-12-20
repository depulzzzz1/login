import * as THREE from 'three';
import type { ChibiMaterialSet } from './chibiMaterials';

export interface FacePartResult {
  headMesh: THREE.Mesh;
  mouthMesh: THREE.Mesh;
  blushGroup: GroupLike;
}

type GroupLike = THREE.Group;

/**
 * Deforms a high-res sphere into true stylized anime chibi head anatomy:
 * fuller soft cheeks, gently tapered jawline/chin, subtle nose mound, and soft flattened eye sockets.
 */
function sculptChibiHeadGeometry(): THREE.BufferGeometry {
  const geom = new THREE.SphereGeometry(0.54, 44, 36);
  const pos = geom.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Note: headMesh will be rotated y = -Math.PI/2 so local +X faces world +Z (the front face!)
    const frontFactor = THREE.MathUtils.clamp(x / 0.54, 0, 1);

    // Slightly wider forehead / soft rounded cheeks
    if (y < 0.06 && y > -0.34) {
      const cheekWeight = Math.sin(((y + 0.34) / 0.4) * Math.PI);
      const sideFactor = Math.abs(z) / 0.54;
      z *= 1 + cheekWeight * sideFactor * 0.075 * frontFactor;
    }

    // Gentle anime jaw & chin taper (eliminates balloon-ball look!)
    if (y < -0.14) {
      const jawT = THREE.MathUtils.clamp((-y - 0.14) / 0.4, 0, 1);
      z *= 1 - jawT * 0.14;
      x *= 1 - jawT * 0.06;
    }

    // Subtle sculpted anime nose bridge mound at front center
    const noseDist = Math.hypot(z / 0.06, (y + 0.12) / 0.065);
    if (frontFactor > 0.5 && noseDist < 1.0) {
      x += (1 - noseDist * noseDist) * 0.022;
    }

    // Soft flattening across the eye-socket plane so layered curved eyes rest naturally
    const eyeYDist = Math.abs(y + 0.025);
    if (frontFactor > 0.65 && eyeYDist < 0.14) {
      const flat = (1 - eyeYDist / 0.14) * 0.018;
      x -= flat;
    }

    pos.setXYZ(i, x, y, z);
  }

  geom.computeVertexNormals();
  return geom;
}

export function buildCharacterFace(
  mats: ChibiMaterialSet,
  trackGeom: <T extends THREE.BufferGeometry>(g: T) => T,
  addOutline: (mesh: THREE.Mesh, scale?: number) => THREE.Mesh,
): { group: THREE.Group; mouthMesh: THREE.Mesh; blushGroup: THREE.Group } {
  const group = new THREE.Group();
  group.name = 'characterFace';

  // Sculpted anime head anatomy
  const headMesh = new THREE.Mesh(trackGeom(sculptChibiHeadGeometry()), mats.skin);
  headMesh.scale.set(0.95, 0.92, 1.1);
  headMesh.position.set(0, 0.45, 0);
  headMesh.rotation.y = -Math.PI / 2;
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  addOutline(headMesh, 1.024);
  group.add(headMesh);

  // Sculpted anime ears tucked softly beneath side hair
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.112, 16, 12)), mats.skin);
    ear.scale.set(0.54, 0.94, 0.78);
    ear.position.set(side * 0.58, 0.39, -0.02);
    addOutline(ear, 1.045);
    group.add(ear);

    const earInner = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.064, 10, 10)), mats.earInner);
    earInner.scale.set(0.35, 0.68, 0.46);
    earInner.position.set(side * 0.596, 0.388, 0.015);
    group.add(earInner);
  }

  // Delicate subtle curved mouth line using CatmullRomCurve3 TubeGeometry (cool micro-pout -> smile flip!)
  const mouthCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.032, -0.006, -0.004),
    new THREE.Vector3(-0.014, 0.003, 0.003),
    new THREE.Vector3(0, 0.006, 0.005),
    new THREE.Vector3(0.014, 0.003, 0.003),
    new THREE.Vector3(0.032, -0.006, -0.004),
  ]);
  const mouthMesh = new THREE.Mesh(
    trackGeom(new THREE.TubeGeometry(mouthCurve, 14, 0.0058, 8, false)),
    mats.mouth,
  );
  mouthMesh.position.set(0, 0.244, 0.492);
  group.add(mouthMesh);

  // Reactive soft cheek blush glow ovals
  const blushGroup = new THREE.Group();
  for (const side of [-1, 1] as const) {
    const patch = new THREE.Mesh(trackGeom(new THREE.CircleGeometry(0.092, 18)), mats.blush);
    patch.position.set(side * 0.33, 0.285, 0.435);
    patch.rotation.y = side * 0.56;
    blushGroup.add(patch);
  }
  group.add(blushGroup);

  return { group, mouthMesh, blushGroup };
}
