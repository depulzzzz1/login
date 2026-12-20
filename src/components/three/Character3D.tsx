import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Palette, Upload } from 'lucide-react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { DEFAULT_AVATAR_PATH } from '../../lib/validation';
import { buildProceduralChibi } from './buildProceduralChibi';
import { CameraController } from './CameraController';
import { CharacterAnimationController } from './CharacterAnimationController';
import { computeModelFitTransform, sanitizeDracoDecoderPath, sanitizeModelUrl } from './glbRigAdapter';
import {
  isSoftwareWebGL,
  mapPointerToGaze,
  prefersReducedMotion,
} from './CharacterInteraction';
import { setupLavenderLighting } from './Lighting';
import { SkinEditorPanel } from './SkinEditorPanel';
import {
  ALL_PARTS_ID,
  buildExportFilename,
  buildSkinStorageKey,
  clampSurfaceEdit,
  parseSavedSkinEdits,
  resolveFriendlyMaterialLabel,
  resolvePresetForMaterial,
  type EditableMaterialEntry,
  type MaterialSurfaceEdit,
} from './skinEditor';
import type { CharacterMood, CharacterSceneView, ChibiRigRefs } from './types';

interface EditableMaterialRecord {
  id: string;
  name: string;
  material: THREE.Material;
  isPbr: boolean;
  defaultState: MaterialSurfaceEdit;
  originalMap: THREE.Texture | null;
  originalTransparent: boolean;
  originalDepthWrite: boolean;
  customTexture: THREE.Texture | null;
}

const PROCEDURAL_SKIP_MATERIALS = new Set([
  'ShadowPlane',
  'EyeWhite',
  'EyeIris',
  'CorneaGloss',
  'Catchlight',
  'SparkleLavender',
  'SparkleGold',
  'ErrorRed',
  'Line Ink',
  'Outline',
  'Eyelid',
  'Eyelid Skin',
  'Eyebrow',
  'Mouth',
  'Blush',
]);

function isPbrMaterial(mat: THREE.Material): mat is THREE.MeshStandardMaterial {
  return 'roughness' in mat && 'metalness' in mat;
}

function collectEditableMaterials(root: THREE.Object3D, isGlb: boolean): EditableMaterialRecord[] {
  const seen = new Set<string>();
  const records: EditableMaterialRecord[] = [];
  let index = 0;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!isGlb && obj.name === 'shadowPlane') return;

    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of list) {
      if (!mat || seen.has(mat.uuid)) continue;
      if (!isGlb && PROCEDURAL_SKIP_MATERIALS.has(mat.name)) continue;
      if (!('color' in mat)) continue;

      seen.add(mat.uuid);
      const colorMat = mat as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
      const pbr = isPbrMaterial(mat);
      const rawEmissive = pbr && mat.emissive ? `#${mat.emissive.getHexString().toUpperCase()}` : '#000000';
      const defaultState: MaterialSurfaceEdit = {
        color: `#${colorMat.color.getHexString().toUpperCase()}`,
        roughness: pbr ? Number(mat.roughness.toFixed(2)) : 0.6,
        metalness: pbr ? Number(mat.metalness.toFixed(2)) : 0,
        emissive: rawEmissive,
        emissiveIntensity: pbr && rawEmissive !== '#000000' ? Number((mat.emissiveIntensity ?? 0).toFixed(2)) : 0,
        opacity: Number((mat.opacity ?? 1).toFixed(2)),
        wireframe: Boolean(colorMat.wireframe),
      };

      const label = resolveFriendlyMaterialLabel(mat.name, index);
      const id = `${index}:${mat.name || `surface_${index}`}`;
      index += 1;

      records.push({
        id,
        name: label,
        material: mat,
        isPbr: pbr,
        defaultState,
        originalMap: colorMat.map ?? null,
        originalTransparent: Boolean(mat.transparent),
        originalDepthWrite: Boolean(mat.depthWrite),
        customTexture: null,
      });
    }
  });

  return records;
}

