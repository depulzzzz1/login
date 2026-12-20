# Kiriya Auth — Production Rigged Anime GLB Pipeline & Technical Audit

## Honest Audit of Current Procedural 3D Stand-In
The currently active character (`src/components/three/buildProceduralChibi.ts` and sibling modules) is a **procedural Three.js stand-in**, not a sculpted, retopologized, UV-mapped, or weight-painted character asset:

| Area | Current Procedural Stand-In Limitation | Required Production Asset Solution |
| --- | --- | --- |
| **Face** (`CharacterFace.ts`) | Single vertex-deformed `SphereGeometry(0.54)` — no recessed eye sockets, lid topology, sculpted nose bridge/tip, or lip volume. | Sculpted & quad-retopologized anime head mesh with continuous neck-to-jaw transition, orbital rings, and lip loops. |
| **Eyes** (`CharacterEyes.ts`) | Flat `PlaneGeometry` sclera/iris and `CircleGeometry` catchlights floating ahead of the face — no anatomical eyeball or lower lashes. | Spherical/flattened eyeball geometry seated inside sculpted eyelids with concave iris parallax shader and upper/lower lash cards. |
| **Hair** (`CharacterHair.ts`) | Sphere base shells + procedural `CatmullRomCurve3` tube ribbons — lacks scalp-rooted layered clumps and hand-flowed UV sheen maps. | Hand-sculpted overlapping hair locks / curved tapered strands with directional UV maps and anisotropic white-lavender shading. |
| **Clothing** (`CharacterClothing.ts`) | `LatheGeometry` bell torso, `TorusGeometry` collar/hem/cuff/elbow rings, and primitive `CapsuleGeometry` arms/fingers. | Continuous garment mesh with shoulder gusset, collar opening thickness, sculpted folds, stitched seams, and knit normal/roughness maps. |
| **Rigging** (`buildProceduralChibi.ts`) | Rigid `THREE.Group` transform pivots only — zero `SkinnedMesh`, zero vertex skin weights, no elbow/knee/wrist/finger bending. | Full Blender armature (`Head`, `Neck`, `LeftEye`, `RightEye`, shoulders, elbows, wrists, fingers, `Hair_*` spring bones) + 9 facial shape keys. |

## Why This Requires an External Blender Workflow
This sandbox container does **not** include Blender (`blender: not found`) or an external 3D sculpting/character-generation studio. Adding more Three.js spheres, torus bands, or ribbon tubes cannot cross the quality gap into a game-ready stylized anime character.

## Ready-to-Use GLB Drop-In Integration (Already Wired in Code)
1. **Model Loading & Grounding (`Character3D.tsx`)**:
   - Reads `VITE_CHARACTER_MODEL_URL` and optional `VITE_DRACO_DECODER_PATH` from `.env` across `AuthShell.tsx` and `DashboardPage.tsx`.
   - Displays an accessible non-blurred loading progress overlay (`data-model-loading="true"`).
   - Auto-normalizes exported scale and plants feet flush at `y = 0` via `Box3` (`computeModelFitTransform`).
   - Disposes imported GLB geometries, materials, and textures on unmount, and falls back gracefully if the asset URL fails to load.
2. **Skeletal Rig & Blend-Shape Adapter (`glbRigAdapter.ts`, `CharacterAnimationController.ts`)**:
   - Auto-binds `Head`, `Neck`, `LeftEye`, `RightEye`, and secondary hair bones (`Hair_*`, `Bang_*`, `SideLock_*`, `BackTuft_*`, `Fringe_*`, `Ahoge_*`) for gaze tracking, look-at, and critically-damped spring-bone hair physics layered over `AnimationMixer`.
   - Auto-binds **9 facial morph target channels**: `blink`, `eyeBlinkLeft`, `eyeBlinkRight`, `smile`, `sad`, `curious`, `surprised`, `focused`, `sleepy`.

## Exporting & Activating Your Blender `.glb`
1. Sculpt, retopologize, UV-unwrap, texture, rig, and animate in Blender 4.x targeting the budgets below:
   - Triangles: `<= 35,000` (desktop) / `<= 18,000` (mobile LOD)
   - Textures: `1024×1024` or `512×512` (`sRGB` for albedo/iris, linear for normal/roughness)
   - Animation clips (NLA actions): `Idle`, `Curious`, `CoverEyes`, `Thinking`, `Wave`, `Happy`, `Sad`, `Sitting`
   - Facial shape keys: `blink`, `eyeBlinkLeft`, `eyeBlinkRight`, `smile`, `sad`, `curious`, `surprised`, `focused`, `sleepy`
   - Core bones: `Head`, `Neck`, `LeftEye`, `RightEye`, plus `Hair_*` / `Bang_*` / `SideLock_*` / `BackTuft_*` chains
   - If using Blender cloth simulation on the oversized sweater, bake the simulation to vertex caches / Alembic or shape-key animation before glTF export.
2. Validate and export using the included script:
   ```bash
   blender --background path/to/kiriya_chibi_master.blend --python blender/export_kiriya_glb.py -- \
     --output public/assets/models/kiriya-chibi.glb \
     --draco
   ```
3. Activate in `.env` (no code changes needed):
   ```env
   VITE_CHARACTER_MODEL_URL="/assets/models/kiriya-chibi.glb"
   ```
   (Set `VITE_DRACO_DECODER_PATH` if you export with `--draco` and host decoder WASM files under `/public/draco/`.)
