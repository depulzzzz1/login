import * as THREE from 'three';
import type { ChibiMaterialSet } from './chibiMaterials';

export interface EyeBuildResult {
  group: THREE.Group;
  leftIrisPivot: THREE.Group;
  rightIrisPivot: THREE.Group;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  leftEyelidCover: THREE.Mesh;
  rightEyelidCover: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
}

/**
 * Builds rich layered anime eyes matching the cool calm reference expression:
 * rounded sclera + deep blue-violet radial iris + parallax glossy catchlights +
 * cornea wetness dome + curved thick upper lash wing + soft lower crease + clean brows.
 */
export function buildCharacterEyes(
  mats: ChibiMaterialSet,
  trackGeom: <T extends THREE.BufferGeometry>(g: T) => T,
): EyeBuildResult {
  const group = new THREE.Group();
  group.name = 'characterEyes';

  const buildSingleEye = (side: -1 | 1) => {
    const socket = new THREE.Group();
    socket.position.set(side * 0.205, 0.398, 0.486);
    socket.rotation.y = side * 0.24;

    // Rounded organic anime sclera
    const sclera = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.252, 0.156)), mats.eyeWhite);
    socket.add(sclera);

    // Tracking deep blue-violet iris + independent parallax catchlights
    const irisPivot = new THREE.Group();
    irisPivot.position.set(0, -0.008, 0.012);

    const iris = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.166, 0.166)), mats.eyeIris);
    irisPivot.add(iris);

    // Glossy window primary catchlight slightly offset forward for live parallax depth!
    const primaryHl = new THREE.Mesh(trackGeom(new THREE.CircleGeometry(0.024, 14)), mats.catchlight);
    primaryHl.scale.set(1.18, 0.9, 1);
    primaryHl.rotation.z = -0.35;
    primaryHl.position.set(-0.028, 0.024, 0.009);
    irisPivot.add(primaryHl);

    // Crisp secondary diamond/dot catchlight
    const secondaryHl = new THREE.Mesh(trackGeom(new THREE.CircleGeometry(0.011, 10)), mats.catchlight);
    secondaryHl.position.set(0.028, -0.028, 0.009);
    irisPivot.add(secondaryHl);

    socket.add(irisPivot);

    // Glossy transparent cornea wetness sheen dome
    const cornea = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(0.09, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.34)),
      mats.corneaGloss,
    );
    cornea.rotation.x = Math.PI / 2;
    cornea.scale.set(1.24, 0.78, 0.32);
    cornea.position.set(0, -0.002, 0.008);
    socket.add(cornea);

    // Soft skin-toned upper eyelid cover descending gracefully on blink/password
    const eyelidCover = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.272, 0.172)), mats.eyelidSkin);
    eyelidCover.position.set(0, 0.088, 0.022);
    eyelidCover.scale.y = 0.02;
    socket.add(eyelidCover);

    // Sleek dark-plum upper lash wing matching relaxed half-lidded reference charm
    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-side * 0.122, 0.046, 0.0),
      new THREE.Vector3(-side * 0.035, 0.056, 0.008),
      new THREE.Vector3(side * 0.065, 0.054, 0.006),
      new THREE.Vector3(side * 0.132, 0.042, -0.004),
    ]);
    const eyelid = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(lashCurve, 16, 0.013, 8, false)),
      mats.eyelid,
    );
    eyelid.position.set(0, 0.004, 0.028);
    socket.add(eyelid);

    // Delicate illustrated lower-eye crease (thin & soft so it feels calm, not tired/baggy)
    const lowerCrease = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(0.088, 0.0038, 6, 18, Math.PI * 0.56)),
      mats.eyebrow,
    );
    lowerCrease.position.set(0, -0.062, 0.014);
    lowerCrease.rotation.z = Math.PI * 1.22;
    socket.add(lowerCrease);

    // Clean sleek expressive eyebrow tucked naturally under forehead shade (never colliding with hair!)
    const brow = new THREE.Mesh(
      trackGeom(new THREE.CapsuleGeometry(0.006, 0.122, 6, 8)),
      mats.eyebrow,
    );
    brow.rotation.z = Math.PI / 2 + side * -0.09;
    brow.position.set(0, 0.122, 0.024);
    socket.add(brow);

    group.add(socket);
    return { irisPivot, eyelid, eyelidCover, brow };
  };

  const left = buildSingleEye(-1);
  const right = buildSingleEye(1);

  return {
    group,
    leftIrisPivot: left.irisPivot,
    rightIrisPivot: right.irisPivot,
    leftEyelid: left.eyelid,
    rightEyelid: right.eyelid,
    leftEyelidCover: left.eyelidCover,
    rightEyelidCover: right.eyelidCover,
    leftBrow: left.brow,
    rightBrow: right.brow,
  };
}
