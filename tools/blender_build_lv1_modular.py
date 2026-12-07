#!/usr/bin/env python3
"""
Blender 4.3 headless modular modeling script for Level 1 Hard (《视界初启》困难模式)
Strictly follows .agents/rules/glb-modeling.md:
- Reference-driven modeling matching level1_dawn_courtyard_concept_1796627167936.jpg
- Modular split assets with exact mechanical pivots/origins (grid-aligned)
- Softly beveled miniature clay-plaster architecture, true hollow arches,
  stepped staircases, double-rail brass slider, ornate golden filigree gate,
  spoked vertical brass crank wheel, sun pressure button, faceted sandstone cliffs,
  and 3-stepped 4-pillared celadon cupola star pavilion
- Enclosed backs/undersides verified across 45° / 135° / 225° / 315° renders
- Exports editable assets/blend/lv1_hard_modular.blend + optimized subpackages/models/*.glb
"""
import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_DIR = os.path.join(ROOT_DIR, "subpackages", "models")
BLEND_DIR = os.path.join(ROOT_DIR, "assets", "blend")
RENDER_DIR = os.environ.get(
    "LV1_RENDER_DIR",
    os.path.join(ROOT_DIR, "assets", "blend", "renders"),
)
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(BLEND_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)


# Three.js (Y-up) -> Blender (Z-up) coordinate helper:
# On glTF export (export_yup=True): (xb, yb, zb) -> (xb, zb, -yb)
# So placing (x, -z, y) in Blender exports to exact (x, y, z) in Three.js!
def t2b(x, y, z):
    return Vector((x, -z, y))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_str):
    h = hex_str.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, 1.0)


