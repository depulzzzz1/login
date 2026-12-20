import * as THREE from 'three';
import type { ChibiMaterialSet } from './chibiMaterials';
import type { HairStrandSpringNode } from './types';

/**
 * Generates a curved, flat-oval tapered anime hair lock along a 3D CatmullRomCurve3.
 * Uses a stable reference frame (avoiding Frenet twisting on inflection points) and
 * strict outward CCW winding so FrontSide shows luminous white-lavender hair
 * while BackSide draws a delicate warm-plum illustration outline.
 */
function makeSculptedHairLock(params: {
  points: [number, number, number][];
  widthBase: number;
  depthBase: number;
  widthTip?: number;
  tubularSegments?: number;
  radialSegments?: number;
  material: THREE.Material;
  outlineMaterial: THREE.Material;
  outlineScale?: number;
  flatAxis?: THREE.Vector3;
}): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    params.points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  const tSegs = params.tubularSegments ?? 14;
  const rSegs = params.radialSegments ?? 8;
  const tipScale = params.widthTip ?? 0.08;
  const refAxis = (params.flatAxis ?? new THREE.Vector3(0, 0, 1)).clone().normalize();

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tSegs; i++) {
    const t = i / tSegs;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();

    // Build stable orthonormal basis so wide ribbon face stays aligned cleanly
    let sideVec = new THREE.Vector3().crossVectors(refAxis, tangent);
    if (sideVec.lengthSq() < 1e-4) {
      sideVec = new THREE.Vector3().crossVectors(new THREE.Vector3(1, 0, 0), tangent);
    }
    sideVec.normalize();
    const depthVec = new THREE.Vector3().crossVectors(tangent, sideVec).normalize();

    const arch = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI * 0.92);
    const widthProfile = THREE.MathUtils.clamp(
      (1 - Math.pow(t, 1.45)) * (0.76 + arch * 0.44) + tipScale * t,
      tipScale,
      1.18,
    );
    const w = params.widthBase * widthProfile;
    const d = params.depthBase * widthProfile;

    for (let j = 0; j <= rSegs; j++) {
      const u = j / rSegs;
      const theta = u * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      positions.push(
        pt.x + (depthVec.x * cos * d + sideVec.x * sin * w),
        pt.y + (depthVec.y * cos * d + sideVec.y * sin * w),
        pt.z + (depthVec.z * cos * d + sideVec.z * sin * w),
      );
      uvs.push(u, t);
    }
  }

  const row = rSegs + 1;
  for (let i = 0; i < tSegs; i++) {
    for (let j = 0; j < rSegs; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      // Outward CCW winding: (b-a) x (d-a) = tangent x sideVec = +depthVec
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, params.material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const hull = new THREE.Mesh(geom, params.outlineMaterial);
  hull.scale.setScalar(params.outlineScale ?? 1.022);
  mesh.add(hull);

  return mesh;
}

export function buildCharacterHair(
  mats: ChibiMaterialSet,
  trackGeom: <T extends THREE.BufferGeometry>(g: T) => T,
  addOutline: (mesh: THREE.Mesh, scale?: number) => THREE.Mesh,
): { group: THREE.Group; springNodes: HairStrandSpringNode[] } {
  const group = new THREE.Group();
  group.name = 'characterHair';
  const springNodes: HairStrandSpringNode[] = [];

  // Cozy wide inner crown base — white-lavender top so no dark helmet patch shows between locks
  const innerCore = new THREE.Mesh(
    trackGeom(new THREE.SphereGeometry(0.555, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    mats.hair,
  );
  innerCore.scale.set(1.13, 0.9, 1.02);
  innerCore.position.set(0, 0.48, -0.06);
  innerCore.castShadow = true;
  addOutline(innerCore, 1.02);
  group.add(innerCore);

  // Full layered back hair volume (strictly rear hemisphere behind ears — zero cheek/jaw bleed!)
  const backShell = new THREE.Mesh(
    trackGeom(
      new THREE.SphereGeometry(0.555, 28, 22, Math.PI * 0.45, Math.PI * 1.1, Math.PI * 0.14, Math.PI * 0.6),
    ),
    mats.hairShadow,
  );
  backShell.scale.set(0.98, 0.92, 1.02);
  backShell.position.set(0, 0.45, -0.22);
  backShell.rotation.y = Math.PI * 0.5;
  addOutline(backShell, 1.02);
  group.add(backShell);

  // Signature heart-shaped lavender center part nestled cleanly above the brow shade
  for (const side of [-1, 1] as const) {
    const partLobe = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(0.105, 18, 14)),
      mats.hairInnerPart,
    );
    partLobe.scale.set(0.8, 1.06, 0.36);
    partLobe.position.set(side * 0.056, 0.72, 0.435);
    partLobe.rotation.z = side * 0.26;
    group.add(partLobe);
  }

  const addStrand = (
    origin: [number, number, number],
    points: [number, number, number][],
    widthBase: number,
    depthBase: number,
    swayFactor: number,
    phase: number,
    mat: THREE.Material,
    outlineScale = 1.022,
    flatAxis?: THREE.Vector3,
    widthTip = 0.08,
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(origin[0], origin[1], origin[2]);
    const lock = makeSculptedHairLock({
      points,
      widthBase,
      depthBase,
      widthTip,
      material: mat,
      outlineMaterial: mats.outline,
      outlineScale,
      flatAxis,
    });
    trackGeom(lock.geometry);
    pivot.add(lock);
    group.add(pivot);

    if (swayFactor > 0) {
      springNodes.push({
        pivot,
        restRotX: 0,
        restRotZ: 0,
        swayFactor,
        phase,
      });
    }
  };

  // --- Layer 1: Low, Wide, Fluffy Layered Crown Hair (gentle M-part, zero bunny-ear spikes!) ---
  for (const side of [-1, 1] as const) {
    // Front fluffy crown wave arching softly out & down around upper skull
    addStrand(
      [side * 0.04, 0.88, 0.20],
      [
        [0, 0, 0],
        [side * 0.20, 0.085, 0.14],
        [side * 0.44, 0.015, 0.14],
        [side * 0.62, -0.22, 0.06],
        [side * 0.65, -0.44, -0.02],
      ],
      0.165,
      0.098,
      0.12,
      side > 0 ? 0.2 : 1.4,
      mats.hair,
      1.018,
      new THREE.Vector3(0, 0.35, 1),
      0.14,
    );

    // Mid wide crown pillow filling the top silhouette seamlessly
    addStrand(
      [side * 0.05, 0.90, -0.02],
      [
        [0, 0, 0],
        [side * 0.26, 0.075, -0.02],
        [side * 0.52, -0.06, -0.08],
        [side * 0.67, -0.34, -0.14],
      ],
      0.185,
      0.105,
      0.12,
      side > 0 ? 0.8 : 2.1,
      mats.hair,
      1.018,
      new THREE.Vector3(0, 0.55, 1),
      0.15,
    );

    // Rear crown fullness blending directly into the back bob
    addStrand(
      [side * 0.05, 0.88, -0.24],
      [
        [0, 0, 0],
        [side * 0.26, 0.04, -0.14],
        [side * 0.50, -0.16, -0.22],
        [side * 0.59, -0.44, -0.25],
      ],
      0.17,
      0.095,
      0.18,
      side > 0 ? 1.5 : 3.0,
      mats.hairShadow,
      1.018,
      new THREE.Vector3(0, 0.4, 1),
      0.14,
    );
  }

  // --- Layer 2: Broad Curtain Bangs & Cheek-Framing Bob (matching the reference silhouette!) ---
  for (const side of [-1, 1] as const) {
    const asym = side > 0 ? 0.025 : -0.015;

    // Main swept front curtain bang draping closely beside the brow shade (keeps eyes clear!)
    addStrand(
      [side * 0.085, 0.84, 0.36],
      [
        [0, 0, 0],
        [side * 0.14, -0.08, 0.16],
        [side * 0.22, -0.25, 0.20],
        [side * (0.28 + asym), -0.44, 0.16],
      ],
      0.135,
      0.056,
      0.55,
      side > 0 ? 0.4 : 1.9,
      mats.hair,
      1.022,
      new THREE.Vector3(0, 0, 1),
      0.05,
    );

    // Fine asymmetric inner bang wisp dipping slightly near outer brow
    addStrand(
      [side * 0.16, 0.80, 0.40],
      [
        [0, 0, 0],
        [side * 0.09, -0.13, 0.13],
        [side * 0.12, -0.28, 0.135],
      ],
      0.068,
      0.032,
      0.85,
      side > 0 ? 1.2 : 2.8,
      mats.hair,
      1.024,
      new THREE.Vector3(0, 0, 1),
      0.03,
    );

    // Wide temple lock overlapping the side bang smoothly with zero air gap
    addStrand(
      [side * 0.26, 0.80, 0.26],
      [
        [0, 0, 0],
        [side * 0.19, -0.11, 0.15],
        [side * 0.28, -0.32, 0.14],
        [side * 0.24, -0.54, 0.06],
      ],
      0.148,
      0.068,
      0.75,
      side > 0 ? 0.9 : 2.4,
      mats.hair,
      1.02,
      new THREE.Vector3(0, 0, 1),
      0.06,
    );

    // Cozy rounded cheek-hugging bob lock
    addStrand(
      [side * 0.42, 0.68, 0.08],
      [
        [0, 0, 0],
        [side * 0.16, -0.16, 0.12],
        [side * 0.20, -0.38, 0.13],
        [side * 0.09, -0.54, 0.10],
      ],
      0.145,
      0.068,
      0.95,
      side > 0 ? 2.1 : 0.6,
      mats.hair,
      1.02,
      new THREE.Vector3(0, 0, 1),
      0.07,
    );

    // Cute outward chibi side-flick spike right below the cheek lock
    addStrand(
      [side * 0.50, 0.48, -0.02],
      [
        [0, 0, 0],
        [side * 0.16, -0.12, 0.02],
        [side * 0.26, -0.20, -0.02],
        [side * 0.34, -0.17, -0.05],
      ],
      0.092,
      0.044,
      1.2,
      side > 0 ? 1.5 : 3.4,
      mats.hairShadow,
      1.024,
      new THREE.Vector3(0, 0, 1),
      0.03,
    );

    // Soft secondary lower cheek tuft
    addStrand(
      [side * 0.52, 0.38, -0.08],
      [
        [0, 0, 0],
        [side * 0.13, -0.14, -0.02],
        [side * 0.19, -0.26, -0.05],
      ],
      0.068,
      0.034,
      1.1,
      side > 0 ? 2.8 : 0.3,
      mats.hairShadow,
      1.024,
      new THREE.Vector3(0, 0, 1),
      0.03,
    );
  }

  // --- Layer 3: Full Layered Back Nape Hair Tufts ---
  for (let i = -3; i <= 3; i++) {
    const xOff = i * 0.16;
    const zCurve = -0.36 + Math.abs(i) * 0.045;
    addStrand(
      [xOff, 0.44, zCurve],
      [
        [0, 0, 0],
        [i * 0.04, -0.16, -0.11],
        [i * 0.07, -0.36, -0.18],
      ],
      0.115,
      0.052,
      0.7,
      i * 0.65 + 1.5,
      Math.abs(i) % 2 === 0 ? mats.hairShadow : mats.hair,
      1.02,
      new THREE.Vector3(0, 0, 1),
      0.05,
    );
  }

  return { group, springNodes };
}
