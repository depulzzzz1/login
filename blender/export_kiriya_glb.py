"""
Kiriya Auth — Blender 4.x Character Validation & GLB Export Script

Usage (run locally where Blender 4.x is installed):
  blender --background path/to/kiriya_chibi_master.blend --python blender/export_kiriya_glb.py -- \
      --output public/assets/models/kiriya-chibi.glb \
      --draco

What this script validates before exporting:
  1. Total evaluated triangle count against mobile/desktop budgets (<= 35,000 tris desktop target)
  2. Armature presence and expected core bones (Head, Neck, LeftEye, RightEye, secondary hair bones)
  3. Facial shape keys (blink, eyeBlinkLeft, eyeBlinkRight, smile, sad, curious, surprised, focused, sleepy)
  4. Expected NLA / Action animation clips (Idle, Curious, CoverEyes, Thinking, Wave, Happy, Sad, Sitting)
  5. Exports clean glTF 2.0 binary (.glb) facing +Z with Y-up conversion enabled, tangents/normals, and optional Draco compression.
"""

from __future__ import annotations

import argparse
import os
import sys

try:
    import bpy  # type: ignore
except ImportError:
    print("Error: This script must be run inside Blender (blender --background file.blend --python blender/export_kiriya_glb.py).")
    sys.exit(1)

EXPECTED_CLIPS = ["Idle", "Curious", "CoverEyes", "Thinking", "Wave", "Happy", "Sad", "Sitting"]
EXPECTED_SHAPE_KEYS = [
    "blink",
    "eyeBlinkLeft",
    "eyeBlinkRight",
    "smile",
    "sad",
    "curious",
    "surprised",
    "focused",
    "sleepy",
]
CORE_BONES = ["Head", "Neck", "LeftEye", "RightEye"]
MAX_DESKTOP_TRIS = 35_000
MAX_MOBILE_TRIS = 18_000


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser(description="Validate and export Kiriya chibi GLB for Three.js")
    parser.add_argument("--output", default="public/assets/models/kiriya-chibi.glb", help="Output .glb path")
    parser.add_argument("--draco", action="store_true", help="Enable Draco mesh compression")
    return parser.parse_args(argv)


def audit_scene() -> None:
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total_tris = 0
    armatures = []
    shape_keys_found = set()
    bones_found = set()

    for obj in bpy.data.objects:
        if obj.type == "MESH":
            eval_obj = obj.evaluated_get(depsgraph)
            mesh = eval_obj.to_mesh()
            mesh.calc_loop_triangles()
            total_tris += len(mesh.loop_triangles)
            eval_obj.to_mesh_clear()

            if obj.data.shape_keys and obj.data.shape_keys.key_blocks:
                for kb in obj.data.shape_keys.key_blocks:
                    shape_keys_found.add(kb.name.lower())
        elif obj.type == "ARMATURE":
            armatures.append(obj)
            for bone in obj.data.bones:
                bones_found.add(bone.name.lower())

    print(f"[Audit] Meshes triangle count: {total_tris:,} (desktop budget: <= {MAX_DESKTOP_TRIS:,}, mobile: <= {MAX_MOBILE_TRIS:,})")
    if total_tris > MAX_DESKTOP_TRIS:
        print(f"[Warn] Triangle count exceeds {MAX_DESKTOP_TRIS:,}. Consider decimation/retopology for web performance.")

    if not armatures:
        print("[Warn] No Armature object found! Character will not support skeletal deformation.")
    else:
        missing_bones = [b for b in CORE_BONES if not any(b.lower() in f for f in bones_found)]
        hair_bones = [f for f in bones_found if any(k in f for k in ("hair", "bang", "sidelock", "backtuft"))]
        print(f"[Audit] Armatures: {len(armatures)} | Hair secondary bones detected: {len(hair_bones)}")
        if missing_bones:
            print(f"[Warn] Missing recommended gaze/head bones: {', '.join(missing_bones)}")

    missing_keys = [k for k in EXPECTED_SHAPE_KEYS if not any(k.lower() in f for f in shape_keys_found)]
    print(f"[Audit] Facial shape keys detected: {len(shape_keys_found)}")
    if missing_keys:
        print(f"[Warn] Missing recommended facial shape keys: {', '.join(missing_keys)}")

    action_names = [a.name for a in bpy.data.actions]
    missing_clips = [c for c in EXPECTED_CLIPS if not any(c.lower() in a.lower() for a in action_names)]
    print(f"[Audit] Actions found: {action_names}")
    if missing_clips:
        print(f"[Warn] Missing recommended animation clips: {', '.join(missing_clips)}")


def export_glb(output_path: str, use_draco: bool) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)

    export_kwargs = {
        "filepath": output_path,
        "export_format": "GLB",
        "export_yup": True,
        "export_apply": False,  # Preserve modifiers/shape keys; bake cloth modifiers separately if needed
        "export_texcoords": True,
        "export_normals": True,
        "export_tangents": True,
        "export_materials": "EXPORT",
        "export_skins": True,
        "export_morph": True,
        "export_morph_normal": True,
        "export_animations": True,
        "export_nla_strips": True,
        "export_frame_range": False,
        "export_draco_mesh_compression_enable": use_draco,
    }
    if use_draco:
        export_kwargs["export_draco_mesh_compression_level"] = 6

    bpy.ops.export_scene.gltf(**export_kwargs)
    size_mb = os.path.getsize(output_path) / (1024 * 1024)
    print(f"[Export] Wrote {output_path} ({size_mb:.2f} MB)")


def main() -> None:
    args = parse_args()
    audit_scene()
    export_glb(args.output, args.draco)


if __name__ == "__main__":
    main()
