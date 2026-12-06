#!/usr/bin/env python3
"""
Blender 4.3 headless script:
Bakes lightweight 256px Cycles-lit (Dawn GI + AO) floating rock/cliff .glb bases
for Levels 1, 2, 3, and 4 into subpackages/models/.
"""
import os
import math
import bpy
import bmesh

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "subpackages", "models"))
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_cycles_dawn_world():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 2
    scene.cycles.diffuse_bounces = 1

    world = bpy.data.worlds.new("DawnWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.85

    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.98, 0.80, 0.70, 1.0)
    ramp.color_ramp.elements[1].position = 0.65
    ramp.color_ramp.elements[1].color = (0.68, 0.86, 0.98, 1.0)

    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    sun_data = bpy.data.lights.new("DawnSun", type="SUN")
    sun_data.energy = 2.1
    sun_data.angle = math.radians(18.0)
    sun_data.color = (1.0, 0.92, 0.78)
    sun_obj = bpy.data.objects.new("DawnSun", sun_data)
    sun_obj.rotation_euler = (math.radians(48), math.radians(-18), math.radians(-35))
    scene.collection.objects.link(sun_obj)


def make_sandstone_bake_material(name, base_rgb):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.90
    bsdf.inputs["Metallic"].default_value = 0.02

    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.8
    noise.inputs["Detail"].default_value = 4.0
    noise.inputs["Roughness"].default_value = 0.65

    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 6
    ao.inputs["Distance"].default_value = 1.6

    mix_strata = nt.nodes.new("ShaderNodeMix")
    mix_strata.data_type = "RGBA"
    mix_strata.inputs["A"].default_value = (base_rgb[0] * 0.82, base_rgb[1] * 0.78, base_rgb[2] * 0.74, 1.0)
    mix_strata.inputs["B"].default_value = (min(1.0, base_rgb[0] * 1.12), min(1.0, base_rgb[1] * 1.10), min(1.0, base_rgb[2] * 1.08), 1.0)

    mix_ao = nt.nodes.new("ShaderNodeMix")
    mix_ao.data_type = "RGBA"
    mix_ao.blend_type = "MULTIPLY"
    mix_ao.inputs["Factor"].default_value = 0.62

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.04

    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], mix_strata.inputs["Factor"])
    nt.links.new(mix_strata.outputs["Result"], mix_ao.inputs["A"])
    nt.links.new(ao.outputs["Color"], mix_ao.inputs["B"])
    nt.links.new(mix_ao.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_sculpted_island_obj(name, rx_top, rz_top, height, radial_segs=14, height_segs=6, seed=1.0):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    rings = []
    for iy in range(height_segs + 1):
        t = iy / height_segs
        z = -t * height
        profile = 1.0 - (t ** 1.35) * 0.62
        if iy == 1:
            profile *= 1.03
        elif iy == 3:
            profile *= 0.94

        ring = []
        for ir in range(radial_segs):
            ang = (ir / radial_segs) * math.tau
            ridge = (1.0 if ir % 2 == 0 else -0.80) * 0.085
            h_val = math.sin((ir + seed * 11.0) * 127.1 + (iy * 7.0 + seed) * 311.7) * 43758.5453
            jitter = (h_val - math.floor(h_val) - 0.5) * 0.16
            damp = 0.20 if iy == 0 else 1.0
            rx = rx_top * profile * (1.0 + (ridge + jitter) * damp)
            rz = rz_top * profile * (1.0 + (ridge + jitter) * damp)
            v = bm.verts.new((math.cos(ang) * rx, math.sin(ang) * rz, z))
            ring.append(v)
        rings.append(ring)

    bm.verts.ensure_lookup_table()
    for y0 in range(height_segs):
        for s0 in range(radial_segs):
            s1 = (s0 + 1) % radial_segs
            bm.faces.new((rings[y0][s0], rings[y0 + 1][s0], rings[y0 + 1][s1], rings[y0][s1]))

    top_c = bm.verts.new((0.0, 0.0, 0.0))
    for ts in range(radial_segs):
        ts1 = (ts + 1) % radial_segs
        bm.faces.new((top_c, rings[0][ts], rings[0][ts1]))

    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = False
    return obj


def smart_uv_and_bake(obj, mat, img_name, res=256):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")

    obj.data.materials.append(mat)
    bake_img = bpy.data.images.new(img_name, width=res, height=res)
    nt = mat.node_tree
    img_node = nt.nodes.new("ShaderNodeTexImage")
    img_node.image = bake_img
    nt.nodes.active = img_node

    bpy.ops.object.bake(type="COMBINED", margin=4, use_clear=True)

    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.88
    bsdf.inputs["Metallic"].default_value = 0.02
    tex_node = nt.nodes.new("ShaderNodeTexImage")

    tmp_jpg = os.path.join(OUT_DIR, f"_{img_name}.jpg")
    bake_img.filepath_raw = tmp_jpg
    bake_img.file_format = "JPEG"
    bpy.context.scene.render.image_settings.file_format = "JPEG"
    bpy.context.scene.render.image_settings.quality = 82
    bake_img.save_render(tmp_jpg)
    packed_img = bpy.data.images.load(tmp_jpg)
    packed_img.pack()
    tex_node.image = packed_img
    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    if os.path.exists(tmp_jpg):
        os.remove(tmp_jpg)


def export_glb(obj, out_path):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=82,
    )
    bpy.data.objects.remove(obj, do_unlink=True)


def main():
    clear_scene()
    setup_cycles_dawn_world()

    specs = [
        ("lv1_plinth_cliff.glb", 2.4, 3.2, 2.8, 12, 5, 2.1, (0.72, 0.56, 0.42)),
        ("lv2_courtyard_cliff.glb", 3.6, 3.6, 3.1, 14, 5, 4.3, (0.70, 0.52, 0.38)),
        ("lv3_island_cliff.glb", 4.1, 4.1, 3.6, 14, 6, 6.2, (0.68, 0.50, 0.36)),
        ("lv4_island_cliff.glb", 3.9, 3.7, 3.5, 14, 6, 8.5, (0.58, 0.35, 0.19)),
    ]

    for fname, rx, rz, h, r_segs, h_segs, seed, rgb in specs:
        mat = make_sandstone_bake_material(f"Mat_{fname}", rgb)
        obj = create_sculpted_island_obj(fname.replace(".glb", ""), rx, rz, h, r_segs, h_segs, seed)
        smart_uv_and_bake(obj, mat, f"Bake_{fname}", res=256)
        out_path = os.path.join(OUT_DIR, fname)
        export_glb(obj, out_path)
        print("Blender baked & exported:", fname, os.path.getsize(out_path), "bytes")


if __name__ == "__main__":
    main()
