import * as THREE from 'three';

export interface ChibiMaterialSet {
  hair: THREE.MeshPhysicalMaterial;
  hairShadow: THREE.MeshStandardMaterial;
  hairInnerPart: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  earInner: THREE.MeshStandardMaterial;
  sweater: THREE.MeshStandardMaterial;
  ribKnit: THREE.MeshStandardMaterial;
  shorts: THREE.MeshStandardMaterial;
  shoeUpper: THREE.MeshStandardMaterial;
  shoeSole: THREE.MeshStandardMaterial;
  shoeAccent: THREE.MeshStandardMaterial;
  outline: THREE.MeshBasicMaterial;
  lineInk: THREE.MeshStandardMaterial;
  eyeWhite: THREE.MeshBasicMaterial;
  eyeIris: THREE.MeshBasicMaterial;
  corneaGloss: THREE.MeshPhysicalMaterial;
  catchlight: THREE.MeshBasicMaterial;
  eyelid: THREE.MeshStandardMaterial;
  eyelidSkin: THREE.MeshStandardMaterial;
  eyebrow: THREE.MeshStandardMaterial;
  mouth: THREE.MeshStandardMaterial;
  blush: THREE.MeshBasicMaterial;
  shadowPlane: THREE.MeshBasicMaterial;
  sparkleLavender: THREE.MeshStandardMaterial;
  sparkleGold: THREE.MeshStandardMaterial;
  errorRed: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  dispose: () => void;
}

