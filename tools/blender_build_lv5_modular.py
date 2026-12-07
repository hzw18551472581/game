#!/usr/bin/env python3
"""
Blender 4.3 headless modular modeling script for Level 5 Hard (《穿门望崖》困难模式)
Strictly follows .agents/rules/glb-modeling.md & level5_portal_cliff_concept_1796561379805.jpg:
- Official Design Style Bible: C4D / OC Render soft-clay Morandi macaron palette
- Exact 1:1 coordinate alignment with subpackages/levels/geoLevels.js Level 5 Hard:
  West cliff: s(5,1,0) -> a0(6,1,0) -> st1(6,2,1, z+) -> portal p1a(6,2,2)
  East cliff: portal p1b(-1,4,7) -> e0(-1,4,6) -> e1(-1,4,5) -> L-pivot piv5(cx=1,y=4,cz=5; pC(0,0), pA(0,1), pB(1,0))
  Mid waterfall cliff: m0(4,6,2) -> sliding arch gate blk(sh5: x=5,y=6,z=0..2) -> m1(6,6,2)/m1b(6,6,1)/m1c(6,6,0)/m1d(6,6,3) + sw1(4,6,0)
  Hidden jadeAscent: h1(6,6,4) -> st2(6,7,5, z+) -> h2(6,7,6) -> h3(5,7,6) -> h4(5,7,5) -> 45° summit pavilion g(6,8,7)
- Exports editable assets/blend/lv5_hard_modular.blend + 5 modular .glb files
"""
import os
import sys
import math
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blender_morandi_kit import (
    BLEND_DIR,
    clear_scene,
    setup_cycles_scene,
    make_morandi_palette,
    create_collection,
    add_box,
    add_cylinder,
    add_dome,
    add_stair_flight,
    add_hollow_arch_bay,
    add_spoked_wheel,
    add_faceted_cliff,
    add_cloud_cluster,
    add_tile_block,
    apply_and_join_collection,
    export_obj_to_glb,
    render_4_angles,
)


