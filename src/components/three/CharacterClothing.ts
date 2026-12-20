import * as THREE from 'three';
import type { ChibiMaterialSet } from './chibiMaterials';

export interface ClothingBuildResult {
  torsoGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  hipsMesh: THREE.Mesh;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
}

/**
 * Sculpts subtle organic fabric drapery creases directly into the oversized knit sweater LatheGeometry
 * so it reads as soft weighted cloth rather than a smooth white bell.
 */
function buildDrapedSweaterGeometry(): THREE.BufferGeometry {
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.325, 0.015),
    new THREE.Vector2(0.375, 0.12),
    new THREE.Vector2(0.34, 0.34),
    new THREE.Vector2(0.305, 0.54),
    new THREE.Vector2(0.242, 0.65),
    new THREE.Vector2(0.145, 0.69),
    new THREE.Vector2(0.0, 0.69),
  ];
  const geom = new THREE.LatheGeometry(profile, 36);
  const pos = geom.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const radial = Math.hypot(x, z);
    if (radial > 0.08 && y > 0.05 && y < 0.62) {
      // Soft vertical hanging drapery folds concentrated around lower torso & sides
      const drapeWeight = Math.sin(((y - 0.05) / 0.57) * Math.PI);
      const fold =
        Math.sin(angle * 5 + y * 6) * 0.01 + Math.cos(angle * 3 - y * 4) * 0.008;
      const scale = 1 + (fold * drapeWeight) / Math.max(0.12, radial);
      pos.setXYZ(i, x * scale, y, z * scale);
    }
  }
  geom.computeVertexNormals();
  return geom;
}

