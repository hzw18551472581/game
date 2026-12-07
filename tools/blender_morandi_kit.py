#!/usr/bin/env python3
"""
Shared Blender 4.3 Official Design Style Bible Kit for 《视界几何 3D》
Follows .agents/rules/glb-modeling.md Section 0:
  C4D / OC Render, isometric Escher illusion floating islands, Roman colonnades & stairs,
  gilded brass mechanisms, fluffy clay clouds, soft diffuse warm light, low-saturation
  Morandi macaron soft-clay palette:
    - 奶油米 (Cream Rice):       #fdf2dc / #f0dec0 / #dfc9a6
    - 浅薄荷灰绿 (Mint Gray-Green): #bed8cc / #9ec3b4 / #84ae9e
    - 蜜桃珊瑚橙 (Peach Coral):     #ef9e7e / #df8a6c
    - 点缀鎏金 (Gilded Gold):       #f0c35a / #f9cf58
    - 柔化砂岩 (Soft Sandstone):    #dcb286
    - 莫兰迪灰紫 (Morandi Slate):   #b8b2cf (for iconic corner turrets in L2/L3)
"""
import os
import math
import bpy
import bmesh
from mathutils import Vector

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_DIR = os.path.join(ROOT_DIR, "subpackages", "models")
BLEND_DIR = os.path.join(ROOT_DIR, "assets", "blend")
RENDER_DIR = os.path.join(ROOT_DIR, "assets", "blend", "renders")
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(BLEND_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)


def t2b(x, y, z):
    """Three.js (Y-up) -> Blender (Z-up) so glTF export_yup=True lands at exact (x, y, z)."""
    return Vector((x, -z, y))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_str):
    h = hex_str.lstrip("#")
    return (
        srgb_to_linear(int(h[0:2], 16) / 255.0),
        srgb_to_linear(int(h[2:4], 16) / 255.0),
        srgb_to_linear(int(h[4:6], 16) / 255.0),
        1.0,
    )