def build_all():
    clear_scene()
    setup_cycles_scene()
    pal = make_morandi_palette()

    # -------------------------------------------------------------------------
    # Module 1: All 4 Dramatic Faceted Sandstone Cliff Spires + 3D Clouds (lv5_hard_cliff.glb)
    # -------------------------------------------------------------------------
    col_cliff = create_collection("01_Lv5_Cliffs_And_Clouds")
    add_faceted_cliff(col_cliff, "Cliff_West_Spire",   5.55, 1.02, 0.95, 1.38, 1.42, 5.2, pal["rock"], seed=51)
    add_faceted_cliff(col_cliff, "Cliff_East_Spire",  -1.00, 3.88, 6.00, 1.58, 1.85, 7.0, pal["rock"], seed=52)
    add_faceted_cliff(col_cliff, "Cliff_Mid_Spire",    5.35, 5.98, 4.15, 1.72, 1.65, 8.0, pal["rock"], seed=53)
    add_faceted_cliff(col_cliff, "Cliff_Summit_Spire", 6.00, 8.02, 7.00, 1.35, 1.35, 5.8, pal["rock"], seed=54)
    add_cloud_cluster(col_cliff, "Cloud_L5_W",  5.8, -3.6, 0.4, scale=1.45, mat=pal["cloud"], seed=1)
    add_cloud_cluster(col_cliff, "Cloud_L5_E", -1.4, -2.6, 6.2, scale=1.40, mat=pal["cloud"], seed=2)
    add_cloud_cluster(col_cliff, "Cloud_L5_M",  3.2, -1.6, 3.2, scale=1.35, mat=pal["cloud"], seed=3)
    add_cloud_cluster(col_cliff, "Cloud_L5_B",  7.6,  1.2, 8.2, scale=1.25, mat=pal["cloud"], seed=4)

    # -------------------------------------------------------------------------
    # Module 2: Static Cliff Architecture, Portals & Observatory Pavilion (lv5_hard_arch.glb)
    # -------------------------------------------------------------------------
    col_arch = create_collection("02_Lv5_Static_Architecture")

    # 2A. West Cliff Carved Balcony s(5,1,0) -> a0(6,1,0) -> st1(6,2,1) -> Portal A p1a(6,2,2)
    add_tile_block(col_arch, "Tile_s",  5.0, 1.0, 0.0, pal["cream"], pal["cream_top"], pillar_h=0.86)
    add_tile_block(col_arch, "Tile_a0", 6.0, 1.0, 0.0, pal["cream"], pal["cream_top"], pillar_h=0.86)
    add_hollow_arch_bay(col_arch, "West_UnderArch", 5.5, -0.35, 0.0, 1.56, 1.24, 0.48, 0.68, 0.88, pal["cream"], axis="x")
    add_box(col_arch, "West_Terra_Band", 5.5, 0.90, 0.0, 2.10, 0.14, 1.10, pal["terra"], bevel=0.016)
    # Sculpted cream balustrade around west balcony
    add_box(col_arch, "West_Bal_S", 5.5, 1.72, -0.46, 2.06, 0.08, 0.08, pal["cream_top"], bevel=0.01)
    for bx in [4.62, 4.92, 5.22, 5.52, 5.82, 6.12, 6.38]:
        add_box(col_arch, f"West_PostS_{bx:.2f}", bx, 1.56, -0.46, 0.06, 0.24, 0.06, pal["cream"], bevel=0.008)
    add_box(col_arch, "West_Bal_W", 4.54, 1.72, 0.0, 0.08, 0.08, 0.98, pal["cream_top"], bevel=0.01)
    for bz in [-0.30, 0.0, 0.30]:
        add_box(col_arch, f"West_PostW_{bz:+.2f}", 4.54, 1.56, bz, 0.06, 0.24, 0.06, pal["cream"], bevel=0.008)

    add_stair_flight(col_arch, "Stair_st1", 6.0, 1.50, 1.0, "z+", pal["terra"], steps=6)
    for sx_off in [-0.46, 0.46]:
        add_box(col_arch, f"Stair_st1_Curb_{sx_off:+.2f}", 6.0 + sx_off, 2.02, 1.0, 0.10, 0.64, 0.98, pal["terra_deep"], bevel=0.014)
    add_box(col_arch, "Stair_st1_Base", 6.0, 0.98, 1.0, 0.96, 0.96, 0.96, pal["cream"], bevel=0.02)

    # Portal A arch frame p1a(6,2,2)
    add_tile_block(col_arch, "Tile_p1a", 6.0, 2.0, 2.0, pal["cream"], pal["cream_top"], pillar_h=0.56)
    add_hollow_arch_bay(col_arch, "PortalA_Arch", 6.0, 2.52, 2.24, 1.06, 1.62, 0.36, 1.04, 0.28, pal["cream"], axis="x")
    add_box(col_arch, "PortalA_Cap", 6.0, 4.18, 2.24, 1.16, 0.12, 0.34, pal["cream_top"], bevel=0.016)

    # 2B. East Cliff Sage Terrace + Portal B p1b(-1,4,7) -> e0(-1,4,6) -> e1(-1,4,5)
    add_box(col_arch, "East_Sage_Cap", -1.0, 3.92, 6.0, 1.24, 0.44, 3.22, pal["sage"], bevel=0.026)
    add_tile_block(col_arch, "Tile_p1b", -1.0, 4.0, 7.0, pal["cream"], pal["cream_top"], pillar_h=0.56)
    add_hollow_arch_bay(col_arch, "PortalB_Arch", -1.0, 4.52, 7.24, 1.06, 1.62, 0.36, 1.04, 0.28, pal["cream"], axis="x")
    add_box(col_arch, "PortalB_Cap", -1.0, 6.18, 7.24, 1.16, 0.12, 0.34, pal["cream_top"], bevel=0.016)
    add_tile_block(col_arch, "Tile_e0", -1.0, 4.0, 6.0, pal["cream"], pal["cream_top"], pillar_h=0.58)
    add_tile_block(col_arch, "Tile_e1", -1.0, 4.0, 5.0, pal["sage"], pal["sage_top"], pillar_h=0.58)

    # 2C. Mid Waterfall Cliff Sage Cap + Double Brass Slider Track + Walkable Pads
    add_box(col_arch, "Mid_Sage_Deck", 5.2, 6.02, 1.85, 3.25, 0.38, 3.65, pal["sage"], bevel=0.028)
    add_tile_block(col_arch, "Tile_m0",  4.0, 6.0, 2.0, pal["sage"], pal["sage_top"], pillar_h=0.68)
    add_tile_block(col_arch, "Tile_sw1", 4.0, 6.0, 0.0, pal["cream"], pal["cream_top"], pillar_h=0.68)
    for tid, tz, smat, tmat in [
        ("m1c", 0.0, pal["sage"], pal["sage_top"]),
        ("m1b", 1.0, pal["sage"], pal["sage_top"]),
        ("m1",  2.0, pal["sage"], pal["sage_top"]),
        ("m1d", 3.0, pal["cream"], pal["cream_top"]),
    ]:
        add_tile_block(col_arch, f"Tile_{tid}", 6.0, 6.0, tz, smat, tmat, pillar_h=0.68)
    # Embedded brass double-rail slider track at x=5, z=-0.4..2.4
    add_box(col_arch, "Mid_Track_Base", 5.0, 5.96, 1.0, 0.96, 0.26, 3.08, pal["cream"], bevel=0.02)
    for rx in [4.78, 5.22]:
        add_cylinder(col_arch, f"Mid_Track_Rail_{rx:.2f}", rx, 6.12, 1.0, 0.042, 0.042, 2.94, pal["brass"], segs=10, rot_euler=(math.pi * 0.5, 0, 0))

    # 2D. Summit Observatory Pavilion g(6,8,7) (4-pillared sage arched pavilion + gleaming gilded dome!)
    add_box(col_arch, "Summit_Sage_Base", 6.0, 8.02, 7.0, 1.56, 0.42, 1.56, pal["sage"], bevel=0.026)
    add_tile_block(col_arch, "Tile_g", 6.0, 8.0, 7.0, pal["cream"], pal["cream_top"], pillar_h=0.54)
    for dx, dz in [(-0.44, -0.44), (0.44, -0.44), (-0.44, 0.44), (0.44, 0.44)]:
        add_box(col_arch, f"Obs_Base_{dx:+.1f}_{dz:+.1f}", 6.0 + dx, 8.58, 7.0 + dz, 0.18, 0.12, 0.18, pal["cream_top"], bevel=0.012)
        add_cylinder(col_arch, f"Obs_Col_{dx:+.1f}_{dz:+.1f}", 6.0 + dx, 9.32, 7.0 + dz, 0.068, 0.076, 1.54, pal["cream_top"], segs=10)
    # 4 sage arched spandrels around the summit pavilion
    add_hollow_arch_bay(col_arch, "Obs_ArchN", 6.0, 9.66, 7.46, 0.96, 0.54, 0.34, 0.08, 0.14, pal["sage"], axis="x")
    add_hollow_arch_bay(col_arch, "Obs_ArchS", 6.0, 9.66, 6.54, 0.96, 0.54, 0.34, 0.08, 0.14, pal["sage"], axis="x")
    add_hollow_arch_bay(col_arch, "Obs_ArchE", 6.46, 9.66, 7.0, 0.96, 0.54, 0.34, 0.08, 0.14, pal["sage"], axis="z")
    add_hollow_arch_bay(col_arch, "Obs_ArchW", 5.54, 9.66, 7.0, 0.96, 0.54, 0.34, 0.08, 0.14, pal["sage"], axis="z")
    add_box(col_arch, "Obs_Frieze",  6.0, 10.20, 7.0, 1.18, 0.14, 1.18, pal["sage"], bevel=0.018)
    add_box(col_arch, "Obs_Cornice", 6.0, 10.32, 7.0, 1.32, 0.10, 1.32, pal["cream_top"], bevel=0.018)
    add_dome(col_arch, "Obs_GoldDome", 6.0, 10.36, 7.0, 0.54, pal["brass"], u_segs=16, v_segs=7, flat=False)
    add_cylinder(col_arch, "Obs_Finial", 6.0, 10.98, 7.0, 0.02, 0.075, 0.22, pal["brass"], segs=8)

    # -------------------------------------------------------------------------
    # Module 3: L-Shaped Cantilever Pivot Bridge + Twin Brass Wheels (lv5_l_pivot_bridge.glb)
    # Pivot strictly at (0, 0, 0) -> placed at (1, 4, 5)!
    # -------------------------------------------------------------------------
    col_piv = create_collection("03_Lv5_L_Pivot_Bridge")
    for px, pz in [(0.0, 0.0), (0.0, 1.0), (1.0, 0.0)]:
        add_box(col_piv, f"LPiv_Body_{px:.0f}_{pz:.0f}", px, 0.27, pz, 0.98, 0.40, 0.98, pal["terra"], bevel=0.024)
        add_box(col_piv, f"LPiv_GoldRim_{px:.0f}_{pz:.0f}", px, 0.49, pz, 1.05, 0.08, 1.05, pal["brass"], bevel=0.014)
        add_box(col_piv, f"LPiv_TopPad_{px:.0f}_{pz:.0f}",  px, 0.53, pz, 0.90, 0.04, 0.90, pal["terra"], bevel=0.01)
    add_cylinder(col_piv, "LPiv_Axle", 0.0, -0.20, 0.0, 0.12, 0.12, 0.94, pal["brass"], segs=10, rot_euler=(0, math.pi * 0.5, 0))
    add_spoked_wheel(col_piv, "LPiv_Wheel_W", -0.34, -0.40, 0.0, 0.45, pal["brass"], axis="x")
    add_spoked_wheel(col_piv, "LPiv_Wheel_E",  0.34, -0.40, 0.0, 0.45, pal["brass"], axis="x")

    # -------------------------------------------------------------------------
    # Module 4: Sliding Hollow Sage Archway Gate blk (lv5_sliding_arch_gate.glb)
    # Open along X-axis so m0(4,6,2) -> blk(5,6,2) -> m1(6,6,2) walks cleanly through!
    # Origin strictly at (0, 0, 0) -> placed at (5, 6, 0)!
    # -------------------------------------------------------------------------
    col_gate = create_collection("04_Lv5_Sliding_Arch_Gate")
    add_box(col_gate, "SGate_Deck", 0.0, 0.26, 0.0, 0.96, 0.48, 0.96, pal["sage"], bevel=0.024)
    add_box(col_gate, "SGate_Top",  0.0, 0.50, 0.0, 1.02, 0.08, 1.02, pal["sage_top"], bevel=0.016)
    add_hollow_arch_bay(col_gate, "SGate_Arch", 0.0, 0.52, 0.0, 0.96, 1.42, 0.33, 0.88, 0.24, pal["sage"], axis="z")
    for dz in [-0.44, 0.44]:
        add_box(col_gate, f"SGate_Pillar_{dz:+.2f}", 0.0, 1.04, dz, 0.30, 1.04, 0.14, pal["terra"], bevel=0.014)
    add_cylinder(col_gate, "SGate_BrassBadge", 0.0, 1.66, 0.0, 0.12, 0.12, 0.30, pal["brass"], segs=12, rot_euler=(0, math.pi * 0.5, 0))
    for dz in [-0.28, 0.28]:
        add_cylinder(col_gate, f"SGate_Dot_{dz:+.2f}", 0.0, 0.55, dz, 0.05, 0.05, 0.04, pal["cream_top"], segs=8)

    # -------------------------------------------------------------------------
    # Module 5: Hidden Jade Ascent Bridge & Stair (lv5_hidden_jade_ascent.glb)
    # Origin at (0, 0, 0)!
    # -------------------------------------------------------------------------
    col_hid = create_collection("05_Lv5_Hidden_Jade_Ascent")
    add_tile_block(col_hid, "Hid_h1", 6.0, 6.0, 4.0, pal["sage"], pal["sage_top"], pillar_h=0.46)
    add_stair_flight(col_hid, "Hid_st2", 6.0, 6.50, 5.0, "z+", pal["sage_deep"], steps=6)
    add_tile_block(col_hid, "Hid_h2", 6.0, 7.0, 6.0, pal["sage"], pal["sage_top"], pillar_h=0.46)
    add_tile_block(col_hid, "Hid_h3", 5.0, 7.0, 6.0, pal["sage"], pal["sage_top"], pillar_h=0.46)
    add_tile_block(col_hid, "Hid_h4", 5.0, 7.0, 5.0, pal["sage"], pal["sage_top"], pillar_h=0.46)

    blend_path = os.path.join(BLEND_DIR, "lv5_hard_modular.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[BLEND] Saved editable source: {blend_path}")

    render_4_angles("lv5", center_three=(2.8, 4.9, 3.7), ortho_scale=18.2)

    for col, obj_name, pivot_t, fname in [
        (col_cliff, "lv5_hard_cliff",         (0.0, 0.0, 0.0), "lv5_hard_cliff.glb"),
        (col_arch,  "lv5_hard_arch",          (0.0, 0.0, 0.0), "lv5_hard_arch.glb"),
        (col_piv,   "lv5_l_pivot_bridge",     (0.0, 0.0, 0.0), "lv5_l_pivot_bridge.glb"),
        (col_gate,  "lv5_sliding_arch_gate",  (0.0, 0.0, 0.0), "lv5_sliding_arch_gate.glb"),
        (col_hid,   "lv5_hidden_jade_ascent", (0.0, 0.0, 0.0), "lv5_hidden_jade_ascent.glb"),
    ]:
        joined = apply_and_join_collection(col, obj_name, origin_three=pivot_t)
        if joined:
            export_obj_to_glb(joined, fname)
            bpy.data.objects.remove(joined, do_unlink=True)

    print("[DONE] Level 5 Hard modular .blend and .glb assets generated!")


if __name__ == "__main__":
    build_all()
