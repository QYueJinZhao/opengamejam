"""Build the web models from the original local GLBs using Blender 5.2."""

from pathlib import Path
from argparse import ArgumentParser
import math
import sys

import bpy
from mathutils import Matrix, Vector


TRIPO = "Tripo3D-v1.0"
MESHY = "Meshy-T2.5-v1.0"
TRACK_MODELS = (
    ("traffic_sedan", TRIPO, "同向小轿车", 1000, -90),
    ("traffic_bus", TRIPO, "印度彩绘大巴", 1200, -90),
    ("item_fare_bill", TRIPO, "车费大钞叠", 340, 0),
    ("item_turbo_can", MESHY, "氮气涡轮罐", 405, 0),
    ("item_time_bonus", MESHY, "悬浮减秒时钟", 420, 0),
    ("acc_helmet", MESHY, "安全帽挂件", 149, 0),
    ("acc_strawhat", MESHY, "草帽挂件", 149, 0),
    ("acc_cap", MESHY, "鸭舌帽挂件", 149, 0),
    ("acc_backpack", MESHY, "双肩通勤包", 149, 0),
    ("acc_briefcase", MESHY, "商务公文包", 149, 0),
)


def import_model(path):
    existing = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return set(bpy.data.objects) - existing


def triangle_count(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


def prepare_geometry(obj, triangle_limit):
    bpy.context.view_layer.objects.active = obj
    tris = triangle_count(obj)
    if tris > triangle_limit:
        modifier = obj.modifiers.new("Web triangle budget", "DECIMATE")
        modifier.ratio = triangle_limit / tris
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.context.view_layer.objects.active = obj
    for material in obj.data.materials:
        for node in material.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED":
                node.inputs["Metallic"].default_value = 0
                node.inputs["Roughness"].default_value = 0.85
            if node.type == "TEX_IMAGE" and node.image and max(node.image.size) > 256:
                node.image.scale(256, 256)
                node.image.pack()
    print(f"{obj.name}: {triangle_count(obj)} triangles")


def normalize_static(obj, yaw):
    transform = Matrix.Rotation(math.radians(yaw), 4, "Z") @ obj.matrix_world
    obj.data.transform(transform)
    obj.parent = None
    obj.matrix_world = Matrix.Identity(4)
    positions = [vert.co for vert in obj.data.vertices]
    minimum = Vector(min(p[i] for p in positions) for i in range(3))
    maximum = Vector(max(p[i] for p in positions) for i in range(3))
    origin = (minimum + maximum) / 2
    origin.z = minimum.z
    obj.data.transform(Matrix.Translation(-origin))


def export_model(path, animated=False):
    if path.exists():
        raise FileExistsError(path)
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        export_image_format="JPEG",
        export_jpeg_quality=85,
        export_yup=True,
        export_animations=animated,
        export_animation_mode="NLA_TRACKS",
        export_frame_step=2,
        export_optimize_animation_size=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
    )


def prepare_static(path, name, triangle_limit, yaw):
    objects = import_model(path)
    obj, = (candidate for candidate in objects if candidate.type == "MESH")
    obj.name = name
    normalize_static(obj, yaw)
    for other in objects - {obj}:
        bpy.data.objects.remove(other, do_unlink=True)
    prepare_geometry(obj, triangle_limit)


def main():
    cli = ArgumentParser()
    cli.add_argument("source", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--cow", type=Path, help="Import a single approved four-legged cow GLB")
    cli.add_argument("--cow-yaw", type=float, default=0, help="Rotation around the Blender Z axis in degrees")
    args = cli.parse_args(sys.argv[sys.argv.index("--") + 1:])
    out = args.output.resolve()
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if args.cow:
        prepare_static(args.cow.resolve(), "npc_sacred_cow", 1200, args.cow_yaw)
        export_model(out / "npc_sacred_cow.glb")
        return

    for name, family, title, triangle_limit, yaw in TRACK_MODELS:
        prepare_static(args.source.resolve() / family / f"{title}.glb", name, triangle_limit, yaw)
    export_model(out / "track_kit.glb")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects = import_model(args.source.resolve() / TRIPO / "统一标准通勤乘客.glb")
    obj, = (candidate for candidate in objects if any(m.type == "ARMATURE" for m in candidate.modifiers))
    prepare_geometry(obj, 1780)
    export_model(out / "char_commuter.glb", animated=True)


if __name__ == "__main__":
    main()