/** 512x512 multi-layered deep blue-violet anime iris with radial fibers and glossy upper shadow. */
function createAnimeIrisTexture(): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, size * 0.44, size * 0.47, 0, 0, Math.PI * 2);
  ctx.clip();

  // Deep royal-indigo to rich blue-violet radial base
  const baseGrad = ctx.createRadialGradient(cx, cy * 1.15, size * 0.05, cx, cy, size * 0.5);
  baseGrad.addColorStop(0, '#120C44');
  baseGrad.addColorStop(0.28, '#261D96');
  baseGrad.addColorStop(0.58, '#503FD8');
  baseGrad.addColorStop(0.84, '#2A1D84');
  baseGrad.addColorStop(1, '#120C3C');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Fine radial iris striations
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const r0 = size * 0.13;
    const r1 = size * (0.34 + (i % 4) * 0.028);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(186, 178, 255, 0.25)' : 'rgba(28, 18, 96, 0.28)';
    ctx.lineWidth = i % 3 === 0 ? 3.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Luminous lower periwinkle-lavender crescent glow
  const lowerGlow = ctx.createRadialGradient(cx, size * 0.71, 8, cx, size * 0.71, size * 0.32);
  lowerGlow.addColorStop(0, 'rgba(210, 204, 255, 0.96)');
  lowerGlow.addColorStop(0.45, 'rgba(136, 120, 255, 0.68)');
  lowerGlow.addColorStop(1, 'rgba(122, 108, 245, 0)');
  ctx.fillStyle = lowerGlow;
  ctx.beginPath();
  ctx.ellipse(cx, size * 0.7, size * 0.35, size * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crisp dark indigo pupil with soft inner violet ring
  ctx.fillStyle = '#0D082A';
  ctx.beginPath();
  ctx.ellipse(cx, size * 0.49, size * 0.16, size * 0.19, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle cool top-eyelid shadow band matching calm anime vibe
  const topShadow = ctx.createLinearGradient(0, size * 0.02, 0, size * 0.46);
  topShadow.addColorStop(0, 'rgba(14, 9, 44, 0.86)');
  topShadow.addColorStop(0.6, 'rgba(24, 16, 68, 0.34)');
  topShadow.addColorStop(1, 'rgba(24, 16, 68, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, size, size * 0.48);

  // Outer limbal ring
  ctx.strokeStyle = '#140E42';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.ellipse(cx, cy, size * 0.43, size * 0.46, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Organic rounded almond/chibi sclera mask with gentle upper eyelid shade. */
function createScleraTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.beginPath();
  ctx.moveTo(w * 0.05, h * 0.28);
  ctx.quadraticCurveTo(w * 0.5, h * 0.04, w * 0.95, h * 0.28);
  ctx.quadraticCurveTo(w * 0.98, h * 0.78, w * 0.5, h * 0.94);
  ctx.quadraticCurveTo(w * 0.02, h * 0.78, w * 0.05, h * 0.28);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#D4CAE8');
  grad.addColorStop(0.24, '#F4F1FC');
  grad.addColorStop(0.42, '#FFFFFF');
  grad.addColorStop(1, '#F8F5FE');
  ctx.fillStyle = grad;
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Soft white-lavender vertical hair gradient with painted strand fibers and luminous angel-ring sheen. */
function createHairGradientTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.22, '#F4EEFF');
  grad.addColorStop(0.62, '#E0D6F8');
  grad.addColorStop(1, '#C1B0E8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine vertical painted hair-strand sheen lines
  for (let x = 0; x < w; x += 5) {
    ctx.strokeStyle = x % 10 === 0 ? 'rgba(255, 255, 255, 0.42)' : 'rgba(148, 126, 208, 0.19)';
    ctx.lineWidth = x % 10 === 0 ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + Math.sin(x * 0.14) * 3, h);
    ctx.stroke();
  }

  // Glossy anime crown halo highlight band
  const halo = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.44);
  halo.addColorStop(0, 'rgba(255, 255, 255, 0)');
  halo.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)');
  halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, h * 0.2, w, h * 0.24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** True tangent-space RGB normal map + albedo map + roughness map for soft interlocking knit cotton! */
function createKnitFabricTextures(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const height = new Float32Array(size * size);
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  cCtx.fillStyle = '#F7F4FC';
  cCtx.fillRect(0, 0, size, size);

  const stepX = 16;
  const stepY = 12;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const lx = (x % stepX) / stepX; // 0..1
      const ly = (y % stepY) / stepY; // 0..1
      // Interlocking V-stitch knit profile height
      const vDist = Math.abs(Math.abs(lx - 0.5) * 1.4 - (1 - ly) * 0.65);
      const ridge = Math.max(0, 1 - vDist * 4.2);
      const rib = 0.5 + 0.5 * Math.cos(lx * Math.PI * 2);
      height[y * size + x] = ridge * 0.72 + rib * 0.28;
    }
  }

  // Paint subtle woven stitch valleys into albedo
  for (let y = 0; y < size; y += stepY) {
    for (let x = 0; x < size; x += stepX) {
      cCtx.strokeStyle = 'rgba(196, 184, 228, 0.42)';
      cCtx.lineWidth = 1.6;
      cCtx.beginPath();
      cCtx.moveTo(x + 2, y + 2);
      cCtx.lineTo(x + stepX / 2, y + stepY - 2);
      cCtx.lineTo(x + stepX - 2, y + 2);
      cCtx.stroke();
    }
  }

  // Derive true RGB tangent-space normal map from heightfield Sobel differences
  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d')!;
  const normImg = nCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const roughImg = rCtx.createImageData(size, size);

  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (height[y * size + xp] - height[y * size + xm]) * strength;
      const dy = (height[yp * size + x] - height[ym * size + x]) * strength;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const nx = -dx / len;
      const ny = -dy / len;
      const nz = 1 / len;

      const i = (y * size + x) * 4;
      normImg.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      normImg.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normImg.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normImg.data[i + 3] = 255;

      // Soft cotton roughness: slightly matte in stitch valleys (240), gently softer on raised yarn (212)
      const rv = Math.round(240 - height[y * size + x] * 28);
      roughImg.data[i] = rv;
      roughImg.data[i + 1] = rv;
      roughImg.data[i + 2] = rv;
      roughImg.data[i + 3] = 255;
    }
  }
  nCtx.putImageData(normImg, 0, 0);
  rCtx.putImageData(roughImg, 0, 0);

  const wrap = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.5, 3.5);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: wrap(colorCanvas, true),
    normalMap: wrap(normCanvas, false),
    roughnessMap: wrap(roughCanvas, false),
  };
}