function applySurfaceEditToRecord(record: EditableMaterialRecord, edit: MaterialSurfaceEdit) {
  const mat = record.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  mat.color.set(edit.color);
  mat.wireframe = edit.wireframe;
  mat.opacity = edit.opacity;
  const shouldTransparent = edit.opacity < 0.999 || record.originalTransparent;
  if (mat.transparent !== shouldTransparent) {
    mat.transparent = shouldTransparent;
    mat.depthWrite = edit.opacity < 0.999 ? false : record.originalDepthWrite;
    mat.needsUpdate = true;
  }
  if (record.isPbr) {
    const pbr = record.material as THREE.MeshStandardMaterial;
    pbr.roughness = edit.roughness;
    pbr.metalness = edit.metalness;
    pbr.emissive.set(edit.emissive);
    pbr.emissiveIntensity = edit.emissiveIntensity;
  }
}

function toMaterialEntries(records: EditableMaterialRecord[]): EditableMaterialEntry[] {
  return records.map((r) => ({
    id: r.id,
    name: r.name,
    defaultState: r.defaultState,
    hasMap: Boolean(r.originalMap || r.customTexture),
    isPbr: r.isPbr,
    hasCustomTexture: Boolean(r.customTexture),
  }));
}

function disposeObjectResources(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((mat) => {
      if (!mat) return;
      const matRec = mat as unknown as Record<string, unknown>;
      for (const value of Object.values(matRec)) {
        if (value && typeof value === 'object' && 'isTexture' in value && (value as THREE.Texture).isTexture) {
          (value as THREE.Texture).dispose();
        }
      }
      mat.dispose();
    });
  });
}

