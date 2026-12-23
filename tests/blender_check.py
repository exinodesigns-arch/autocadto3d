"""Run after the browser test from the repository root with Blender 4.3+."""
from pathlib import Path

import bpy
from mathutils import Vector


def verify(filename, count, expected):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = Path("test-output", filename + ".glb").resolve()
    assert bpy.ops.import_scene.gltf(filepath=str(path)) == {"FINISHED"}
    bpy.context.view_layer.update()
    walls = [obj for obj in bpy.context.scene.objects if obj.name.startswith("Wall ")]
    assert len(walls) == count
    corners = [
        mesh.matrix_world @ Vector(pt)
        for w in walls for mesh in w.children if mesh.type == "MESH"
        for pt in mesh.bound_box
    ]
    dimensions = tuple(
        round(max(axis) - min(axis), 4) for axis in zip(*corners)
    )
    print(filename, len(walls), "wall groups, exterior dimensions in m", dimensions)
    assert dimensions == expected, (filename, dimensions, expected)
    if filename == "Courtyard":
        # Trace across the front door at handle level and above the lintel line.
        deps = bpy.context.evaluated_depsgraph_get()
        def hits(x, z):
            return bpy.context.scene.ray_cast(
                deps, Vector((x, -5, z)), Vector((0, 1, 0)), distance=1
            )[0]
        assert not hits(0.3, 1.05)
        assert hits(0.3, 2.65)
        assert hits(-1.0, 1.05)


verify("Courtyard", 10, (12.2, 9.2, 3.0))
verify("Garden-Studio", 7, (7.5152, 5.6864, 3.0))
verify("Edited", 7, (7.5152, 5.6864, 3.3))
print("Blender checks passed")