/** Soft porcelain peach skin texture with signature cool plum-rose brow shade and rosy cheek glow. */
function createChibiFaceTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm fair peach base
  ctx.fillStyle = '#FDE7DC';
  ctx.fillRect(0, 0, w, h);

  // Signature cool plum-rose forehead shade matching user reference illustration
  const browShade = ctx.createLinearGradient(0, h * 0.27, 0, h * 0.56);
  browShade.addColorStop(0, 'rgba(112, 74, 108, 0.48)');
  browShade.addColorStop(0.5, 'rgba(170, 106, 112, 0.24)');
  browShade.addColorStop(1, 'rgba(253, 231, 220, 0)');
  ctx.fillStyle = browShade;
  ctx.fillRect(w * 0.34, h * 0.27, w * 0.32, h * 0.29);

  // Subtle rosy blush ovals under eyes
  const drawBlush = (cx: number, cy: number) => {
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.068);
    grad.addColorStop(0, 'rgba(242, 144, 142, 0.5)');
    grad.addColorStop(1, 'rgba(242, 144, 142, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.068, h * 0.044, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(w * 0.405, h * 0.62);
  drawBlush(w * 0.595, h * 0.62);

  // Soft warm chin & jaw shadow gradient
  const jawShade = ctx.createRadialGradient(w * 0.5, h * 0.8, 4, w * 0.5, h * 0.8, w * 0.16);
  jawShade.addColorStop(0, 'rgba(218, 162, 146, 0.24)');
  jawShade.addColorStop(1, 'rgba(218, 162, 146, 0)');
  ctx.fillStyle = jawShade;
  ctx.fillRect(w * 0.3, h * 0.68, w * 0.4, h * 0.24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(72, 52, 126, 0.34)');
  grad.addColorStop(0.45, 'rgba(107, 82, 204, 0.14)');
  grad.addColorStop(1, 'rgba(107, 82, 204, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createChibiMaterialSet(maxAnisotropy: number): ChibiMaterialSet {
  const irisTex = createAnimeIrisTexture();
  const scleraTex = createScleraTexture();
  const hairGradTex = createHairGradientTexture();
  const knit = createKnitFabricTextures();
  const faceTex = createChibiFaceTexture();
  const shadowTex = createContactShadowTexture();

  const aniso = Math.min(4, maxAnisotropy);
  irisTex.anisotropy = aniso;
  hairGradTex.anisotropy = aniso;
  knit.map.anisotropy = aniso;
  knit.normalMap.anisotropy = aniso;
  faceTex.anisotropy = aniso;

  const hair = new THREE.MeshPhysicalMaterial({
    map: hairGradTex,
    color: new THREE.Color('#FFFFFF'),
    emissive: new THREE.Color('#2B1F4D'),
    emissiveIntensity: 0.05,
    roughness: 0.38,
    metalness: 0.02,
    sheen: 0.78,
    sheenColor: new THREE.Color('#DED2FF'),
    sheenRoughness: 0.44,
    clearcoat: 0.22,
    clearcoatRoughness: 0.48,
  });

  const hairShadow = new THREE.MeshStandardMaterial({
    map: hairGradTex,
    color: new THREE.Color('#C8BCEE'),
    roughness: 0.56,
    metalness: 0.02,
  });

  const hairInnerPart = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#A696D8'),
    roughness: 0.58,
    metalness: 0.02,
  });

  const skin = new THREE.MeshStandardMaterial({
    map: faceTex,
    color: new THREE.Color('#FFFFFF'),
    roughness: 0.74,
    metalness: 0.0,
  });

  const earInner = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F0B8AE'),
    roughness: 0.78,
    metalness: 0.0,
  });

  const sweater = new THREE.MeshStandardMaterial({
    map: knit.map,
    normalMap: knit.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: knit.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
    color: new THREE.Color('#FFFFFF'),
  });

  const ribKnit = new THREE.MeshStandardMaterial({
    normalMap: knit.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: new THREE.Color('#E3DAF6'),
    roughness: 0.92,
    metalness: 0.0,
  });

  const shorts = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#645B87'),
    roughness: 0.85,
    metalness: 0.0,
  });

  const shoeUpper = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F4F1FA'),
    roughness: 0.52,
    metalness: 0.02,
  });

  const shoeSole = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#B5A4E2'),
    roughness: 0.68,
    metalness: 0.0,
  });

  const shoeAccent = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#DDD2F5'),
    roughness: 0.62,
    metalness: 0.0,
  });

  const outline = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#4B2B31'),
    side: THREE.BackSide,
  });

  const lineInk = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#47282E'),
    roughness: 0.68,
    metalness: 0.02,
  });

  const eyeWhite = new THREE.MeshBasicMaterial({
    map: scleraTex,
    transparent: true,
    alphaTest: 0.05,
  });

  const eyeIris = new THREE.MeshBasicMaterial({
    map: irisTex,
    transparent: true,
    side: THREE.FrontSide,
  });

  const corneaGloss = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FFFFFF'),
    transparent: true,
    opacity: 0.16,
    roughness: 0.04,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    depthWrite: false,
  });

  const catchlight = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#FFFFFF'),
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });

  const eyelid = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3B2028'),
    roughness: 0.48,
    metalness: 0.0,
  });

  const eyelidSkin = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F9DFD3'),
    roughness: 0.74,
    metalness: 0.0,
  });

  const eyebrow = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#665480'),
    roughness: 0.62,
    metalness: 0.0,
  });

  const mouth = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5A3136'),
    roughness: 0.52,
    metalness: 0.0,
  });

  const blush = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#F2909A'),
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });

  const shadowPlane = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  const sparkleLavender = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8B6CE8'),
    emissive: new THREE.Color('#7B5EE3'),
    emissiveIntensity: 0.65,
    roughness: 0.2,
    metalness: 0.35,
  });

  const sparkleGold = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FBBF24'),
    emissive: new THREE.Color('#F59E0B'),
    emissiveIntensity: 0.55,
    roughness: 0.22,
    metalness: 0.45,
  });

  const errorRed = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E11D48'),
    emissive: new THREE.Color('#BE123C'),
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.05,
  });

  hair.name = 'Hair';
  hairShadow.name = 'Hair Shadow';
  hairInnerPart.name = 'Hair Inner';
  skin.name = 'Skin';
  earInner.name = 'Inner Ear';
  sweater.name = 'Sweater';
  ribKnit.name = 'Sweater Trim';
  shorts.name = 'Shorts';
  shoeUpper.name = 'Shoes';
  shoeSole.name = 'Shoe Sole';
  shoeAccent.name = 'Shoe Accent';
  outline.name = 'Outline';
  lineInk.name = 'Line Ink';
  eyeWhite.name = 'EyeWhite';
  eyeIris.name = 'EyeIris';
  corneaGloss.name = 'CorneaGloss';
  catchlight.name = 'Catchlight';
  eyelid.name = 'Eyelid';
  eyelidSkin.name = 'Eyelid Skin';
  eyebrow.name = 'Eyebrow';
  mouth.name = 'Mouth';
  blush.name = 'Blush';
  shadowPlane.name = 'ShadowPlane';
  sparkleLavender.name = 'SparkleLavender';
  sparkleGold.name = 'SparkleGold';
  errorRed.name = 'ErrorRed';

  const textures = [irisTex, scleraTex, hairGradTex, knit.map, knit.normalMap, knit.roughnessMap, faceTex, shadowTex];
  const materials: THREE.Material[] = [
    hair,
    hairShadow,
    hairInnerPart,
    skin,
    earInner,
    sweater,
    ribKnit,
    shorts,
    shoeUpper,
    shoeSole,
    shoeAccent,
    outline,
    lineInk,
    eyeWhite,
    eyeIris,
    corneaGloss,
    catchlight,
    eyelid,
    eyelidSkin,
    eyebrow,
    mouth,
    blush,
    shadowPlane,
    sparkleLavender,
    sparkleGold,
    errorRed,
  ];

  return {
    hair,
    hairShadow,
    hairInnerPart,
    skin,
    earInner,
    sweater,
    ribKnit,
    shorts,
    shoeUpper,
    shoeSole,
    shoeAccent,
    outline,
    lineInk,
    eyeWhite,
    eyeIris,
    corneaGloss,
    catchlight,
    eyelid,
    eyelidSkin,
    eyebrow,
    mouth,
    blush,
    shadowPlane,
    sparkleLavender,
    sparkleGold,
    errorRed,
    textures,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