def make_pbr_mat(name, hex_color, roughness=0.84, metallic=0.0, ao_strength=0.30, emissive_hex=None, emissive_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    rgba = hex_rgba(hex_color)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emissive_hex and emissive_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(emissive_hex)
        bsdf.inputs["Emission Strength"].default_value = emissive_strength
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 1.0
    ao.inputs["Color"].default_value = rgba
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = ao_strength
    mix.inputs["A"].default_value = rgba
    nt.links.new(ao.outputs["AO"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mat["hex_color"] = hex_color
    mat["pbr_roughness"] = roughness
    mat["pbr_metallic"] = metallic
    mat["pbr_emissive_hex"] = emissive_hex or ""
    mat["pbr_emissive_strength"] = emissive_strength
    return mat


def make_gltf_clean_mat(name, hex_color, roughness=0.84, metallic=0.0, emissive_hex="", emissive_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = hex_rgba(hex_color)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emissive_hex and emissive_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(emissive_hex)
        bsdf.inputs["Emission Strength"].default_value = emissive_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_morandi_palette():
    """Returns the canonical Official Design Style Bible material dictionary."""
    return {
        "cream":      make_pbr_mat("Mat_CreamSandstone", "#f0dec0", roughness=0.86, metallic=0.0, ao_strength=0.30),
        "cream_top":  make_pbr_mat("Mat_CreamTop",       "#fdf2dc", roughness=0.82, metallic=0.0, ao_strength=0.22),
        "masonry":    make_pbr_mat("Mat_AshlarMasonry",  "#dfc9a6", roughness=0.88, metallic=0.0, ao_strength=0.34),
        "sage":       make_pbr_mat("Mat_CeladonSage",    "#9ec3b4", roughness=0.84, metallic=0.0, ao_strength=0.30),
        "sage_top":   make_pbr_mat("Mat_CeladonTop",     "#bed8cc", roughness=0.80, metallic=0.0, ao_strength=0.22),
        "sage_deep":  make_pbr_mat("Mat_CeladonDeep",    "#84ae9e", roughness=0.84, metallic=0.0, ao_strength=0.32),
        "terra":      make_pbr_mat("Mat_PeachTerracotta","#ef9e7e", roughness=0.82, metallic=0.01, ao_strength=0.28),
        "terra_deep": make_pbr_mat("Mat_TerracottaDeep", "#df8a6c", roughness=0.84, metallic=0.01, ao_strength=0.32),
        "brass":      make_pbr_mat("Mat_ChampagneBrass", "#f0c35a", roughness=0.26, metallic=0.34, ao_strength=0.16, emissive_hex="#c68e28", emissive_strength=0.10),
        "sun":        make_pbr_mat("Mat_SunGoldButton",  "#f9cf58", roughness=0.24, metallic=0.26, ao_strength=0.14, emissive_hex="#e29c26", emissive_strength=0.22),
        "rock":       make_pbr_mat("Mat_SandstoneCliff", "#dcb286", roughness=0.90, metallic=0.0, ao_strength=0.34),
        "lavender":   make_pbr_mat("Mat_MorandiSlate",   "#b8b2cf", roughness=0.84, metallic=0.0, ao_strength=0.28),
        "recess":     make_pbr_mat("Mat_WarmRecess",     "#9a8b8c", roughness=0.92, metallic=0.0, ao_strength=0.20),
        "cloud":      make_pbr_mat("Mat_FluffyCloud",    "#fffdf9", roughness=0.92, metallic=0.0, ao_strength=0.16),
    }


def setup_cycles_scene():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 560
    scene.render.resolution_y = 720
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"

    world = bpy.data.worlds.new("MorandiDawnWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = hex_rgba("#d8e6f0")
    bg.inputs["Strength"].default_value = 0.72
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    sun_data = bpy.data.lights.new("SunKey", type="SUN")
    sun_data.energy = 2.6
    sun_data.color = (1.0, 0.94, 0.84)
    sun_data.angle = math.radians(8.0)
    sun_obj = bpy.data.objects.new("SunKey", sun_data)
    sun_obj.rotation_euler = (math.radians(48), math.radians(16), math.radians(32))
    scene.collection.objects.link(sun_obj)


def create_collection(name):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def link_obj(obj, col):
    col.objects.link(obj)
    return obj


def set_flat_or_bevel(obj, bevel_w=0.026, segments=1, smooth=False):
    if bevel_w > 0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel_w
        mod.segments = segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(32)
        mod.harden_normals = False
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True


def add_box(col, name, cx, cy, cz, sx, sy, sz, mat, bevel=0.022, segs=1, rot_y=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(cx, cy, cz)
    if rot_y != 0.0:
        obj.rotation_euler = (0.0, 0.0, rot_y)
    obj.data.materials.append(mat)
    # Skip bevel on thin/small decorative trims & posts to keep GLB triangle count & subpackage size lean
    min_dim = min(sx, sy, sz)
    eff_bevel = 0.0 if min_dim < 0.16 else min(bevel, min_dim * 0.20)
    set_flat_or_bevel(obj, bevel_w=eff_bevel, segments=segs)
    return link_obj(obj, col)


def add_cylinder(col, name, cx, cy, cz, r_top, r_bot, height, mat, segs=12, rot_euler=(0, 0, 0), smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=height
    )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(cx, cy, cz)
    obj.rotation_euler = rot_euler
    obj.data.materials.append(mat)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    return link_obj(obj, col)


def add_pyramid(col, name, cx, cy_base, cz, radius, height, mat, sides=4, rot_z=math.pi / 4.0):
    """Creates a clean solid pyramid / conical roof sitting at y = cy_base."""
    return add_cylinder(
        col, name, cx, cy_base + height * 0.5, cz,
        0.015, radius, height, mat, segs=sides, rot_euler=(0, 0, rot_z), smooth=(sides >= 10)
    )


def add_inverted_corbel(col, name, cx, cy_top, cz, radius, height, mat, sides=4, rot_z=math.pi / 4.0):
    """Creates an inverted stepped/tapered corbel hanging below y = cy_top."""
    return add_cylinder(
        col, name, cx, cy_top - height * 0.5, cz,
        radius, 0.03, height, mat, segs=sides, rot_euler=(0, 0, rot_z), smooth=(sides >= 10)
    )


def add_dome(col, name, cx, cy, cz, radius, mat, u_segs=14, v_segs=6, flat=False):
    bm = bmesh.new()
    verts_rings = []
    for vi in range(v_segs + 1):
        phi = (vi / v_segs) * (math.pi * 0.52)
        z_local = math.sin(phi) * radius
        r_ring = math.cos(phi) * radius
        if vi == v_segs:
            verts_rings.append([bm.verts.new((0, 0, radius))])
        else:
            ring = []
            for ui in range(u_segs):
                th = (ui / u_segs) * math.pi * 2
                ring.append(bm.verts.new((math.cos(th) * r_ring, math.sin(th) * r_ring, z_local)))
            verts_rings.append(ring)
    for vi in range(v_segs - 1):
        r0, r1 = verts_rings[vi], verts_rings[vi + 1]
        for ui in range(u_segs):
            u2 = (ui + 1) % u_segs
            bm.faces.new((r0[ui], r0[u2], r1[u2], r1[ui]))
    top_v = verts_rings[-1][0]
    last_ring = verts_rings[-2]
    for ui in range(u_segs):
        u2 = (ui + 1) % u_segs
        bm.faces.new((last_ring[ui], last_ring[u2], top_v))
    bm.faces.new(list(reversed(verts_rings[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(cx, cy, cz)
    obj.data.materials.append(mat)
    if not flat:
        for p in obj.data.polygons:
            p.use_smooth = True
    return link_obj(obj, col)


def add_stair_flight(col, name, cx, y_low, cz, direction, mat_step, mat_side=None, steps=6, width=0.98, run=1.0, rise=1.0):
    objs = []
    step_run = run / steps
    step_rise = rise / steps
    for i in range(steps):
        h_i = (i + 1) * step_rise
        cy_i = y_low + h_i * 0.5
        offset = -run * 0.5 + (i + 0.5) * step_run
        if direction == "z+":
            sx, sz = width, step_run + 0.008
            px, pz = cx, cz + offset
        elif direction == "z-":
            sx, sz = width, step_run + 0.008
            px, pz = cx, cz - offset
        elif direction == "x+":
            sx, sz = step_run + 0.008, width
            px, pz = cx + offset, cz
        else:
            sx, sz = step_run + 0.008, width
            px, pz = cx - offset, cz
        objs.append(add_box(col, f"{name}_step_{i}", px, cy_i, pz, sx, h_i, sz, mat_step, bevel=0.0, segs=1))
    return objs


def add_hollow_arch_bay(col, name, cx, y_base, cz, bay_w, total_h, arch_r, arch_spring_h, depth, mat, axis="x"):
    """Clean low-poly solid hollow Roman arch bay (100% quad perimeter, zero hidden internal faces)."""
    bm = bmesh.new()
    half_w = bay_w * 0.5
    half_d = depth * 0.5
    r = min(arch_r, half_w - 0.06)
    arc_segs = 6

    def to_3d(u, v, d):
        return (u, -d, v) if axis == "x" else (d, -u, v)

    arc_pts = [(-r, 0.0)]
    for i in range(arc_segs + 1):
        ang = math.pi * (1.0 - i / arc_segs)
        arc_pts.append((math.cos(ang) * r, arch_spring_h + math.sin(ang) * r))
    arc_pts.append((r, 0.0))

    outer_pts = [(-half_w, 0.0), (-half_w, arch_spring_h)]
    for i in range(1, arc_segs):
        t = i / arc_segs
        outer_pts.append((-half_w + bay_w * t, total_h))
    outer_pts.append((half_w, arch_spring_h))
    outer_pts.append((half_w, 0.0))

    n = len(arc_pts)
    f_in = [bm.verts.new(to_3d(u, v, half_d)) for (u, v) in arc_pts]
    f_out = [bm.verts.new(to_3d(u, v, half_d)) for (u, v) in outer_pts]
    b_in = [bm.verts.new(to_3d(u, v, -half_d)) for (u, v) in arc_pts]
    b_out = [bm.verts.new(to_3d(u, v, -half_d)) for (u, v) in outer_pts]

    for i in range(n - 1):
        bm.faces.new((f_out[i], f_out[i + 1], f_in[i + 1], f_in[i]))
        bm.faces.new((b_in[i], b_in[i + 1], b_out[i + 1], b_out[i]))
        bm.faces.new((f_in[i], f_in[i + 1], b_in[i + 1], b_in[i]))
        bm.faces.new((b_out[i], b_out[i + 1], f_out[i + 1], f_out[i]))

    bm.faces.new((f_out[0], f_in[0], b_in[0], b_out[0]))
    bm.faces.new((f_in[-1], f_out[-1], b_out[-1], b_in[-1]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(cx, y_base, cz)
    obj.data.materials.append(mat)
    return link_obj(obj, col)


def add_colonnade(col, name, cx, y_base, cz, count, bay_w, total_h, arch_r, spring_h, depth, mat, axis="x"):
    objs = []
    start = -((count - 1) * bay_w) * 0.5
    for i in range(count):
        off = start + i * bay_w
        px, pz = (cx + off, cz) if axis == "x" else (cx, cz + off)
        objs.append(add_hollow_arch_bay(col, f"{name}_bay_{i}", px, y_base, pz, bay_w, total_h, arch_r, spring_h, depth, mat, axis=axis))
    return objs


def add_spoked_wheel(col, name, cx, cy, cz, radius, mat, axis="z"):
    objs = []
    bm = bmesh.new()
    segs = 14
    tube_r = 0.042
    t_segs = 6
    rings = []
    for i in range(segs):
        a = (i / segs) * math.pi * 2
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for j in range(t_segs):
            b = (j / t_segs) * math.pi * 2
            rr = radius + math.cos(b) * tube_r
            zz = math.sin(b) * tube_r
            if axis == "z":
                pt = (ca * rr, zz, sa * rr)
            else:
                pt = (zz, ca * rr, sa * rr)
            ring.append(bm.verts.new(pt))
        rings.append(ring)
    for i in range(segs):
        r0, r1 = rings[i], rings[(i + 1) % segs]
        for j in range(t_segs):
            j2 = (j + 1) % t_segs
            bm.faces.new((r0[j], r1[j], r1[j2], r0[j2]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f"{name}_rim")
    bm.to_mesh(mesh)
    bm.free()
    rim_obj = bpy.data.objects.new(f"{name}_rim", mesh)
    rim_obj.location = t2b(cx, cy, cz)
    rim_obj.data.materials.append(mat)
    for p in rim_obj.data.polygons:
        p.use_smooth = True
    objs.append(link_obj(rim_obj, col))

    for k in range(3):
        ang = k * (math.pi / 3.0)
        rot = (0, ang, 0) if axis == "z" else (ang, 0, 0)
        objs.append(add_cylinder(col, f"{name}_spk_{k}", cx, cy, cz, 0.024, 0.024, radius * 1.92, mat, segs=6, rot_euler=rot))
    hub_rot = (math.pi * 0.5, 0, 0) if axis == "z" else (0, math.pi * 0.5, 0)
    objs.append(add_cylinder(col, f"{name}_hub", cx, cy, cz, 0.085, 0.085, 0.14, mat, segs=10, rot_euler=hub_rot))
    return objs


def add_faceted_cliff(col, name, cx, top_y, cz, rx, rz, depth, mat, seed=0):
    bm = bmesh.new()
    rings_spec = [
        (0.0, 1.00, 1.00),
        (-depth * 0.22, 0.94, 0.94),
        (-depth * 0.55, 0.64, 0.62),
        (-depth * 0.84, 0.28, 0.26),
    ]
    n_sides = 8
    rings = []
    for ri, (dy, sx, sz) in enumerate(rings_spec):
        ring = []
        for si in range(n_sides):
            ang = (si / n_sides) * math.pi * 2 + seed * 0.6 + ri * 0.14
            jitter = 1.0 + 0.13 * math.sin(ang * 3.0 + seed * 1.7 + ri * 1.3)
            vx = math.cos(ang) * rx * sx * jitter
            vy = -math.sin(ang) * rz * sz * jitter
            vz = dy + (0.0 if ri == 0 else 0.07 * math.cos(ang * 2.0 + seed))
            ring.append(bm.verts.new((vx, vy, vz)))
        rings.append(ring)
    top_center = bm.verts.new((0.0, 0.0, 0.0))
    bot_tip = bm.verts.new((0.04 * math.sin(seed), 0.04 * math.cos(seed), -depth))
    for si in range(n_sides):
        s2 = (si + 1) % n_sides
        bm.faces.new((top_center, rings[0][si], rings[0][s2]))
    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for si in range(n_sides):
            s2 = (si + 1) % n_sides
            bm.faces.new((r0[si], r1[si], r1[s2], r0[s2]))
    last_r = rings[-1]
    for si in range(n_sides):
        s2 = (si + 1) % n_sides
        bm.faces.new((last_r[si], bot_tip, last_r[s2]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(cx, top_y, cz)
    obj.data.materials.append(mat)
    return link_obj(obj, col)


def add_cloud_cluster(col, name, cx, cy, cz, scale=1.0, mat=None, seed=1):
    puffs = [
        (0.0, 0.08, 0.0, 0.60),
        (-0.54, -0.04, 0.12, 0.44),
        (0.55, -0.02, -0.10, 0.46),
        (-0.20, 0.02, -0.40, 0.40),
        (0.26, -0.06, 0.40, 0.38),
    ]
    objs = []
    ang = seed * 0.85
    for i, (px, py, pz, r) in enumerate(puffs):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r * scale)
        for v in bm.verts:
            if v.co.z < 0:
                v.co.z *= 0.66
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(f"{name}_p{i}")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(f"{name}_p{i}", mesh)
        rx = px * math.cos(ang) - pz * math.sin(ang)
        rz = px * math.sin(ang) + pz * math.cos(ang)
        obj.location = t2b(cx + rx * scale, cy + py * scale, cz + rz * scale)
        obj.data.materials.append(mat)
        for p in obj.data.polygons:
            p.use_smooth = True
        objs.append(link_obj(obj, col))
    return objs


def add_tile_block(col, name, x, y, z, side_mat, top_mat, pillar_h=0.46, bevel=0.024):
    """Standard walkable tile with top walkable face strictly at y + 0.50."""
    add_box(col, f"{name}_body", x, y + 0.46 - pillar_h * 0.5, z, 0.98, pillar_h, 0.98, side_mat, bevel=bevel)
    add_box(col, f"{name}_top",  x, y + 0.47, z, 1.03, 0.08, 1.03, top_mat, bevel=0.015)


def add_square_corner_tower(col, name, cx, y_base, cz, height, pal, with_terrace=False):
    """Sculpted Morandi square turret with soft lavender pyramid cap & gilded finial."""
    add_box(col, f"{name}_shaft", cx, y_base + height * 0.5, cz, 0.72, height, 0.72, pal["cream"], bevel=0.022)
    add_box(col, f"{name}_band",  cx, y_base + height * 0.85, cz, 0.78, 0.12, 0.78, pal["terra"], bevel=0.014)
    add_box(col, f"{name}_eave",  cx, y_base + height + 0.05, cz, 0.86, 0.10, 0.86, pal["cream_top"], bevel=0.016)
    add_pyramid(col, f"{name}_roof", cx, y_base + height + 0.10, cz, 0.62, 0.82, pal["lavender"], sides=4)
    add_cylinder(col, f"{name}_fin", cx, y_base + height + 0.98, cz, 0.02, 0.055, 0.16, pal["brass"], segs=8)
    if with_terrace:
        add_box(col, f"{name}_balc", cx, y_base + height * 0.45, cz, 0.92, 0.12, 0.92, pal["sage_top"], bevel=0.016)


def add_conical_turret(col, name, cx, y_base, cz, radius, height, pal, roof_key="lavender"):
    """Slender cylindrical Morandi turret with conical roof & gilded finial."""
    add_cylinder(col, f"{name}_shaft", cx, y_base + height * 0.5, cz, radius * 0.92, radius, height, pal["cream"], segs=12)
    add_cylinder(col, f"{name}_collar", cx, y_base + height, cz, radius * 1.12, radius * 1.04, 0.12, pal["cream_top"], segs=12)
    add_pyramid(col, f"{name}_cone", cx, y_base + height + 0.06, cz, radius * 1.16, radius * 2.15, pal[roof_key], sides=12, rot_z=0.0)
    add_cylinder(col, f"{name}_fin", cx, y_base + height + 0.06 + radius * 2.18, cz, 0.015, 0.045, 0.15, pal["brass"], segs=8)


def bake_vertex_ao_for_collection(col):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    scene = bpy.context.scene
    dirs = [
        Vector((0, 0, 1)),
        Vector((0.7, 0.0, 0.7)), Vector((-0.7, 0.0, 0.7)),
        Vector((0.0, 0.7, 0.7)), Vector((0.0, -0.7, 0.7)),
        Vector((0.55, 0.55, 0.6)), Vector((-0.55, 0.55, 0.6)),
        Vector((0.55, -0.55, 0.6)), Vector((-0.55, -0.55, 0.6)),
    ]
    for obj in col.objects:
        if obj.type != "MESH":
            continue
        mesh = obj.data
        vcol = mesh.color_attributes.get("Col")
        if vcol is None:
            vcol = mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
        mesh.color_attributes.active_color = vcol
        mw = obj.matrix_world
        mw_n = mw.to_3x3().inverted_safe().transposed()
        v_ao = {}
        for v in mesh.vertices:
            wp = mw @ v.co
            wn = (mw_n @ v.normal).normalized()
            if wn.length < 1e-4:
                v_ao[v.index] = 1.0
                continue
            up = Vector((0, 0, 1)) if abs(wn.z) < 0.9 else Vector((1, 0, 0))
            t1 = wn.cross(up).normalized()
            t2 = wn.cross(t1).normalized()
            occ = 0.0
            for d in dirs:
                rd = (t1 * d.x + t2 * d.y + wn * d.z).normalized()
                hit, loc, _, _, _, _ = scene.ray_cast(depsgraph, wp + wn * 0.015, rd, distance=1.20)
                if hit:
                    dist = (loc - wp).length
                    occ += max(0.0, 1.0 - dist / 1.20)
            v_ao[v.index] = max(0.70, 1.0 - (occ / len(dirs)) * 0.44)
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                vi = mesh.loops[li].vertex_index
                a = v_ao.get(vi, 1.0)
                vcol.data[li].color = (min(1.0, a * 1.02), a * 0.995 + 0.005 * a, a * 0.97 + 0.03 * a * a, 1.0)


def generate_box_uvs(mesh, uv_scale=0.42):
    uv_layer = mesh.uv_layers.active or mesh.uv_layers.new(name="UVMap")
    mesh.uv_layers.active = uv_layer
    for poly in mesh.polygons:
        nx, ny, nz = abs(poly.normal.x), abs(poly.normal.y), abs(poly.normal.z)
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            if nz >= nx and nz >= ny:
                u, w = v.x * uv_scale, v.y * uv_scale
            elif nx >= ny and nx >= nz:
                u, w = v.y * uv_scale, v.z * uv_scale
            else:
                u, w = v.x * uv_scale, v.z * uv_scale
            uv_layer.data[li].uv = (u, w)


def apply_and_join_collection(col, target_name, origin_three=(0.0, 0.0, 0.0), bake_ao=True):
    bpy.ops.object.select_all(action="DESELECT")
    mesh_objs = [o for o in col.objects if o.type == "MESH"]
    if not mesh_objs:
        return None
    for o in mesh_objs:
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        for mod in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
        o.select_set(False)
    if bake_ao:
        bake_vertex_ao_for_collection(col)

    clean_cache = {}
    for o in mesh_objs:
        for slot_i, m in enumerate(o.data.materials):
            if m and "hex_color" in m:
                key = m.name + "_gltf"
                if key not in clean_cache:
                    clean_cache[key] = make_gltf_clean_mat(
                        key, m["hex_color"], m["pbr_roughness"], m["pbr_metallic"],
                        m.get("pbr_emissive_hex", ""), m.get("pbr_emissive_strength", 0.0),
                    )
                o.data.materials[slot_i] = clean_cache[key]

    clones = []
    for o in mesh_objs:
        c = o.copy()
        c.data = o.data.copy()
        bpy.context.scene.collection.objects.link(c)
        clones.append(c)

    bpy.ops.object.select_all(action="DESELECT")
    for c in clones:
        c.select_set(True)
    bpy.context.view_layer.objects.active = clones[0]
    if len(clones) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = target_name

    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    generate_box_uvs(joined.data, uv_scale=0.42)
    pivot_b = t2b(*origin_three)
    for v in joined.data.vertices:
        v.co -= pivot_b
    joined.data.update()
    joined.location = (0.0, 0.0, 0.0)
    return joined


def export_obj_to_glb(obj, filename):
    out_path = os.path.join(MODELS_DIR, filename)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_texcoords=True,
    )
    tri_cnt = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    sz_kb = os.path.getsize(out_path) / 1024.0
    print(f"[EXPORT] {filename}: {tri_cnt} tris, {sz_kb:.1f} KB")
    return out_path


def render_4_angles(prefix, center_three, ortho_scale=17.5):
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.new("VerifyCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam_obj = bpy.data.objects.new("VerifyCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    target_b = t2b(*center_three)
    for label, sdir in [("225", (-1, 1, -1)), ("135", (-1, 1, 1)), ("315", (1, 1, -1)), ("045", (1, 1, 1))]:
        cam_t = Vector(center_three) + Vector(sdir).normalized() * 34.0
        cam_b = t2b(cam_t.x, cam_t.y, cam_t.z)
        cam_obj.location = cam_b
        cam_obj.rotation_euler = (target_b - cam_b).normalized().to_track_quat("-Z", "Y").to_euler()
        out_png = os.path.join(RENDER_DIR, f"{prefix}_blender_{label}.png")
        scene.render.filepath = out_png
        bpy.ops.render.render(write_still=True)
        print(f"[RENDER] {out_png}")

    bpy.data.objects.remove(cam_obj, do_unlink=True)