function createGlbContactShadow(): THREE.Mesh {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(68, 48, 122, 0.32)');
  grad.addColorStop(0.5, 'rgba(107, 82, 204, 0.13)');
  grad.addColorStop(1, 'rgba(107, 82, 204, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}

export interface Character3DProps {
  mood: CharacterMood;
  view: CharacterSceneView;
  lookX?: number;
  lookY?: number;
  caption?: string;
  compact?: boolean;
  /** Optional URL to a rigged GLB/GLTF anime chibi model (hot-swaps over procedural 3D stand-in). */
  modelUrl?: string;
  /** Optional Draco decoder directory URL when loading Draco-compressed GLB files. */
  dracoDecoderPath?: string;
}

const DEFAULT_CAPTIONS: Record<CharacterMood, string> = {
  idle: 'Ready whenever you are.',
  watching: 'Checking those details.',
  curious: 'Ooh, picking a new account?',
  password: 'Eyes covered. Not peeking.',
  peek: 'Just one quick peek.',
  loading: 'Verifying your session.',
  error: 'Wait—that did not match.',
  success: 'Welcome in!',
  welcome: 'Glad to see you back.',
};

export function Character3D({
  mood,
  view,
  lookX = 0,
  lookY = 0,
  caption,
  compact = false,
  modelUrl,
  dracoDecoderPath,
}: Character3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const localBlobUrlRef = useRef<string | null>(null);

  const safePropModelUrl = sanitizeModelUrl(modelUrl);
  const safeDracoDecoderPath = sanitizeDracoDecoderPath(dracoDecoderPath);

  const [webglFailed, setWebglFailed] = useState(false);
  const [discoveredUrl, setDiscoveredUrl] = useState<string | null>(null);
  const [localModelUrl, setLocalModelUrl] = useState<string | null>(null);
  const [localModelName, setLocalModelName] = useState<string | null>(null);
  const [modelLoading, setModelLoading] = useState(Boolean(safePropModelUrl));
  const [modelProgress, setModelProgress] = useState<number | null>(null);
  const [assetSource, setAssetSource] = useState<'glb' | 'procedural'>('procedural');
  const [modelFallbackNotice, setModelFallbackNotice] = useState<string | null>(null);

  // Skin editor state
  const [skinEditorOpen, setSkinEditorOpen] = useState(false);
  const [materialEntries, setMaterialEntries] = useState<EditableMaterialEntry[]>([]);
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(ALL_PARTS_ID);
  const [materialEdits, setMaterialEdits] = useState<Record<string, MaterialSurfaceEdit>>({});
  const [activePresetId, setActivePresetId] = useState<string | null>('original');
  const [exportingGlb, setExportingGlb] = useState(false);
  const [editorStatus, setEditorStatus] = useState<string | null>(null);

  const editableRecordsRef = useRef<EditableMaterialRecord[]>([]);
  const exportRootRef = useRef<{ root: THREE.Object3D; isGlb: boolean; shadow?: THREE.Object3D | null } | null>(null);

  const effectiveModelUrl = localModelUrl ?? safePropModelUrl ?? sanitizeModelUrl(discoveredUrl);
  const activeModelKey = localModelName ?? effectiveModelUrl ?? 'procedural-kiriya';
  const activeModelKeyRef = useRef(activeModelKey);
  activeModelKeyRef.current = activeModelKey;

  // Store latest React props in refs so state changes never tear down the WebGLRenderer
  const moodRef = useRef<CharacterMood>(mood);
  const viewRef = useRef<CharacterSceneView>(view);
  const inputGazeRef = useRef({ x: lookX, y: lookY });
  const pointerGazeRef = useRef({ x: 0, y: 0 });
  const animControllerRef = useRef<CharacterAnimationController | null>(null);

  moodRef.current = mood;
  viewRef.current = view;
  inputGazeRef.current = { x: lookX, y: lookY };

  // Zero-404 auto-discovery for drop-in GLB files placed in public/assets/models/
  useEffect(() => {
    if (safePropModelUrl || localModelUrl) return;
    let cancelled = false;
    fetch('/api/character-model')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { available?: boolean; url?: string | null } | null) => {
        if (!cancelled && data?.available && sanitizeModelUrl(data.url)) {
          setDiscoveredUrl(data.url ?? null);
        }
      })
      .catch(() => {
        // Ignore gracefully; stay on procedural stand-in
      });
    return () => {
      cancelled = true;
    };
  }, [safePropModelUrl, localModelUrl]);

  // Revoke any local blob URL on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (localBlobUrlRef.current) {
        URL.revokeObjectURL(localBlobUrlRef.current);
        localBlobUrlRef.current = null;
      }
    };
  }, []);

  const handleLocalFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      setModelFallbackNotice('Please select a .glb or .gltf 3D model file.');
      return;
    }
    if (localBlobUrlRef.current) {
      URL.revokeObjectURL(localBlobUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    localBlobUrlRef.current = nextUrl;
    setLocalModelName(file.name);
    setLocalModelUrl(nextUrl);
    setModelFallbackNotice(null);
    setEditorStatus(null);
  };

  const persistSkinEdits = useCallback((nextEdits: Record<string, MaterialSurfaceEdit>) => {
    try {
      const storageKey = buildSkinStorageKey(activeModelKeyRef.current);
      window.localStorage.setItem(storageKey, JSON.stringify(nextEdits));
    } catch {
      // Ignore storage quota / privacy errors cleanly
    }
  }, []);

  const handleChangeSurfaceEdit = useCallback(
    (patch: Partial<MaterialSurfaceEdit>) => {
      const records = editableRecordsRef.current;
      if (records.length === 0) return;

      const targets =
        selectedMaterialId === ALL_PARTS_ID
          ? records
          : records.filter((r) => r.id === selectedMaterialId);
      if (targets.length === 0) return;

      setActivePresetId(null);
      setEditorStatus(null);
      setMaterialEdits((prev) => {
        const next = { ...prev };
        for (const rec of targets) {
          const current = next[rec.id] ?? rec.defaultState;
          const updated = clampSurfaceEdit({ ...current, ...patch }, rec.defaultState);
          applySurfaceEditToRecord(rec, updated);
          next[rec.id] = updated;
        }
        persistSkinEdits(next);
        return next;
      });
    },
    [selectedMaterialId, persistSkinEdits],
  );

  const handleApplySkinPreset = useCallback(
    (presetId: string) => {
      const records = editableRecordsRef.current;
      if (records.length === 0) return;

      const next: Record<string, MaterialSurfaceEdit> = {};
      for (const rec of records) {
        const updated = resolvePresetForMaterial(presetId, rec);
        applySurfaceEditToRecord(rec, updated);
        next[rec.id] = updated;
      }
      setMaterialEdits(next);
      setActivePresetId(presetId);
      setEditorStatus(
        presetId === 'original' ? 'Restored original preset colors.' : `Applied ${presetId} skin preset.`,
      );
      persistSkinEdits(next);
    },
    [persistSkinEdits],
  );

  const handleUploadTexture = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) {
        setEditorStatus('Please choose a PNG, JPG, or WebP image file.');
        return;
      }
      const records = editableRecordsRef.current;
      const targets =
        selectedMaterialId === ALL_PARTS_ID
          ? records
          : records.filter((r) => r.id === selectedMaterialId);
      if (targets.length === 0) return;

      const isGlb = Boolean(exportRootRef.current?.isGlb);
      const objectUrl = URL.createObjectURL(file);
      const loader = new THREE.TextureLoader();

      loader.load(
        objectUrl,
        (loadedTex) => {
          URL.revokeObjectURL(objectUrl);
          loadedTex.colorSpace = THREE.SRGBColorSpace;
          loadedTex.flipY = !isGlb;
          loadedTex.needsUpdate = true;

          targets.forEach((rec, i) => {
            if (rec.customTexture) {
              rec.customTexture.dispose();
            }
            const texForMat = i === 0 ? loadedTex : loadedTex.clone();
            if (i > 0) texForMat.needsUpdate = true;
            rec.customTexture = texForMat;
            const mat = rec.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
            mat.map = texForMat;
            mat.needsUpdate = true;
          });

          setMaterialEntries(toMaterialEntries(records));
          setEditorStatus(`Applied texture: ${file.name}`);
        },
        undefined,
        () => {
          URL.revokeObjectURL(objectUrl);
          setEditorStatus('Could not decode that image texture.');
        },
      );
    },
    [selectedMaterialId],
  );

  const handleClearTexture = useCallback(() => {
    const records = editableRecordsRef.current;
    const targets =
      selectedMaterialId === ALL_PARTS_ID
        ? records
        : records.filter((r) => r.id === selectedMaterialId);
    if (targets.length === 0) return;

    let cleared = 0;
    for (const rec of targets) {
      if (!rec.customTexture) continue;
      rec.customTexture.dispose();
      rec.customTexture = null;
      const mat = rec.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
      mat.map = rec.originalMap;
      mat.needsUpdate = true;
      cleared += 1;
    }
    setMaterialEntries(toMaterialEntries(records));
    setEditorStatus(cleared > 0 ? 'Custom texture removed.' : null);
  }, [selectedMaterialId]);

  const handleResetSkin = useCallback(() => {
    const records = editableRecordsRef.current;
    const next: Record<string, MaterialSurfaceEdit> = {};
    for (const rec of records) {
      if (rec.customTexture) {
        rec.customTexture.dispose();
        rec.customTexture = null;
      }
      const mat = rec.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
      mat.map = rec.originalMap;
      mat.needsUpdate = true;
      applySurfaceEditToRecord(rec, rec.defaultState);
      next[rec.id] = { ...rec.defaultState };
    }
    setMaterialEdits(next);
    setMaterialEntries(toMaterialEntries(records));
    setActivePresetId('original');
    setEditorStatus('Reset all skin edits to original.');
    try {
      window.localStorage.removeItem(buildSkinStorageKey(activeModelKeyRef.current));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleExportGlb = useCallback(() => {
    const target = exportRootRef.current;
    if (!target) return;
    setExportingGlb(true);
    setEditorStatus(null);

    const prevShadowVis = target.shadow?.visible;
    if (target.shadow) target.shadow.visible = false;

    const exporter = new GLTFExporter();
    exporter.parse(
      target.root,
      (result) => {
        if (target.shadow && prevShadowVis !== undefined) {
          target.shadow.visible = prevShadowVis;
        }
        setExportingGlb(false);
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const dlUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = dlUrl;
          link.download = buildExportFilename(localModelName ?? (target.isGlb ? 'character.glb' : 'kiriya-chibi.glb'));
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);
          setEditorStatus('Exported edited .glb file.');
        } else {
          setEditorStatus('Export completed as JSON instead of binary.');
        }
      },
      () => {
        if (target.shadow && prevShadowVis !== undefined) {
          target.shadow.visible = prevShadowVis;
        }
        setExportingGlb(false);
        setEditorStatus('Could not export GLB from this model.');
      },
      { binary: true },
    );
  }, [localModelName]);

  useEffect(() => {
    animControllerRef.current?.playMood(mood);
  }, [mood]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const softwareGl = isSoftwareWebGL();
    const isMobile = window.innerWidth < 768;
    const reducedMotion = prefersReducedMotion();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !softwareGl,
        alpha: true,
        powerPreference: isMobile ? 'low-power' : 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.97;
    renderer.setPixelRatio(softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.shadowMap.enabled = !softwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const width = Math.max(240, container.clientWidth);
    const height = Math.max(260, container.clientHeight);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const cameraController = new CameraController(width / height);
    const lighting = setupLavenderLighting(scene, renderer, { isSoftwareGl: softwareGl, isMobile });

    let activeRoot: THREE.Object3D | null = null;
    let glbRoot: THREE.Object3D | null = null;
    let glbShadow: THREE.Mesh | null = null;
    let proceduralRig: ChibiRigRefs | null = null;
    let disposed = false;

    const registerEditableRoot = (targetRoot: THREE.Object3D, isGlb: boolean, shadowObj?: THREE.Object3D | null) => {
      const records = collectEditableMaterials(targetRoot, isGlb);
      editableRecordsRef.current = records;
      exportRootRef.current = { root: targetRoot, isGlb, shadow: shadowObj ?? null };

      let savedRaw: string | null = null;
      try {
        savedRaw = window.localStorage.getItem(buildSkinStorageKey(activeModelKeyRef.current));
      } catch {
        savedRaw = null;
      }
      const savedMap = parseSavedSkinEdits(savedRaw);
      const initialEdits: Record<string, MaterialSurfaceEdit> = {};
      let hasSaved = false;

      for (const rec of records) {
        const saved = savedMap[rec.id];
        if (saved) {
          const merged = clampSurfaceEdit(saved, rec.defaultState);
          applySurfaceEditToRecord(rec, merged);
          initialEdits[rec.id] = merged;
          hasSaved = true;
        } else {
          initialEdits[rec.id] = { ...rec.defaultState };
        }
      }

      setMaterialEntries(toMaterialEntries(records));
      setMaterialEdits(initialEdits);
      setSelectedMaterialId(ALL_PARTS_ID);
      setActivePresetId(hasSaved ? null : 'original');
    };

    const mountProcedural = (fallbackReason?: string) => {
      if (disposed) return;
      const rig = buildProceduralChibi(renderer.capabilities.getMaxAnisotropy());
      proceduralRig = rig;
      activeRoot = rig.root;
      scene.add(rig.root);
      const ctrl = new CharacterAnimationController(rig.root, rig.clips, rig);
      ctrl.playMood(moodRef.current, true);
      animControllerRef.current = ctrl;
      const shadowObj = rig.root.children[0] ?? null;
      if (shadowObj && shadowObj instanceof THREE.Mesh) shadowObj.name = 'shadowPlane';
      registerEditableRoot(rig.root, false, shadowObj);
      setAssetSource('procedural');
      setModelLoading(false);
      setModelProgress(null);
      if (fallbackReason) {
        setModelFallbackNotice(fallbackReason);
      }
    };

    let dracoLoader: DRACOLoader | null = null;
    if (effectiveModelUrl) {
      setModelLoading(true);
      setModelProgress(0);
      setModelFallbackNotice(null);

      const loader = new GLTFLoader();
      if (safeDracoDecoderPath) {
        dracoLoader = new DRACOLoader();
        dracoLoader.setDecoderPath(safeDracoDecoderPath);
        loader.setDRACOLoader(dracoLoader);
      }
      loader.load(
        effectiveModelUrl,
        (gltf) => {
          if (disposed) {
            disposeObjectResources(gltf.scene);
            return;
          }
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              obj.castShadow = !softwareGl;
              obj.receiveShadow = !softwareGl;
            }
          });

          // Normalize scale & center cleanly (bust-aware so Meshy AI busts float at eye level!)
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const fit = computeModelFitTransform({
            sizeX: size.x,
            sizeY: size.y,
            sizeZ: size.z,
            centerX: center.x,
            centerZ: center.z,
            minY: box.min.y,
          });
          const wrapper = new THREE.Group();
          wrapper.name = 'glbCharacterWrapper';
          wrapper.position.y = fit.floatBaseY;
          gltf.scene.scale.setScalar(fit.scale);
          gltf.scene.position.set(fit.positionOffset[0], fit.positionOffset[1], fit.positionOffset[2]);
          wrapper.add(gltf.scene);

          glbShadow = createGlbContactShadow();
          scene.add(glbShadow);

          glbRoot = wrapper;
          activeRoot = wrapper;
          scene.add(wrapper);

          const ctrl = new CharacterAnimationController(gltf.scene, gltf.animations, null, {
            motionRoot: wrapper,
            baseY: fit.floatBaseY,
          });
          ctrl.playMood(moodRef.current, true);
          animControllerRef.current = ctrl;
          registerEditableRoot(gltf.scene, true, glbShadow);
          setAssetSource('glb');
          setModelLoading(false);
          setModelProgress(100);
        },
        (evt) => {
          if (disposed) return;
          if (evt.total > 0) {
            setModelProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
          }
        },
        () => {
          mountProcedural('Could not load that GLB file — showing built-in 3D stand-in.');
        },
      );
    } else {
      mountProcedural();
    }

    if (!softwareGl) {
      renderer.compile(scene, cameraController.camera);
    }

    // Handle WebGL context loss/restore gracefully
    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    const onContextRestored = () => {
      if (!softwareGl) renderer.compile(scene, cameraController.camera);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Subtle pointer (desktop) and touch (mobile) gaze tracking
    const updateGazeFromCoords = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      pointerGazeRef.current = mapPointerToGaze({
        clientX,
        clientY,
        rectLeft: rect.left,
        rectTop: rect.top,
        rectWidth: rect.width,
        rectHeight: rect.height,
      });
    };
    const onPointerMove = (e: PointerEvent) => {
      updateGazeFromCoords(e.clientX, e.clientY);
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) updateGazeFromCoords(t.clientX, t.clientY);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchstart', onTouchMove, { passive: true });

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, entry.contentRect.width);
      const h = Math.max(220, entry.contentRect.height);
      renderer.setSize(w, h, false);
      cameraController.resize(w, h);
    });
    resizeObserver.observe(container);

    // Paced animation loop (uses afterDraw on software WebGL so CPU never starves!)
    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 85);
          }
        };
        frameId = window.setTimeout(poll, 8);
      } else {
        frameId = window.setTimeout(cb, 100);
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += delta;

      const activeMood = moodRef.current;
      const activeView = viewRef.current;
      const useInputGaze =
        activeMood === 'watching' ||
        activeMood === 'curious' ||
        activeMood === 'password' ||
        activeMood === 'peek';
      const gx = useInputGaze ? inputGazeRef.current.x : pointerGazeRef.current.x;
      const gy = useInputGaze ? inputGazeRef.current.y : pointerGazeRef.current.y;

      animControllerRef.current?.setTargetGaze(gx, gy);
      animControllerRef.current?.update(delta, reducedMotion);

      cameraController.update({
        delta,
        view: activeView,
        mood: activeMood,
        isMobile: window.innerWidth < 768,
        pointerX: pointerGazeRef.current.x,
        pointerY: pointerGazeRef.current.y,
        characterRoot: activeRoot,
        reducedMotion,
      });

      const particleBoost = activeMood === 'success' || activeMood === 'welcome' ? 1 : 0;
      if (!reducedMotion) {
        lighting.updateParticles(elapsed, particleBoost);
      }

      renderer.render(scene, cameraController.camera);

      if (softwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    // Start animation loop
    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchstart', onTouchMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      animControllerRef.current?.dispose();
      animControllerRef.current = null;
      cameraController.dispose();
      dracoLoader?.dispose();
      for (const rec of editableRecordsRef.current) {
        if (rec.customTexture) {
          rec.customTexture.dispose();
          rec.customTexture = null;
        }
      }
      editableRecordsRef.current = [];
      exportRootRef.current = null;
      if (glbShadow) {
        scene.remove(glbShadow);
        glbShadow.geometry.dispose();
        const smat = glbShadow.material as THREE.MeshBasicMaterial;
        smat.map?.dispose();
        smat.dispose();
        glbShadow = null;
      }
      if (glbRoot) {
        scene.remove(glbRoot);
        disposeObjectResources(glbRoot);
        glbRoot = null;
      }
      proceduralRig?.dispose();
      lighting.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [effectiveModelUrl, safeDracoDecoderPath]);

  const activeCaption = caption ?? DEFAULT_CAPTIONS[mood];

  if (webglFailed) {
    return (
      <div className={`flex flex-col items-center justify-center ${compact ? 'max-w-[240px]' : 'max-w-[320px]'} w-full`}>
        <div className="overflow-hidden rounded-[28px] bg-white border border-violet-200/80 shadow-md w-full aspect-[8/9]">
          <img
            src={DEFAULT_AVATAR_PATH}
            alt="Lavender-haired chibi anime mascot"
            className="h-full w-full object-cover object-bottom"
          />
        </div>
        <p className="mt-3 text-sm font-medium text-[#665F80]">{activeCaption}</p>
      </div>
    );
  }

  return (
    <div
      data-testid="character-3d-stage"
      data-mood={mood}
      data-view={view}
      data-asset-source={assetSource}
      data-model-loading={modelLoading ? 'true' : 'false'}
      className={`relative flex flex-col items-center justify-center w-full select-none ${
        compact ? 'max-w-[280px]' : 'max-w-[400px]'
      }`}
    >
      {/* Subtle radial aura behind the real-time WebGL viewport */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute rounded-full blur-3xl transition-colors duration-300 ${
          compact ? 'h-56 w-56' : 'h-80 w-80'
        } ${
          mood === 'error'
            ? 'bg-rose-200/55'
            : mood === 'success' || mood === 'welcome'
              ? 'bg-violet-300/65'
              : 'bg-violet-200/55'
        }`}
      />

      {/* Dedicated isolated WebGL canvas mount (no backdrop-filter over canvas!) */}
      <div
        ref={mountRef}
        role="img"
        aria-label={`Interactive 3D chibi mascot reacting to ${mood}`}
        className={`relative z-10 w-full cursor-grab active:cursor-grabbing ${
          compact ? 'h-[260px]' : 'h-[320px] sm:h-[400px] lg:h-[430px]'
        }`}
      />

      {/* Accessible GLB asset loading state (zero backdrop-filter over WebGL canvas) */}
      {modelLoading && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center"
        >
          <div className="rounded-2xl border border-[#DDD4F2] bg-white/95 px-4 py-2.5 shadow-sm text-center">
            <p className="text-xs font-semibold text-[#3C2F6B]">
              Loading 3D character{modelProgress !== null && modelProgress > 0 ? ` (${modelProgress}%)` : '…'}
            </p>
            {modelProgress !== null && modelProgress > 0 && (
              <div className="mt-1.5 h-1.5 w-36 overflow-hidden rounded-full bg-[#ECE6FA]">
                <div
                  className="h-full rounded-full bg-[#6B52CC] transition-[width] duration-150"
                  style={{ width: `${modelProgress}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Clean unboxed caption beneath the 3D character */}
      <p
        aria-live="polite"
        className={`relative z-10 mt-1 text-center text-sm font-medium transition-colors duration-200 ${
          mood === 'error'
            ? 'text-rose-700'
            : mood === 'success' || mood === 'welcome'
              ? 'text-[#5840B5]'
              : 'text-[#665F80]'
        }`}
      >
        {activeCaption}
      </p>

      {modelFallbackNotice && (
        <p className="relative z-10 mt-1 text-center text-xs text-[#7B7396] max-w-[280px]">
          {modelFallbackNotice}
        </p>
      )}

      {/* Subtle optional local GLB picker & Skin Editor toggle */}
      {!compact && (
        <div className="relative z-10 mt-3 flex flex-wrap items-center justify-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,.gltf"
            onChange={handleLocalFilePick}
            className="sr-only"
            aria-label="Load custom GLB 3D character model"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#DDD4F2] bg-white/85 px-3 py-1.5 text-xs font-medium text-[#5840B5] transition-colors hover:bg-white hover:border-[#B9A8EA] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="max-w-[165px] truncate">
              {localModelName ? localModelName : assetSource === 'glb' ? 'Swap .glb model' : 'Load .glb model'}
            </span>
          </button>
          <button
            type="button"
            data-testid="open-skin-editor-btn"
            onClick={() => setSkinEditorOpen((v) => !v)}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              skinEditorOpen
                ? 'border-[#6B52CC] bg-[#6B52CC] text-white'
                : 'border-[#DDD4F2] bg-white/85 text-[#5840B5] hover:bg-white hover:border-[#B9A8EA]'
            }`}
          >
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit skin</span>
          </button>
        </div>
      )}

      {!compact && (
        <SkinEditorPanel
          open={skinEditorOpen}
          onClose={() => setSkinEditorOpen(false)}
          assetSource={assetSource}
          modelLabel={localModelName ?? (assetSource === 'glb' ? 'Custom GLB' : 'Kiriya Chibi')}
          entries={materialEntries}
          selectedId={selectedMaterialId}
          onSelectId={setSelectedMaterialId}
          activeEdit={
            selectedMaterialId === ALL_PARTS_ID
              ? (materialEntries[0]
                  ? (materialEdits[materialEntries[0].id] ?? materialEntries[0].defaultState)
                  : {
                      color: '#FFFFFF',
                      roughness: 0.65,
                      metalness: 0,
                      emissive: '#000000',
                      emissiveIntensity: 0,
                      opacity: 1,
                      wireframe: false,
                    })
              : (materialEdits[selectedMaterialId] ??
                  materialEntries.find((e) => e.id === selectedMaterialId)?.defaultState ?? {
                    color: '#FFFFFF',
                    roughness: 0.65,
                    metalness: 0,
                    emissive: '#000000',
                    emissiveIntensity: 0,
                    opacity: 1,
                    wireframe: false,
                  })
          }
          activeHasCustomTexture={
            selectedMaterialId === ALL_PARTS_ID
              ? materialEntries.some((e) => Boolean(e.hasCustomTexture))
              : Boolean(materialEntries.find((e) => e.id === selectedMaterialId)?.hasCustomTexture)
          }
          activePresetId={activePresetId}
          exporting={exportingGlb}
          statusMessage={editorStatus}
          onChangeEdit={handleChangeSurfaceEdit}
          onApplyPreset={handleApplySkinPreset}
          onUploadTexture={handleUploadTexture}
          onClearTexture={handleClearTexture}
          onResetAll={handleResetSkin}
          onExportGlb={handleExportGlb}
        />
      )}
    </div>
  );
}

export default Character3D;
