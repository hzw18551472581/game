#!/usr/bin/env python3
"""
Blender 4.3 headless modular modeling script for Level 2 Hard (《方塔回环》困难模式)
Strictly follows .agents/rules/glb-modeling.md:
- Official Design Style Bible: C4D / OC Render soft-clay Morandi macaron palette
- Exact 1:1 coordinate alignment with subpackages/levels/geoLevels.js Level 2 Hard:
  Start s(0,1,-4) -> st1(0,2,-3) -> a0(0,2,-2) -> a1(0,2,-1)+f_blk(0,3,-1) -> sl(-1..0,2,0) -> a2(0,2,1) -> p1a(-1,2,1)
  Portal -> p1b(6,5,2) -> u0(6,5,3) -> sl2(7..6,5,4) -> u1(6,5,5) -> sw1(6,5,6) [decoy dc_st(7,6,5)->dc_top(8,6,5)]
  Hidden sanctuarySky: h1(5,5,6), h2(4,5,6) -> pv1(3,5,7 / arm 3,5,6) -> c_out(2,5,6)
  Illusion -> m1(6,8,3) -> m2(6,8,4) -> g1(4,10,7) -> st4(4,11,8) -> g(4,11,9)
- Reuses shared kit GLBs: kit_slider_block, kit_golden_gate_door, kit_sun_switch_btn, kit_sky_bridge_tile
- Exports editable assets/blend/lv2_hard_modular.blend + 5 modular .glb files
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
    add_pyramid,
    add_inverted_corbel,
    add_stair_flight,
    add_hollow_arch_bay,
    add_colonnade,
    add_spoked_wheel,
    add_faceted_cliff,
    add_cloud_cluster,
    add_tile_block,
    add_square_corner_tower,
    apply_and_join_collection,
    export_obj_to_glb,
    render_4_angles,
)


def build_all():
    clear_scene()
    setup_cycles_scene()
    pal = make_morandi_palette()

    # -------------------------------------------------------------------------
    # Module 1: Faceted floating sandstone courtyard cliffs + 3D clouds (lv2_hard_cliff.glb)
    # -------------------------------------------------------------------------
    col_cliff = create_collection("01_Lv2_Cliffs_And_Clouds")
    add_faceted_cliff(col_cliff, "Cliff_Main_Courtyard", 2.8, 1.12, 2.5, 4.3, 4.2, 3.8, pal["rock"], seed=21)
    add_faceted_cliff(col_cliff, "Cliff_Start_Pier", 0.0, 0.35, -3.5, 1.35, 1.45, 2.8, pal["rock"], seed=22)
    add_faceted_cliff(col_cliff, "Cliff_West_Wing", -0.8, 0.65, 0.6, 1.30, 1.65, 2.9, pal["rock"], seed=23)
    add_faceted_cliff(col_cliff, "Cliff_East_Gallery", 6.25, 1.18, 4.1, 1.42, 2.75, 3.4, pal["rock"], seed=24)
    add_cloud_cluster(col_cliff, "Cloud_L2_FL", -2.4, -0.6, -3.6, scale=1.25, mat=pal["cloud"], seed=1)
    add_cloud_cluster(col_cliff, "Cloud_L2_FR", 2.6, -1.2, -3.8, scale=1.35, mat=pal["cloud"], seed=2)
    add_cloud_cluster(col_cliff, "Cloud_L2_E", 8.6, 0.6, 1.2, scale=1.20, mat=pal["cloud"], seed=3)
    add_cloud_cluster(col_cliff, "Cloud_L2_W", -3.2, 0.8, 3.8, scale=1.18, mat=pal["cloud"], seed=4)
    add_cloud_cluster(col_cliff, "Cloud_L2_Back", 7.8, 1.2, 7.6, scale=1.25, mat=pal["cloud"], seed=5)

    # -------------------------------------------------------------------------
    # Module 2: Static Courtyard & Colonnade Shell (lv2_hard_arch.glb)
    # -------------------------------------------------------------------------
    col_arch = create_collection("02_Lv2_Static_Architecture")

    # 2A. Central sunken courtyard basin frame surrounding the water mirror (3.0, 1.48, 2.6)
    add_box(col_arch, "Court_Base_Slab", 3.0, 1.18, 2.6, 4.45, 0.56, 4.45, pal["cream"], bevel=0.03)
    for tag, bx, bz, sx, sz in [
        ("Rim_N", 3.0, 4.55, 4.2, 0.44),
        ("Rim_S", 3.0, 0.65, 4.2, 0.44),
        ("Rim_W", 1.05, 2.6, 0.44, 3.5),
        ("Rim_E", 4.95, 2.6, 0.44, 3.5),
    ]:
        add_box(col_arch, f"Pool_{tag}", bx, 1.54, bz, sx, 0.20, sz, pal["cream_top"], bevel=0.018)
        add_box(col_arch, f"Pool_{tag}_Mint", bx, 1.44, bz, sx * 0.94, 0.08, sz * 0.94, pal["sage_top"], bevel=0.012)

    # 2B. Start terrace s(0,1,-4) + peach-coral stair st1(0,2,-3, z+)
    add_box(col_arch, "Start_Plinth", 0.0, 0.86, -4.0, 1.85, 1.16, 1.85, pal["cream"], bevel=0.032)
    add_box(col_arch, "Start_Dado",   0.0, 0.36, -4.0, 1.90, 0.18, 1.90, pal["terra"], bevel=0.02)
    add_box(col_arch, "Start_Cornice", 0.0, 1.45, -4.0, 1.98, 0.10, 1.98, pal["cream_top"], bevel=0.02)
    for gx, gz, sx, sz in [(0, -3.18, 1.66, 0.06), (0, -4.82, 1.66, 0.06), (-0.82, -4.0, 0.06, 1.66), (0.82, -4.0, 0.06, 1.66)]:
        add_box(col_arch, f"Start_Inlay_{gx:.1f}_{gz:.1f}", gx, 1.51, gz, sx, 0.03, sz, pal["brass"], bevel=0.008)

    add_stair_flight(col_arch, "Stair_st1", 0.0, 1.50, -3.0, "z+", pal["terra"], steps=6)
    add_box(col_arch, "Stair_st1_Base", 0.0, 1.05, -3.0, 0.96, 0.90, 0.98, pal["masonry"], bevel=0.02)

    # 2C. Entry walkway a0(0,2,-2), a1(0,2,-1), gate frame at (0,3,-1), slider track s1(-1..0,2,0), a2(0,2,1)
    add_tile_block(col_arch, "Tile_a0", 0.0, 2.0, -2.0, pal["cream"], pal["cream_top"], pillar_h=1.65)
    add_tile_block(col_arch, "Tile_a1", 0.0, 2.0, -1.0, pal["cream"], pal["cream_top"], pillar_h=1.65)
    # Gatehouse frame around f_blk(0,3,-1) (open along Z!)
    for px_off, s_tag in [(-0.46, "L"), (0.46, "R")]:
        add_box(col_arch, f"GateF_Pier_{s_tag}", px_off, 3.08, -1.0, 0.16, 1.14, 0.22, pal["sage_deep"], bevel=0.015)
        add_box(col_arch, f"GateF_Fin_{s_tag}",  px_off, 3.82, -1.0, 0.14, 0.10, 0.14, pal["brass"], bevel=0.012)
    add_hollow_arch_bay(col_arch, "GateF_Arch", 0.0, 2.52, -1.0, 0.88, 1.14, 0.32, 0.68, 0.18, pal["cream"], axis="x")
    add_box(col_arch, "GateF_Lintel", 0.0, 3.72, -1.0, 1.12, 0.10, 0.26, pal["terra"], bevel=0.014)
    add_box(col_arch, "GateF_Gold",   0.0, 3.79, -1.0, 1.04, 0.05, 0.16, pal["brass"], bevel=0.01)

    # Embedded brass double-rail track for slider s1 (-1..0, 2, 0)
    add_box(col_arch, "Track_s1_Beam", -0.5, 1.88, 0.0, 2.24, 0.22, 0.84, pal["terra_deep"], bevel=0.02)
    add_box(col_arch, "Track_s1_Lip",  -0.5, 2.00, 0.0, 2.30, 0.05, 0.90, pal["cream_top"], bevel=0.012)
    for rz in [-0.25, 0.25]:
        add_cylinder(col_arch, f"Track_s1_Rail_{rz:+.2f}", -0.5, 2.06, rz, 0.032, 0.032, 2.18, pal["brass"], segs=10, rot_euler=(0, math.pi * 0.5, 0))

    add_tile_block(col_arch, "Tile_a2", 0.0, 2.0, 1.0, pal["masonry"], pal["cream_top"], pillar_h=1.65)

    # 2D. Portal A platform p1a(-1,2,1) + sculpted Roman portal arch + Morandi square corner tower
    add_tile_block(col_arch, "Tile_p1a", -1.0, 2.0, 1.0, pal["cream"], pal["cream_top"], pillar_h=1.80)
    add_hollow_arch_bay(col_arch, "PortalA_Arch", -1.36, 2.52, 1.0, 1.02, 1.54, 0.36, 0.96, 0.24, pal["cream"], axis="z")
    add_box(col_arch, "PortalA_Cap", -1.36, 4.10, 1.0, 0.32, 0.10, 1.12, pal["cream_top"], bevel=0.016)
    add_square_corner_tower(col_arch, "Tower_FrontRight", -1.45, 4.15, 1.0, 1.35, pal, with_terrace=True)

    # 2E. East wing double-tier mint-sage Roman colonnade along x=6, z=2..6
    add_colonnade(col_arch, "East_Col_Low", 6.0, 1.52, 4.0, 4, 1.05, 1.88, 0.33, 1.05, 0.86, pal["cream"], axis="z")
    add_box(col_arch, "East_Col_MidSlab", 6.0, 3.46, 4.0, 1.04, 0.14, 4.38, pal["cream_top"], bevel=0.02)
    add_colonnade(col_arch, "East_Col_Hi", 6.0, 3.54, 4.0, 4, 1.05, 1.56, 0.33, 0.82, 0.88, pal["sage"], axis="z")
    add_box(col_arch, "East_Col_TopSlab", 6.0, 5.14, 4.0, 1.04, 0.14, 4.38, pal["sage_top"], bevel=0.02)

    # Portal B platform p1b(6,5,2) + sculpted Roman portal arch + Morandi square corner tower
    add_tile_block(col_arch, "Tile_p1b", 6.0, 5.0, 2.0, pal["sage"], pal["sage_top"], pillar_h=0.46)
    add_hollow_arch_bay(col_arch, "PortalB_Arch", 6.0, 5.52, 1.64, 1.02, 1.54, 0.36, 0.96, 0.24, pal["cream"], axis="x")
    add_box(col_arch, "PortalB_Cap", 6.0, 7.10, 1.64, 1.12, 0.10, 0.32, pal["cream_top"], bevel=0.016)
    add_square_corner_tower(col_arch, "Tower_BackLeft", 6.0, 7.15, 1.56, 1.35, pal, with_terrace=True)

    add_tile_block(col_arch, "Tile_u0", 6.0, 5.0, 3.0, pal["sage"], pal["sage_top"], pillar_h=0.46)
    # Slider track s2 (6..7, 5, 4)
    add_box(col_arch, "Track_s2_Beam", 6.5, 4.88, 4.0, 2.24, 0.22, 0.84, pal["terra_deep"], bevel=0.02)
    add_box(col_arch, "Track_s2_Lip",  6.5, 5.00, 4.0, 2.30, 0.05, 0.90, pal["cream_top"], bevel=0.012)
    for rz in [-0.25, 0.25]:
        add_cylinder(col_arch, f"Track_s2_Rail_{rz:+.2f}", 6.5, 5.06, 4.0 + rz, 0.032, 0.032, 2.18, pal["brass"], segs=10, rot_euler=(0, math.pi * 0.5, 0))

    add_tile_block(col_arch, "Tile_u1", 6.0, 5.0, 5.0, pal["sage"], pal["sage_top"], pillar_h=0.46)
    add_tile_block(col_arch, "Tile_sw1_Pad", 6.0, 5.0, 6.0, pal["cream"], pal["sage_top"], pillar_h=0.52)

    # Decoy Escher stair dc_st(7,6,5, x+) -> dc_top(8,6,5)
    add_stair_flight(col_arch, "Stair_dc_st", 7.0, 5.50, 5.0, "x+", pal["terra"], steps=6)
    add_box(col_arch, "Stair_dc_Base", 7.0, 5.26, 5.0, 0.96, 0.48, 0.96, pal["cream"], bevel=0.018)
    add_tile_block(col_arch, "Tile_dc_top", 8.0, 6.0, 5.0, pal["cream"], pal["cream_top"], pillar_h=0.54)
    add_inverted_corbel(col_arch, "Corbel_dc_top", 8.0, 5.95, 5.0, 0.55, 0.85, pal["masonry"])

    # Upper terrace exit c_out(2,5,6) supported by clean vaulted pier
    add_tile_block(col_arch, "Tile_c_out", 2.0, 5.0, 6.0, pal["sage"], pal["sage_top"], pillar_h=0.52)
    add_hollow_arch_bay(col_arch, "Arch_c_out", 2.0, 1.52, 6.0, 1.02, 3.45, 0.34, 2.45, 0.88, pal["cream"], axis="x")

    # -------------------------------------------------------------------------
    # Module 3: Rotating 90° Pivot Bridge (lv2_hard_pivot.glb)
    # Pivot STRICTLY at (3, 5, 7); cantilever arm at local (0, 0, -1) = world (3, 5, 6)
    # -------------------------------------------------------------------------
    col_piv = create_collection("03_Lv2_Pivot_Bridge")
    add_box(col_piv, "Piv_Hub_Col", 3.0, 3.30, 7.0, 0.92, 3.55, 0.92, pal["sage"], bevel=0.026)
    add_box(col_piv, "Piv_Hub_Cap", 3.0, 5.46, 7.0, 1.02, 0.12, 1.02, pal["cream_top"], bevel=0.018)
    add_cylinder(col_piv, "Piv_Brass_Disc", 3.0, 5.55, 7.0, 0.34, 0.36, 0.06, pal["brass"], segs=16)
    add_box(col_piv, "Piv_Arm_Body", 3.0, 5.26, 6.0, 0.98, 0.42, 0.98, pal["sage"], bevel=0.026)
    add_box(col_piv, "Piv_Arm_Top",  3.0, 5.48, 6.0, 1.03, 0.08, 1.02, pal["sage_top"], bevel=0.016)
    add_box(col_piv, "Piv_Arm_Gold", 3.0, 5.54, 5.66, 0.96, 0.10, 0.24, pal["brass"], bevel=0.016)
    add_spoked_wheel(col_piv, "Piv_Crank_Wheel", 3.0, 4.46, 6.0, 0.42, pal["brass"], axis="x")

    # -------------------------------------------------------------------------
    # Module 4: Win-Assemble Mid Floating Island m1(6,8,3) -> m2(6,8,4) + Turret (lv2_hard_mid_island.glb)
    # Origin at (0, 0, 0) so winMidDelta offset works directly!
    # -------------------------------------------------------------------------
    col_mid = create_collection("04_Lv2_Mid_Island")
    add_tile_block(col_mid, "Mid_m1", 6.0, 8.0, 3.0, pal["sage"], pal["sage_top"], pillar_h=0.68)
    add_inverted_corbel(col_mid, "Mid_m1_Corbel", 6.0, 7.80, 3.0, 0.56, 0.78, pal["masonry"])
    add_tile_block(col_mid, "Mid_m2", 6.0, 8.0, 4.0, pal["cream"], pal["cream_top"], pillar_h=0.52)
    add_square_corner_tower(col_mid, "Mid_Back_Spire", 7.12, 7.85, 3.15, 1.55, pal, with_terrace=False)
    add_inverted_corbel(col_mid, "Mid_Spire_Corbel", 7.12, 7.85, 3.15, 0.44, 0.65, pal["cream"])

    # -------------------------------------------------------------------------
    # Module 5: Win-Assemble Hero Star Sanctuary g1(4,10,7) -> st4(4,11,8) -> g(4,11,9) (lv2_hard_hero_tower.glb)
    # Origin at (0, 0, 0) so winHeroDelta offset works directly!
    # -------------------------------------------------------------------------
    col_hero = create_collection("05_Lv2_Hero_Sanctuary")
    add_tile_block(col_hero, "Hero_g1", 4.0, 10.0, 7.0, pal["sage"], pal["sage_top"], pillar_h=0.52)
    add_stair_flight(col_hero, "Hero_st4", 4.0, 10.50, 8.0, "z+", pal["terra"], steps=6)
    add_box(col_hero, "Hero_st4_Under", 4.0, 10.26, 8.0, 0.96, 0.48, 0.98, pal["masonry"], bevel=0.02)
    # 3-stepped plinth & inverted corbel under g(4,11,9)
    add_box(col_hero, "Hero_Step1", 4.0, 10.96, 9.0, 1.76, 0.36, 1.76, pal["masonry"], bevel=0.025)
    add_box(col_hero, "Hero_Step2", 4.0, 11.24, 9.0, 1.48, 0.20, 1.48, pal["cream"], bevel=0.02)
    add_box(col_hero, "Hero_Step3", 4.0, 11.42, 9.0, 1.24, 0.16, 1.24, pal["cream_top"], bevel=0.016)
    add_inverted_corbel(col_hero, "Hero_Corbel", 4.0, 10.78, 9.0, 0.92, 1.15, pal["cream"])
    # 4-arched belfry sanctuary canopy (open arch clearance for wizard!)
    for px_c, pz_c in [(-0.44, -0.44), (0.44, -0.44), (-0.44, 0.44), (0.44, 0.44)]:
        add_box(col_hero, f"Hero_PBase_{px_c:+.1f}_{pz_c:+.1f}", 4.0 + px_c, 11.58, 9.0 + pz_c, 0.18, 0.12, 0.18, pal["terra"], bevel=0.012)
        add_cylinder(col_hero, f"Hero_Pillar_{px_c:+.1f}_{pz_c:+.1f}", 4.0 + px_c, 12.28, 9.0 + pz_c, 0.068, 0.076, 1.38, pal["cream_top"], segs=10)
    add_box(col_hero, "Hero_Entab",   4.0, 13.06, 9.0, 1.26, 0.14, 1.26, pal["cream"], bevel=0.02)
    add_box(col_hero, "Hero_Cornice", 4.0, 13.18, 9.0, 1.38, 0.10, 1.38, pal["terra"], bevel=0.018)
    add_cylinder(col_hero, "Hero_GoldRing", 4.0, 13.25, 9.0, 0.60, 0.62, 0.07, pal["brass"], segs=16)
    add_dome(col_hero, "Hero_Dome", 4.0, 13.26, 9.0, 0.56, pal["sage_deep"], u_segs=14, v_segs=6, flat=True)
    add_cylinder(col_hero, "Hero_Finial", 4.0, 13.88, 9.0, 0.02, 0.075, 0.18, pal["brass"], segs=8)

    blend_path = os.path.join(BLEND_DIR, "lv2_hard_modular.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[BLEND] Saved editable source: {blend_path}")

    render_4_angles("lv2", center_three=(3.0, 5.8, 3.2), ortho_scale=18.5)

    for col, obj_name, pivot_t, fname in [
        (col_cliff, "lv2_hard_cliff",      (0.0, 0.0, 0.0), "lv2_hard_cliff.glb"),
        (col_arch,  "lv2_hard_arch",       (0.0, 0.0, 0.0), "lv2_hard_arch.glb"),
        (col_piv,   "lv2_hard_pivot",      (3.0, 5.0, 7.0), "lv2_hard_pivot.glb"),
        (col_mid,   "lv2_hard_mid_island", (0.0, 0.0, 0.0), "lv2_hard_mid_island.glb"),
        (col_hero,  "lv2_hard_hero_tower", (0.0, 0.0, 0.0), "lv2_hard_hero_tower.glb"),
    ]:
        joined = apply_and_join_collection(col, obj_name, origin_three=pivot_t)
        if joined:
            export_obj_to_glb(joined, fname)
            bpy.data.objects.remove(joined, do_unlink=True)

    print("[DONE] Level 2 Hard modular .blend and .glb assets generated!")


if __name__ == "__main__":
    build_all()