def make_pbr_mat(name, hex_color, roughness=0.78, metallic=0.02, ao_strength=0.45, emissive_hex=None, emissive_strength=0.0):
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
    # Mix Cycles AO into base color for renders AND keep clean PBR BaseColor for glTF
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 1.05
    ao.inputs["Color"].default_value = rgba
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = ao_strength
    mix.inputs["A"].default_value = rgba
    nt.links.new(ao.outputs["AO"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    # Store raw linear RGB on mat for clean glTF export material creation
    mat["hex_color"] = hex_color
    mat["pbr_roughness"] = roughness
    mat["pbr_metallic"] = metallic
    mat["pbr_emissive_hex"] = emissive_hex or ""
    mat["pbr_emissive_strength"] = emissive_strength
    return mat


def make_gltf_clean_mat(name, hex_color, roughness=0.78, metallic=0.02, emissive_hex="", emissive_strength=0.0):
    """Clean Principled BSDF with direct BaseColor + optional subtle emissive for glTF export."""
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


def create_collection(name):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def link_obj(obj, col):
    col.objects.link(obj)
    return obj


def set_flat_or_bevel(obj, bevel_w=0.028, segments=2, smooth=False):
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


def add_box(col, name, cx, cy, cz, sx, sy, sz, mat, bevel=0.028, segs=2):
    """Creates a beveled box in Three.js coordinates (center cx,cy,cz; size sx,sy,sz)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(cx, cy, cz)
    obj.data.materials.append(mat)
    set_flat_or_bevel(obj, bevel_w=min(bevel, min(sx, sy, sz) * 0.22), segments=segs)
    return link_obj(obj, col)


def add_cylinder(col, name, cx, cy, cz, r_top, r_bot, height, mat, segs=16, rot_euler=(0, 0, 0), smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r_bot,
        radius2=r_top,
        depth=height,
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


def add_dome(col, name, cx, cy, cz, radius, mat, u_segs=20, v_segs=10, flat=True):
    """Hemisphere dome resting at y = cy."""
    bm = bmesh.new()
    verts_rings = []
    for vi in range(v_segs + 1):
        phi = (vi / v_segs) * (math.pi * 0.52)
        z_local = math.sin(phi) * radius
        r_ring = math.cos(phi) * radius
        if vi == v_segs:
            top_v = bm.verts.new((0, 0, radius))
            verts_rings.append([top_v])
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
    # Cap underside cleanly so no open bottom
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


def add_stair_flight(col, name, cx, y_low, cz, direction, mat_step, mat_side, steps=7, width=0.98, run=1.0, rise=1.0):
    """Builds a real solid stepped staircase with soft bevels and enclosed bottom/back/sides.
    In Three.js coords: spans y in [y_low, y_low + rise], centered at (cx, cz).
    direction: 'z+' | 'z-' | 'x+' | 'x-'
    """
    objs = []
    step_run = run / steps
    step_rise = rise / steps
    for i in range(steps):
        # Step i sits from bottom y_low up to y_low + (i+1)*step_rise so it's 100% solid & manifold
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
        o = add_box(col, f"{name}_step_{i}", px, cy_i, pz, sx, h_i, sz, mat_step, bevel=0.014, segs=1)
        objs.append(o)
    return objs


def add_hollow_arch_bay(col, name, cx, y_base, cz, bay_w, total_h, arch_r, arch_spring_h, depth, mat, axis="x", bevel=0.0):
    """Builds a clean low-poly solid hollow Roman arch bay (single manifold mesh, zero internal faces)."""
    bm = bmesh.new()
    half_w = bay_w * 0.5
    half_d = depth * 0.5
    r = min(arch_r, half_w - 0.08)
    arc_segs = 8

    def to_3d(u, v, d):
        return (u, -d, v) if axis == "x" else (d, -u, v)

    # Build clean front and back 2D arch loops without internal dividing faces:
    # Inner arc points from left spring (-r, spring) -> crown (0, spring+r) -> right spring (+r, spring)
    arc_pts = [(-r, 0.0)]
    for i in range(arc_segs + 1):
        ang = math.pi * (1.0 - i / arc_segs)
        arc_pts.append((math.cos(ang) * r, arch_spring_h + math.sin(ang) * r))
    arc_pts.append((r, 0.0))

    # Build quads around the arch perimeter (clean 100% quad topology, zero hidden internal faces!)
    # Outer loop matches the arc_pts 1-to-1:
    # (-half_w, 0) -> (-half_w, spring) -> top edge evenly distributed -> (half_w, spring) -> (half_w, 0)
    outer_pts = [(-half_w, 0.0), (-half_w, arch_spring_h)]
    for i in range(1, arc_segs):
        t = i / arc_segs
        outer_pts.append((-half_w + t * bay_w, total_h))
    outer_pts.extend([(half_w, arch_spring_h), (half_w, 0.0)])

    # Ensure outer corner points at (-half_w, total_h) and (+half_w, total_h) are crisp:
    # Map i=0 -> (-half_w, spring), i=1 -> (-half_w, total_h), ..., i=arc_segs-1 -> (half_w, total_h), i=arc_segs -> (half_w, spring)
    outer_pts = [(-half_w, 0.0), (-half_w, arch_spring_h)]
    for i in range(1, arc_segs):
        t = (i - 1) / max(1, arc_segs - 2)
        outer_pts.append((-half_w + t * bay_w, total_h))
    outer_pts.extend([(half_w, arch_spring_h), (half_w, 0.0)])

    n = len(arc_pts)
    f_in = [bm.verts.new(to_3d(u, v, half_d)) for (u, v) in arc_pts]
    f_out = [bm.verts.new(to_3d(u, v, half_d)) for (u, v) in outer_pts]
    b_in = [bm.verts.new(to_3d(u, v, -half_d)) for (u, v) in arc_pts]
    b_out = [bm.verts.new(to_3d(u, v, -half_d)) for (u, v) in outer_pts]

    for i in range(n - 1):
        # Front face, back face, inner intrados, outer extrados
        bm.faces.new((f_out[i], f_in[i], f_in[i + 1], f_out[i + 1]))
        bm.faces.new((b_in[i], b_out[i], b_out[i + 1], b_in[i + 1]))
        bm.faces.new((f_in[i], b_in[i], b_in[i + 1], f_in[i + 1]))
        bm.faces.new((b_out[i], f_out[i], f_out[i + 1], b_out[i + 1]))
    # Bottom caps of left & right piers
    bm.faces.new((f_out[0], b_out[0], b_in[0], f_in[0]))
    bm.faces.new((f_in[-1], b_in[-1], b_out[-1], f_out[-1]))

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(cx, y_base, cz)
    obj.data.materials.append(mat)
    if bevel > 0:
        set_flat_or_bevel(obj, bevel_w=bevel, segments=1)
    return link_obj(obj, col)


def add_colonnade(col, name, cx, y_base, cz, bays, bay_w, total_h, arch_r, spring_h, depth, mat, axis="z"):
    objs = []
    span = bays * bay_w
    for i in range(bays):
        off = -span * 0.5 + (i + 0.5) * bay_w
        px = cx + (off if axis == "x" else 0.0)
        pz = cz + (off if axis == "z" else 0.0)
        objs.append(add_hollow_arch_bay(col, f"{name}_bay_{i}", px, y_base, pz, bay_w, total_h, arch_r, spring_h, depth, mat, axis=axis))
    return objs


def add_faceted_cliff(col, name, cx, top_y, cz, rx, rz, height, mat, seed=1):
    """Creates a clean low-poly faceted floating sandstone rock plinth (flat top, tapered chiseled bottom)."""
    bm = bmesh.new()
    rings = [
        (0.0, 1.00, 1.00),
        (-height * 0.28, 0.94, 0.92),
        (-height * 0.62, 0.66, 0.64),
        (-height * 0.88, 0.30, 0.28),
    ]
    n_seg = 9
    v_rings = []
    for ri, (dy, sx, sz) in enumerate(rings):
        ring = []
        for si in range(n_seg):
            ang = (si / n_seg) * math.pi * 2.0 + ri * 0.22 + seed * 0.5
            jitter = 1.0 if ri == 0 else (0.90 + 0.20 * math.sin(si * 2.7 + ri * 1.9 + seed))
            x = math.cos(ang) * rx * sx * jitter
            z = math.sin(ang) * rz * sz * jitter
            y = dy + (0.0 if ri == 0 else 0.08 * math.cos(si * 3.1 + seed))
            ring.append(bm.verts.new((x, -z, y)))
        v_rings.append(ring)
    # Top cap
    bm.faces.new(v_rings[0])
    # Side facets
    for ri in range(len(v_rings) - 1):
        r0, r1 = v_rings[ri], v_rings[ri + 1]
        for si in range(n_seg):
            s2 = (si + 1) % n_seg
            bm.faces.new((r0[si], r1[si], r1[s2], r0[s2]))
    # Bottom tip
    tip = bm.verts.new((0.0, 0.0, -height))
    last = v_rings[-1]
    for si in range(n_seg):
        s2 = (si + 1) % n_seg
        bm.faces.new((last[si], tip, last[s2]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(cx, top_y, cz)
    obj.data.materials.append(mat)
    return link_obj(obj, col)


def add_spoked_wheel(col, name, cx, cy, cz, radius, mat_brass, axis="z"):
    """Creates a detailed vertical spoked champagne-brass crank wheel matching concept render."""
    objs = []
    # Outer rim torus
    bm = bmesh.new()
    major_s, minor_s = 24, 10
    tube_r = 0.036
    ring_verts = []
    for i in range(major_s):
        th = (i / major_s) * math.pi * 2
        ct, st = math.cos(th), math.sin(th)
        sub = []
        for j in range(minor_s):
            ph = (j / minor_s) * math.pi * 2
            r_tot = radius + math.cos(ph) * tube_r
            v_local = (r_tot * ct, math.sin(ph) * tube_r, r_tot * st) if axis == "z" else (math.sin(ph) * tube_r, r_tot * ct, r_tot * st)
            sub.append(bm.verts.new(v_local))
        ring_verts.append(sub)
    for i in range(major_s):
        i2 = (i + 1) % major_s
        for j in range(minor_s):
            j2 = (j + 1) % minor_s
            bm.faces.new((ring_verts[i][j], ring_verts[i2][j], ring_verts[i2][j2], ring_verts[i][j2]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_rim")
    bm.to_mesh(mesh)
    bm.free()
    rim_obj = bpy.data.objects.new(name + "_rim", mesh)
    rim_obj.location = t2b(cx, cy, cz)
    rim_obj.data.materials.append(mat_brass)
    for p in rim_obj.data.polygons:
        p.use_smooth = True
    objs.append(link_obj(rim_obj, col))

    # Hub
    rot_hub = (math.pi * 0.5, 0, 0) if axis == "z" else (0, math.pi * 0.5, 0)
    objs.append(add_cylinder(col, name + "_hub", cx, cy, cz, 0.068, 0.068, 0.10, mat_brass, segs=12, rot_euler=rot_hub))
    # 6 spokes (3 crossing rods)
    for k in range(3):
        ang = k * (math.pi / 3.0)
        rot_sp = (0, ang, 0) if axis == "z" else (ang, 0, 0)
        objs.append(add_cylinder(col, f"{name}_spoke_{k}", cx, cy, cz, 0.018, 0.018, radius * 1.94, mat_brass, segs=8, rot_euler=rot_sp))
    # Crank handle pin sticking outward at bottom
    hx = cx + (0.0 if axis == "z" else -0.14)
    hz = cz + (-0.14 if axis == "z" else 0.0)
    objs.append(add_cylinder(col, name + "_handle", hx, cy - radius * 0.85, hz, 0.024, 0.024, 0.24, mat_brass, segs=8, rot_euler=rot_hub))
    return objs


def setup_cycles_scene():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 2
    scene.render.resolution_x = 560
    scene.render.resolution_y = 740
    scene.render.image_settings.file_format = "PNG"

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
    ramp.color_ramp.elements[0].position = 0.15
    ramp.color_ramp.elements[0].color = hex_rgba("#fcecd8")
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = hex_rgba("#a8d6f0")
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    sun_data = bpy.data.lights.new("MorningSun", type="SUN")
    sun_data.energy = 2.6
    sun_data.angle = math.radians(12.0)
    sun_data.color = (1.0, 0.94, 0.84)
    sun_obj = bpy.data.objects.new("MorningSun", sun_data)
    sun_obj.rotation_euler = (math.radians(46), math.radians(-18), math.radians(-38))
    scene.collection.objects.link(sun_obj)


def bake_vertex_ao_for_collection(col):
    """Computes clean geometric ambient occlusion into COLOR_0 vertex colors so glTF carries soft clay crevice shading!"""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    # Simple fast raycast hemisphere AO per vertex in Blender world space (zero texture bloat!)
    dirs = []
    for ring_deg, cnt in [(25, 6), (55, 6), (82, 4)]:
        el = math.radians(ring_deg)
        for k in range(cnt):
            az = (k / cnt) * math.pi * 2.0 + ring_deg * 0.1
            dirs.append(Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el))))
    scene = bpy.context.scene
    for obj in col.objects:
        if obj.type != "MESH":
            continue
        mesh = obj.data
        if not mesh.color_attributes:
            vcol = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
        else:
            vcol = mesh.color_attributes[0]
        wm = obj.matrix_world
        nrm_m = wm.to_3x3().inverted().transposed()
        v_ao = {}
        for v in mesh.vertices:
            wp = wm @ v.co
            wn = (nrm_m @ v.normal).normalized()
            # Build tangent basis around wn
            up = Vector((0, 0, 1)) if abs(wn.z) < 0.9 else Vector((1, 0, 0))
            t1 = up.cross(wn).normalized()
            t2 = wn.cross(t1).normalized()
            occ = 0.0
            for d in dirs:
                rd = (t1 * d.x + t2 * d.y + wn * d.z).normalized()
                hit, loc, _, _, hit_obj, _ = scene.ray_cast(depsgraph, wp + wn * 0.015, rd, distance=1.20)
                if hit:
                    dist = (loc - wp).length
                    occ += max(0.0, 1.0 - dist / 1.20)
            ao_val = max(0.70, 1.0 - (occ / len(dirs)) * 0.44)
            v_ao[v.index] = ao_val
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                vi = mesh.loops[li].vertex_index
                a = v_ao.get(vi, 1.0)
                # Soft warm OC-render global illumination clay bounce in crevices
                vcol.data[li].color = (min(1.0, a * 1.02), a * 0.995 + 0.005 * a, a * 0.97 + 0.03 * a * a, 1.0)


def generate_box_uvs(mesh, uv_scale=0.45):
    """Generates clean world-space triplanar/box UVs so Three.js soft-clay micro-bump maps seamlessly."""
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


def apply_modifiers_and_join_collection(col, target_name, origin_three=(0.0, 0.0, 0.0)):
    """Applies Bevel modifiers on all meshes in col, keeps clean multi-material mesh,
    sets exact Origin/Pivot at origin_three (in Three.js coords) for export."""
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
    # Bake soft crevice AO into vertex colors BEFORE joining/moving
    bake_vertex_ao_for_collection(col)

    # Swap to clean glTF-friendly materials (direct Principled BaseColor)
    clean_mat_cache = {}
    for o in mesh_objs:
        for slot_i, m in enumerate(o.data.materials):
            if m and "hex_color" in m:
                key = m.name + "_gltf"
                if key not in clean_mat_cache:
                    clean_mat_cache[key] = make_gltf_clean_mat(
                        key,
                        m["hex_color"],
                        m["pbr_roughness"],
                        m["pbr_metallic"],
                        m.get("pbr_emissive_hex", ""),
                        m.get("pbr_emissive_strength", 0.0),
                    )
                o.data.materials[slot_i] = clean_mat_cache[key]

    # Duplicate, join, and shift vertices so local origin is at origin_three!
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

    # Apply world transform then shift origin to origin_three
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


def render_4_angles(center_three=(1.6, 4.5, 3.8), ortho_scale=15.5):
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.new("VerifyCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam_obj = bpy.data.objects.new("VerifyCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    target_b = t2b(*center_three)
    angles = [
        ("225", (-1, 1, -1)),
        ("135", (-1, 1, 1)),
        ("315", (1, 1, -1)),
        ("045", (1, 1, 1)),
    ]
    for label, sdir in angles:
        # Three.js camera sits at center + dist * normalize(sdir)
        cam_t = Vector(center_three) + Vector(sdir).normalized() * 32.0
        cam_b = t2b(cam_t.x, cam_t.y, cam_t.z)
        cam_obj.location = cam_b
        direction = (target_b - cam_b).normalized()
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        out_png = os.path.join(RENDER_DIR, f"lv1_blender_{label}.png")
        scene.render.filepath = out_png
        bpy.ops.render.render(write_still=True)
        print(f"[RENDER] {out_png}")

    bpy.data.objects.remove(cam_obj, do_unlink=True)


def add_cloud_cluster(col, name, cx, cy, cz, scale=1.0, mat=None, seed=1):
    """Creates a tactile Monument-Valley-style sculpted 3D fluffy miniature clay cloud cluster."""
    puffs = [
        (0.0, 0.08, 0.0, 0.62),
        (-0.55, -0.04, 0.12, 0.46),
        (0.56, -0.02, -0.10, 0.48),
        (-0.22, 0.02, -0.42, 0.42),
        (0.28, -0.06, 0.42, 0.40),
        (0.0, -0.10, 0.0, 0.52),
    ]
    objs = []
    for i, (px, py, pz, r) in enumerate(puffs):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r * scale)
        # Slightly flatten underside like classic stylized miniature clay clouds
        for v in bm.verts:
            if v.co.z < 0:
                v.co.z *= 0.68
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(f"{name}_p{i}")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(f"{name}_p{i}", mesh)
        ang = seed * 0.85
        rx = px * math.cos(ang) - pz * math.sin(ang)
        rz = px * math.sin(ang) + pz * math.cos(ang)
        obj.location = t2b(cx + rx * scale, cy + py * scale, cz + rz * scale)
        obj.data.materials.append(mat)
        for p in obj.data.polygons:
            p.use_smooth = True
        objs.append(link_obj(obj, col))
    return objs


def build_all():
    clear_scene()
    setup_cycles_scene()

    # Official Design Style Bible: C4D / OC Render soft-clay low-saturation Morandi macaron palette:
    # 奶油米 (Cream Rice), 浅薄荷灰绿 (Soft Mint-Gray-Green), 蜜桃珊瑚橙 (Peach-Coral Orange), 鎏金 (Gilded Champagne Gold)
    mat_cream = make_pbr_mat("Mat_CreamSandstone", "#f0dec0", roughness=0.86, metallic=0.0, ao_strength=0.30)
    mat_cream_top = make_pbr_mat("Mat_CreamTop", "#fdf2dc", roughness=0.82, metallic=0.0, ao_strength=0.22)
    mat_masonry = make_pbr_mat("Mat_AshlarMasonry", "#dfc9a6", roughness=0.88, metallic=0.0, ao_strength=0.34)
    mat_sage = make_pbr_mat("Mat_CeladonSage", "#9ec3b4", roughness=0.84, metallic=0.0, ao_strength=0.30)
    mat_sage_top = make_pbr_mat("Mat_CeladonTop", "#bed8cc", roughness=0.80, metallic=0.0, ao_strength=0.22)
    mat_sage_deep = make_pbr_mat("Mat_CeladonDeep", "#84ae9e", roughness=0.84, metallic=0.0, ao_strength=0.32)
    mat_terra = make_pbr_mat("Mat_PeachTerracotta", "#ef9e7e", roughness=0.82, metallic=0.01, ao_strength=0.28)
    mat_terra_deep = make_pbr_mat("Mat_TerracottaDeep", "#df8a6c", roughness=0.84, metallic=0.01, ao_strength=0.32)
    mat_brass = make_pbr_mat(
        "Mat_ChampagneBrass", "#f0c35a", roughness=0.26, metallic=0.34, ao_strength=0.16,
        emissive_hex="#c68e28", emissive_strength=0.10
    )
    mat_rock = make_pbr_mat("Mat_SandstoneCliff", "#dcb286", roughness=0.90, metallic=0.0, ao_strength=0.34)
    mat_sun = make_pbr_mat(
        "Mat_SunGoldButton", "#f9cf58", roughness=0.24, metallic=0.26, ao_strength=0.14,
        emissive_hex="#e29c26", emissive_strength=0.22
    )
    mat_cloud = make_pbr_mat("Mat_FluffyCloud", "#fffdf9", roughness=0.92, metallic=0.0, ao_strength=0.16)

    # -------------------------------------------------------------------------
    # Module 1: Faceted floating sandstone cliff islands (lv1_hard_cliff.glb)
    # -------------------------------------------------------------------------
    col_cliff = create_collection("01_Cliff_Islands")
    add_faceted_cliff(col_cliff, "Cliff_Start_Terrace", 0.0, 0.25, -3.0, 1.48, 1.48, 3.1, mat_rock, seed=1)
    add_faceted_cliff(col_cliff, "Cliff_Vault_Arch", 0.0, 0.65, -0.7, 0.92, 0.95, 2.5, mat_rock, seed=2)
    add_faceted_cliff(col_cliff, "Cliff_Slider_Pier", -1.45, 1.85, 0.0, 0.62, 0.58, 2.7, mat_rock, seed=3)
    add_faceted_cliff(col_cliff, "Cliff_Masonry_Core", 0.0, 0.65, 1.4, 1.15, 1.15, 2.9, mat_rock, seed=4)
    add_faceted_cliff(col_cliff, "Cliff_Colonnade_West", 5.6, 2.32, 3.6, 1.12, 1.12, 2.5, mat_rock, seed=5)
    add_faceted_cliff(col_cliff, "Cliff_Colonnade_North", 5.6, 2.32, 5.4, 1.05, 1.05, 2.4, mat_rock, seed=6)

    # -------------------------------------------------------------------------
    # Module 2: Static Architectural Shell (lv1_hard_arch.glb)
    # Every walkable block matches subpackages/levels/geoLevels.js Level 1 Hard!
    # -------------------------------------------------------------------------
    col_arch = create_collection("02_Static_Architecture")

    # 2A. Wide carved start terrace around s(0, 1, -3) (top walkable at y = 1.50)
    add_box(col_arch, "Start_Plinth_Body", 0.0, 0.86, -3.0, 2.24, 1.12, 2.24, mat_cream, bevel=0.04)
    add_box(col_arch, "Start_Plinth_TerraBand", 0.0, 0.36, -3.0, 2.28, 0.20, 2.28, mat_terra, bevel=0.025)
    add_box(col_arch, "Start_Plinth_Cornice", 0.0, 1.44, -3.0, 2.38, 0.12, 2.38, mat_cream_top, bevel=0.025)
    add_box(col_arch, "Start_Inset_Border_N", 0.0, 1.505, -2.02, 2.02, 0.03, 0.07, mat_brass, bevel=0.008)
    add_box(col_arch, "Start_Inset_Border_S", 0.0, 1.505, -3.98, 2.02, 0.03, 0.07, mat_brass, bevel=0.008)
    add_box(col_arch, "Start_Inset_Border_W", -0.98, 1.505, -3.0, 0.07, 0.03, 2.02, mat_brass, bevel=0.008)
    add_box(col_arch, "Start_Inset_Border_E", 0.98, 1.505, -3.0, 0.07, 0.03, 2.02, mat_brass, bevel=0.008)

    # 2B. Coral-terracotta 7-step stairs st1(0, 2, -2, z+) with crisp side curb accents
    add_stair_flight(col_arch, "Stair_st1", 0.0, 1.50, -2.0, "z+", mat_terra, mat_terra_deep, steps=7)
    # Solid carved stone foundation under st1
    add_box(col_arch, "Stair_st1_Base", 0.0, 1.05, -2.0, 0.98, 0.90, 1.0, mat_masonry, bevel=0.02)

    # 2C. Vaulted arch bridge a1(0, 2, -1) (top y = 2.50)
    add_box(col_arch, "Bridge_a1_Deck", 0.0, 2.28, -1.0, 1.02, 0.44, 1.04, mat_cream, bevel=0.028)
    add_box(col_arch, "Bridge_a1_Cap", 0.0, 2.48, -1.0, 1.06, 0.06, 1.06, mat_cream_top, bevel=0.015)
    add_hollow_arch_bay(col_arch, "Bridge_a1_Vault", 0.0, 0.58, -1.0, 1.75, 1.55, 0.56, 0.62, 0.96, mat_cream, axis="z")

    # 2D. Ashlar masonry piers a2(0, 2, 1) & m0(0, 2, 2) with sculpted stone course bands
    for pid, pz in [("a2", 1.0), ("m0", 2.0)]:
        add_box(col_arch, f"Pier_{pid}_Core", 0.0, 1.48, pz, 0.96, 1.96, 0.96, mat_masonry, bevel=0.028)
        for band_y in [0.92, 1.42, 1.92]:
            add_box(col_arch, f"Pier_{pid}_Course_{band_y:.1f}", 0.0, band_y, pz, 1.01, 0.14, 1.01, mat_cream_top, bevel=0.018)
        add_box(col_arch, f"Pier_{pid}_Cap", 0.0, 2.48, pz, 1.05, 0.08, 1.05, mat_cream_top, bevel=0.018)

    # 2E. Midground fresh jade-celadon stairs st2(1, 3, 2, x+) & vaulted colonnade corridor c1(2,3,2), c2(3,3,2), c2b(4,3,2)
    add_stair_flight(col_arch, "Stair_st2", 1.0, 2.50, 2.0, "x+", mat_sage_deep, mat_sage, steps=7)
    add_box(col_arch, "Stair_st2_Base", 1.0, 1.65, 2.0, 0.98, 1.70, 0.96, mat_cream, bevel=0.02)
    for cid, cx_c in [("c1", 2.0), ("c2", 3.0)]:
        add_box(col_arch, f"Corridor_{cid}_Deck", cx_c, 3.26, 2.0, 1.02, 0.44, 1.04, mat_cream, bevel=0.024)
        add_box(col_arch, f"Corridor_{cid}_Top", cx_c, 3.48, 2.0, 1.05, 0.07, 1.06, mat_sage_top, bevel=0.016)
    add_box(col_arch, "Pier_c2b_Body", 4.0, 2.08, 2.0, 1.00, 2.76, 1.00, mat_masonry, bevel=0.026)
    add_box(col_arch, "Pier_c2b_Top", 4.0, 3.48, 2.0, 1.06, 0.08, 1.06, mat_cream_top, bevel=0.018)

    # Lower 4-bay arched colonnade directly supporting c1..c2b (airy pastel mint-jade arches!)
    add_colonnade(col_arch, "Mid_Colonnade", 2.75, 1.15, 1.52, 4, 0.78, 1.92, 0.25, 1.05, 0.76, mat_sage, axis="x")
    add_box(col_arch, "Mid_Colonnade_Base", 2.75, 1.04, 1.52, 3.25, 0.22, 0.88, mat_cream, bevel=0.022)
    add_box(col_arch, "Mid_Colonnade_Cornice", 2.75, 3.12, 1.52, 3.25, 0.14, 0.92, mat_sage_top, bevel=0.020)
    # Gleaming gold side handrail along front of c1..c2
    add_box(col_arch, "Mid_Rail_Top", 2.50, 3.74, 1.54, 1.92, 0.05, 0.05, mat_brass, bevel=0.01)
    for rx in [1.62, 2.05, 2.50, 2.95, 3.38]:
        add_box(col_arch, f"Mid_Rail_Post_{rx:.2f}", rx, 3.60, 1.54, 0.045, 0.28, 0.045, mat_brass, bevel=0.008)

    # 2F. Ornate Arched Stone Gatehouse Outer Frame at f_blk(3, 4, 2) (clean non-overlapping lintel)
    for pz_off, side_tag in [(-0.46, "L"), (0.46, "R")]:
        add_box(col_arch, f"GateFrame_Pier_{side_tag}", 3.0, 4.10, 2.0 + pz_off, 0.22, 1.18, 0.16, mat_sage_deep, bevel=0.016, segs=1)
        add_box(col_arch, f"GateFrame_Cap_{side_tag}", 3.0, 4.74, 2.0 + pz_off, 0.26, 0.10, 0.20, mat_terra, bevel=0.014, segs=1)
        add_box(col_arch, f"GateFrame_GoldFinial_{side_tag}", 3.0, 4.84, 2.0 + pz_off, 0.14, 0.10, 0.14, mat_brass, bevel=0.016, segs=1)
    add_hollow_arch_bay(col_arch, "GateFrame_Arch", 3.0, 3.52, 2.0, 0.88, 1.16, 0.32, 0.70, 0.18, mat_cream, axis="z", bevel=0.0)
    add_box(col_arch, "GateFrame_Lintel", 3.0, 4.74, 2.0, 0.26, 0.10, 1.12, mat_terra, bevel=0.014, segs=1)
    add_box(col_arch, "GateFrame_GoldBar", 3.0, 4.81, 2.0, 0.16, 0.05, 1.06, mat_brass, bevel=0.01, segs=1)

    # 2G. Vivid coral-terracotta stairs st3(4, 4, 3, z+) creating warm-cool balance against celadon colonnades!
    add_stair_flight(col_arch, "Stair_st3", 4.0, 3.50, 3.0, "z+", mat_terra, mat_terra_deep, steps=7)
    add_box(col_arch, "Stair_st3_Base", 4.0, 2.60, 3.0, 0.98, 1.80, 0.98, mat_sage, bevel=0.022)

    # 2H. Upper celadon-sage terrace c3(4,4,5), u_a(4,4,6), st_deck(5,5,6,x+), u1(6,5,6), sw1_base(6,5,7)
    for uid, ux, uy, uz, ph in [
        ("c3", 4.0, 4.0, 5.0, 0.50),
        ("u_a", 4.0, 4.0, 6.0, 0.50),
        ("u1", 6.0, 5.0, 6.0, 1.40),
        ("sw1_pad", 6.0, 5.0, 7.0, 1.40),
    ]:
        add_box(col_arch, f"Upper_{uid}_Body", ux, uy + 0.48 - ph * 0.5, uz, 1.00, ph, 1.00, mat_sage, bevel=0.024)
        add_box(col_arch, f"Upper_{uid}_Top", ux, uy + 0.48, uz, 1.05, 0.08, 1.05, mat_sage_top, bevel=0.016)
    add_stair_flight(col_arch, "Stair_st_deck", 5.0, 4.50, 6.0, "x+", mat_sage_deep, mat_sage, steps=7)
    add_box(col_arch, "Stair_st_deck_Base", 5.0, 4.25, 6.0, 0.98, 0.50, 0.98, mat_sage, bevel=0.02)

    # 2I. Iconic Double-Tier Celadon-Sage Colonnade + Top Open Parapet Gallery (stops cleanly at z=6.5 before sw1(6,5,7)!)
    add_colonnade(col_arch, "Upper_Col_Low", 5.6, 2.35, 4.4, 4, 0.98, 1.58, 0.32, 0.78, 0.82, mat_cream, axis="z")
    add_box(col_arch, "Upper_Col_MidSlab", 5.6, 3.98, 4.4, 1.08, 0.16, 4.08, mat_cream_top, bevel=0.022, segs=1)
    add_colonnade(col_arch, "Upper_Col_Mid", 6.35, 4.06, 4.55, 4, 0.96, 1.44, 0.31, 0.70, 0.84, mat_sage, axis="z")
    add_box(col_arch, "Upper_Col_DeckSlab", 6.35, 5.52, 4.55, 1.12, 0.16, 3.96, mat_sage_top, bevel=0.022, segs=1)
    # Top open arched parapet gallery crowning the double-tier colonnade (leaves sw1(6,5,7) 100% open!)
    add_colonnade(col_arch, "Upper_Col_Crown", 6.35, 5.60, 4.55, 4, 0.92, 1.38, 0.29, 0.74, 0.56, mat_sage, axis="z")
    add_box(col_arch, "Upper_Col_CrownCornice", 6.35, 7.04, 4.55, 0.74, 0.18, 3.84, mat_sage_top, bevel=0.024, segs=1)

    # -------------------------------------------------------------------------
    # Module 3: Double Champagne-Brass Rail Track (kit_slider_track.glb)
    # Origin at (-0.65, 2.0, 0.0) or world (0, 2, 0) for clean placement
    # -------------------------------------------------------------------------
    col_track = create_collection("03_Slider_Track")
    add_box(col_track, "Track_Beam_Terra", -0.75, 1.88, 0.0, 2.38, 0.24, 0.86, mat_terra_deep, bevel=0.024)
    add_box(col_track, "Track_Top_Lip", -0.75, 2.01, 0.0, 2.44, 0.05, 0.92, mat_cream_top, bevel=0.012)
    for rz_rail in [-0.26, 0.26]:
        add_cylinder(
            col_track, f"Track_Brass_Rail_{rz_rail:+.2f}", -0.75, 2.07, rz_rail,
            0.036, 0.036, 2.34, mat_brass, segs=12, rot_euler=(0, math.pi * 0.5, 0)
        )

    # -------------------------------------------------------------------------
    # Module 4: Movable Coral-Terracotta Slider Bridge Block (kit_slider_block.glb)
    # Mechanical Origin / Pivot at (-1, 2, 0) -> local (0, 0, 0)!
    # -------------------------------------------------------------------------
    col_slider = create_collection("04_Slider_Block")
    add_box(col_slider, "Slider_Body", -1.0, 2.27, 0.0, 0.96, 0.42, 0.94, mat_terra_deep, bevel=0.035, segs=2)
    add_box(col_slider, "Slider_TopCap", -1.0, 2.48, 0.0, 1.02, 0.08, 0.98, mat_terra, bevel=0.022, segs=2)
    for rx_s in [-0.45, 0.45]:
        add_box(col_slider, f"Slider_BrassTrim_{rx_s:+.2f}", -1.0 + rx_s, 2.52, 0.0, 0.045, 0.05, 0.94, mat_brass, bevel=0.01)
    for dx_dot in [-0.20, 0.0, 0.20]:
        add_cylinder(col_slider, f"Slider_Dot_{dx_dot:+.2f}", -1.0 + dx_dot, 2.54, 0.0, 0.045, 0.045, 0.03, mat_cream_top, segs=10)

    # -------------------------------------------------------------------------
    # Module 5: Movable Golden Filigree Gate Door (kit_golden_gate_door.glb)
    # Mechanical Origin / Pivot at (3, 4, 2) -> local (0, 0, 0)!
    # -------------------------------------------------------------------------
    col_gate = create_collection("05_Golden_Gate_Door")
    add_box(col_gate, "GateDoor_Sill", 3.0, 3.58, 2.0, 0.12, 0.10, 0.80, mat_brass, bevel=0.015)
    add_box(col_gate, "GateDoor_TopBar", 3.0, 4.30, 2.0, 0.07, 0.06, 0.78, mat_brass, bevel=0.012)
    add_box(col_gate, "GateDoor_MidBar", 3.0, 3.92, 2.0, 0.07, 0.06, 0.78, mat_brass, bevel=0.012)
    for gz in [-0.30, -0.18, -0.06, 0.06, 0.18, 0.30]:
        add_cylinder(col_gate, f"GateDoor_Picket_{gz:+.2f}", 3.0, 4.02, 2.0 + gz, 0.022, 0.022, 0.92, mat_brass, segs=8)
        add_cylinder(col_gate, f"GateDoor_Spear_{gz:+.2f}", 3.0, 4.52, 2.0 + gz, 0.005, 0.036, 0.10, mat_brass, segs=6)

    # -------------------------------------------------------------------------
    # Module 6: Rotating Pivot Bridge + Vertical Spoked Brass Crank Wheel (kit_pivot_crank.glb)
    # Mechanical Rotation Pivot STRICTLY at (5, 4, 4) -> local (0, 0, 0)!
    # Arm sits at local (-1, 0, 0) = world (4, 4, 4) when rot=0.
    # Remember: Level 1 Hard pv1 init=2 (180°), so wheel on local +z (5, 3.25, 4.56) faces 225° at start,
    # AND let's put a paired crank wheel axle cleanly beneath the arm so it's visible at EVERY angle!
    # -------------------------------------------------------------------------
    col_pivot = create_collection("06_Pivot_Crank_Bridge")
    add_box(col_pivot, "Pivot_Hub_Column", 5.0, 2.95, 4.0, 0.96, 3.05, 0.96, mat_sage, bevel=0.03)
    add_box(col_pivot, "Pivot_Hub_Cap", 5.0, 4.48, 4.0, 1.04, 0.10, 1.04, mat_cream_top, bevel=0.02)
    add_cylinder(col_pivot, "Pivot_Top_BrassDisc", 5.0, 4.56, 4.0, 0.34, 0.36, 0.07, mat_brass, segs=20)
    # Cantilever arm at (-1, 0, 0) from hub (world 4, 4, 4 at rot=0)
    add_box(col_pivot, "Pivot_Arm_Body", 4.0, 4.26, 4.0, 1.02, 0.42, 0.98, mat_sage, bevel=0.03)
    add_box(col_pivot, "Pivot_Arm_Top", 4.0, 4.49, 4.0, 1.04, 0.08, 1.02, mat_sage_top, bevel=0.018)
    # Prominent champagne-brass end bumper block on the tip of the cantilever arm (straight from concept render!)
    add_box(col_pivot, "Pivot_Arm_BrassEnd", 3.66, 4.56, 4.0, 0.30, 0.14, 0.98, mat_brass, bevel=0.022)
    # Vertical spoked champagne-brass crank wheel hanging visibly beneath the cantilever arm tip!
    add_cylinder(col_pivot, "Pivot_Wheel_Axle", 3.95, 3.56, 4.0, 0.04, 0.04, 0.72, mat_brass, segs=10)
    add_spoked_wheel(col_pivot, "Pivot_Crank_Wheel", 3.95, 3.38, 4.0, 0.44, mat_brass, axis="z")

    # -------------------------------------------------------------------------
    # Module 7: Golden Sun Pressure Switch Button (kit_sun_switch_btn.glb)
    # Origin at (6, 5, 7) -> local (0, 0, 0)!
    # -------------------------------------------------------------------------
    col_switch = create_collection("07_Sun_Switch_Button")
    add_box(col_switch, "Switch_Brass_Frame", 6.0, 5.53, 7.0, 0.72, 0.08, 0.72, mat_brass, bevel=0.018)
    add_cylinder(col_switch, "Switch_Sun_Plate", 6.0, 5.59, 7.0, 0.25, 0.27, 0.09, mat_sun, segs=20)

    # -------------------------------------------------------------------------
    # Module 8: Hidden Sky Bridge Tile (kit_sky_bridge_tile.glb)
    # Origin at (3, 4, 5) -> local (0, 0, 0)! Instanced for h1(3,4,5) & h2(2,4,5).
    # -------------------------------------------------------------------------
    col_sky = create_collection("08_Sky_Bridge_Tile")
    add_box(col_sky, "SkyTile_Body", 3.0, 4.26, 5.0, 0.96, 0.40, 0.96, mat_sage, bevel=0.028)
    add_box(col_sky, "SkyTile_Top", 3.0, 4.48, 5.0, 1.00, 0.08, 1.00, mat_sage_top, bevel=0.018)
    add_box(col_sky, "SkyTile_Trim_N", 3.0, 4.52, 5.45, 0.98, 0.04, 0.06, mat_brass, bevel=0.01)
    add_box(col_sky, "SkyTile_Trim_S", 3.0, 4.52, 4.55, 0.98, 0.04, 0.06, mat_brass, bevel=0.01)

    # -------------------------------------------------------------------------
    # Module 9: Floating 3-Stepped 4-Pillared Celadon Cupola Star Pavilion (kit_cupola_star_pavilion.glb)
    # Origin at (0, 6, 8) -> matches g1(0,6,8) -> st4(0,7,9) -> g(0,7,10)!
    # -------------------------------------------------------------------------
    col_cupola = create_collection("09_Cupola_Star_Pavilion")
    # Entry bridge beam g1(0, 6, 8)
    add_box(col_cupola, "Cupola_g1_Body", 0.0, 6.22, 8.0, 1.02, 0.50, 1.04, mat_sage, bevel=0.028)
    add_box(col_cupola, "Cupola_g1_Top", 0.0, 6.48, 8.0, 1.06, 0.08, 1.06, mat_sage_top, bevel=0.018)
    # Stairs st4(0, 7, 9, z+)
    add_stair_flight(col_cupola, "Cupola_st4", 0.0, 6.50, 9.0, "z+", mat_terra, mat_terra_deep, steps=6)
    add_box(col_cupola, "Cupola_st4_Under", 0.0, 6.26, 9.0, 1.00, 0.48, 1.00, mat_masonry, bevel=0.024)
    # 3-stepped pyramid sandstone plinth around g(0, 7, 10) with warm terracotta reveal (matching Level 4 pavilion!)
    add_box(col_cupola, "Cupola_Step1", 0.0, 6.96, 10.0, 1.88, 0.34, 1.88, mat_masonry, bevel=0.028)
    add_box(col_cupola, "Cupola_Step2", 0.0, 7.22, 10.0, 1.58, 0.20, 1.58, mat_cream, bevel=0.022)
    add_box(col_cupola, "Cupola_Step3", 0.0, 7.40, 10.0, 1.30, 0.18, 1.30, mat_cream_top, bevel=0.018)
    # 4 slender pillars with terracotta plinth collars & capitals
    for px_c, pz_c in [(-0.42, -0.42), (0.42, -0.42), (-0.42, 0.42), (0.42, 0.42)]:
        add_box(col_cupola, f"Cupola_PillarBase_{px_c:+.1f}_{pz_c:+.1f}", px_c, 7.56, 10.0 + pz_c, 0.18, 0.12, 0.18, mat_terra, bevel=0.014)
        add_cylinder(col_cupola, f"Cupola_Pillar_{px_c:+.1f}_{pz_c:+.1f}", px_c, 8.28, 10.0 + pz_c, 0.068, 0.076, 1.38, mat_cream_top, segs=12)
        add_box(col_cupola, f"Cupola_PillarCap_{px_c:+.1f}_{pz_c:+.1f}", px_c, 8.98, 10.0 + pz_c, 0.18, 0.10, 0.18, mat_terra, bevel=0.014)
    # Open arch entablature + terracotta cornice + vivid deep jade-celadon dome + gleaming gold crown & finial
    add_box(col_cupola, "Cupola_Entablature", 0.0, 9.10, 10.0, 1.24, 0.14, 1.24, mat_cream, bevel=0.022)
    add_box(col_cupola, "Cupola_Cornice", 0.0, 9.22, 10.0, 1.36, 0.10, 1.36, mat_terra, bevel=0.020)
    add_cylinder(col_cupola, "Cupola_GoldRing", 0.0, 9.29, 10.0, 0.59, 0.61, 0.07, mat_brass, segs=18)
    add_dome(col_cupola, "Cupola_Celadon_Dome", 0.0, 9.30, 10.0, 0.56, mat_sage_deep, u_segs=14, v_segs=7, flat=True)
    add_cylinder(col_cupola, "Cupola_Finial", 0.0, 9.92, 10.0, 0.025, 0.08, 0.18, mat_brass, segs=10)

    # -------------------------------------------------------------------------
    # Module 10: Sculpted 3D Fluffy Miniature Clouds (kit_fluffy_clouds.glb)
    # Matching the exact tactile white clay cloud puffs hugging the cliffs in the concept render!
    # -------------------------------------------------------------------------
    col_clouds = create_collection("10_Fluffy_Clouds")
    add_cloud_cluster(col_clouds, "Cloud_Front_Left", 1.85, -1.65, -4.10, scale=1.35, mat=mat_cloud, seed=1)
    add_cloud_cluster(col_clouds, "Cloud_Front_Right", -1.95, -1.55, -3.55, scale=1.18, mat=mat_cloud, seed=2)
    add_cloud_cluster(col_clouds, "Cloud_Mid_Left", 6.95, 0.75, 2.35, scale=1.15, mat=mat_cloud, seed=3)
    add_cloud_cluster(col_clouds, "Cloud_Mid_Right", -2.55, 0.25, 1.85, scale=1.05, mat=mat_cloud, seed=4)
    add_cloud_cluster(col_clouds, "Cloud_Far_Right", -2.95, 2.45, 5.15, scale=0.82, mat=mat_cloud, seed=5)

    # Save the editable multi-object .blend source BEFORE flattening for export!
    blend_path = os.path.join(BLEND_DIR, "lv1_hard_modular.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[BLEND] Saved editable source: {blend_path}")

    # Render all 4 verification angles (225° concept ref + 135° / 315° / 045° integrity checks!)
    render_4_angles(center_three=(1.6, 4.6, 3.6), ortho_scale=16.5)

    # Export each modular asset cleanly with its exact mechanical pivot/origin!
    exports = [
        (col_cliff,  "lv1_hard_cliff",  (0.0, 0.0, 0.0),  "lv1_hard_cliff.glb"),
        (col_arch,   "lv1_hard_arch",   (0.0, 0.0, 0.0),  "lv1_hard_arch.glb"),
        (col_track,  "kit_slider_track", (0.0, 2.0, 0.0), "kit_slider_track.glb"),
        (col_slider, "kit_slider_block", (-1.0, 2.0, 0.0), "kit_slider_block.glb"),
        (col_gate,   "kit_golden_gate_door", (3.0, 4.0, 2.0), "kit_golden_gate_door.glb"),
        (col_pivot,  "kit_pivot_crank", (5.0, 4.0, 4.0),  "kit_pivot_crank.glb"),
        (col_switch, "kit_sun_switch_btn", (6.0, 5.0, 7.0), "kit_sun_switch_btn.glb"),
        (col_sky,    "kit_sky_bridge_tile", (3.0, 4.0, 5.0), "kit_sky_bridge_tile.glb"),
        (col_cupola, "kit_cupola_star_pavilion", (0.0, 6.0, 8.0), "kit_cupola_star_pavilion.glb"),
        (col_clouds, "kit_fluffy_clouds", (0.0, 0.0, 0.0), "kit_fluffy_clouds.glb"),
    ]
    for col, obj_name, pivot_t, fname in exports:
        joined = apply_modifiers_and_join_collection(col, obj_name, origin_three=pivot_t)
        if joined:
            export_obj_to_glb(joined, fname)
            bpy.data.objects.remove(joined, do_unlink=True)

    print("[DONE] All modular Level 1 Hard .blend and .glb assets generated!")


if __name__ == "__main__":
    build_all()