export function buildCharacterClothing(
  mats: ChibiMaterialSet,
  trackGeom: <T extends THREE.BufferGeometry>(g: T) => T,
  addOutline: (mesh: THREE.Mesh, scale?: number) => THREE.Mesh,
): ClothingBuildResult {
  // --- Pelvis / Slate-Lavender Shorts ---
  const hipsMesh = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.288, 0.278, 0.16, 22)),
    mats.shorts,
  );
  hipsMesh.position.set(0, 0.01, 0);
  addOutline(hipsMesh, 1.038);

  // --- Articulated Legs + Ankle Socks + Layered Anime Sneakers ---
  const buildLeg = (side: -1 | 1, name: string): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(side * 0.14, -0.02, 0);

    const cuff = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.118, 0.126, 0.11, 18)),
      mats.shorts,
    );
    cuff.position.set(0, -0.04, 0);
    addOutline(cuff, 1.042);
    pivot.add(cuff);

    const leg = new THREE.Mesh(
      trackGeom(new THREE.CapsuleGeometry(0.072, 0.12, 8, 12)),
      mats.skin,
    );
    leg.position.set(0, -0.15, 0);
    addOutline(leg, 1.048);
    pivot.add(leg);

    const sock = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.078, 0.075, 0.078, 16)),
      mats.sweater,
    );
    sock.position.set(0, -0.23, 0);
    pivot.add(sock);

    // Layered anime sneaker upper + lavender midsole + toe cap + tongue + shoelace bars
    const shoeUpper = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(0.095, 18, 14)),
      mats.shoeUpper,
    );
    shoeUpper.scale.set(0.96, 0.65, 1.34);
    shoeUpper.position.set(0, -0.285, 0.042);
    addOutline(shoeUpper, 1.048);
    pivot.add(shoeUpper);

    const toeCap = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(0.072, 14, 10)),
      mats.shoeAccent,
    );
    toeCap.scale.set(1.04, 0.6, 0.9);
    toeCap.position.set(0, -0.295, 0.112);
    pivot.add(toeCap);

    const sole = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.09, 0.092, 0.032, 18)),
      mats.shoeSole,
    );
    sole.scale.set(0.98, 1, 1.32);
    sole.position.set(0, -0.328, 0.042);
    pivot.add(sole);

    // Crisp subtle shoelace bars across top vamp
    for (let l = 0; l < 2; l++) {
      const lace = new THREE.Mesh(
        trackGeom(new THREE.CapsuleGeometry(0.008, 0.064, 4, 6)),
        mats.shoeSole,
      );
      lace.rotation.z = Math.PI / 2;
      lace.position.set(0, -0.238 + l * 0.012, 0.08 - l * 0.028);
      pivot.add(lace);
    }

    return pivot;
  };

  const leftLegPivot = buildLeg(-1, 'leftLegPivot');
  const rightLegPivot = buildLeg(1, 'rightLegPivot');

  // --- Torso: Draped White Knit Sweater + Ribbed Hem + Ribbed Crewneck Collar ---
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'torsoGroup';

  const torsoMesh = new THREE.Mesh(trackGeom(buildDrapedSweaterGeometry()), mats.sweater);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  addOutline(torsoMesh, 1.032);
  torsoGroup.add(torsoMesh);

  // Sculpted ribbed lower knit hem band with subtle vertical rib ridges
  const bottomHem = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.326, 0.04, 12, 32)),
    mats.ribKnit,
  );
  bottomHem.rotation.x = Math.PI / 2;
  bottomHem.position.set(0, 0.04, 0);
  addOutline(bottomHem, 1.038);
  torsoGroup.add(bottomHem);

  // Chunky ribbed crewneck collar
  const collarMesh = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.168, 0.048, 14, 30)),
    mats.ribKnit,
  );
  collarMesh.rotation.x = Math.PI / 2 + 0.1;
  collarMesh.position.set(0, 0.655, 0.02);
  addOutline(collarMesh, 1.048);
  torsoGroup.add(collarMesh);

  // Shoulder seam piping detail
  for (const side of [-1, 1] as const) {
    const seam = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(0.105, 0.011, 6, 18, Math.PI)),
      mats.ribKnit,
    );
    seam.position.set(side * 0.275, 0.56, 0.045);
    seam.rotation.y = Math.PI / 2;
    seam.rotation.x = side * 0.16;
    torsoGroup.add(seam);
  }

  // Short cute chibi neck tucked into ribbed collar
  const neckMesh = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.102, 0.118, 0.2, 18)),
    mats.skin,
  );
  neckMesh.position.set(0, 0.72, 0);
  torsoGroup.add(neckMesh);

  // --- Two-Segment Articulated Sleeves + Ribbed Cuffs + Detailed Hands & Fingers ---
  const buildArm = (side: -1 | 1, name: string): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(side * 0.30, 0.56, 0.05);

    // Upper sleeve puff
    const upperSleeve = new THREE.Mesh(
      trackGeom(new THREE.CapsuleGeometry(0.095, 0.16, 10, 16)),
      mats.sweater,
    );
    upperSleeve.position.set(0, -0.14, 0);
    upperSleeve.castShadow = true;
    addOutline(upperSleeve, 1.046);
    pivot.add(upperSleeve);

    // Subtle elbow fabric fold ring
    const elbowFold = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(0.092, 0.012, 8, 20)),
      mats.ribKnit,
    );
    elbowFold.rotation.x = Math.PI / 2;
    elbowFold.position.set(0, -0.24, 0);
    pivot.add(elbowFold);

    // Lower sleeve widening softly into ribbed wrist cuff
    const forearmSleeve = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(0.09, 0.104, 0.2, 18)),
      mats.sweater,
    );
    forearmSleeve.position.set(0, -0.33, 0);
    forearmSleeve.castShadow = true;
    addOutline(forearmSleeve, 1.046);
    pivot.add(forearmSleeve);

    const cuff = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(0.09, 0.028, 10, 22)),
      mats.ribKnit,
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.43, 0);
    addOutline(cuff, 1.042);
    pivot.add(cuff);

    // Articulated chibi hand: palm + opposable thumb + 4 individually sculpted fingers
    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.52, 0.018);

    const palm = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(0.078, 14, 12)),
      mats.skin,
    );
    palm.scale.set(0.95, 1.02, 0.68);
    addOutline(palm, 1.05);
    handGroup.add(palm);

    const thumb = new THREE.Mesh(
      trackGeom(new THREE.CapsuleGeometry(0.022, 0.038, 6, 8)),
      mats.skin,
    );
    thumb.position.set(-side * 0.064, 0.008, 0.026);
    thumb.rotation.z = side * 0.58;
    addOutline(thumb, 1.055);
    handGroup.add(thumb);

    const fingerOffsets = [-0.044, -0.015, 0.015, 0.044];
    const fingerLens = [0.032, 0.042, 0.04, 0.028];
    fingerOffsets.forEach((fx, idx) => {
      const finger = new THREE.Mesh(
        trackGeom(new THREE.CapsuleGeometry(0.0165, fingerLens[idx], 6, 8)),
        mats.skin,
      );
      finger.position.set(fx, -0.066, 0.018 + (idx === 1 || idx === 2 ? 0.006 : 0));
      finger.rotation.x = 0.24;
      addOutline(finger, 1.05);
      handGroup.add(finger);
    });

    pivot.add(handGroup);
    return pivot;
  };

  const leftArmPivot = buildArm(-1, 'leftArmPivot');
  const rightArmPivot = buildArm(1, 'rightArmPivot');
  torsoGroup.add(leftArmPivot, rightArmPivot);

  return { torsoGroup, leftArmPivot, rightArmPivot, hipsMesh, leftLegPivot, rightLegPivot };
}
