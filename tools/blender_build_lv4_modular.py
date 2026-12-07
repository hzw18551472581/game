#!/usr/bin/env python3
"""
Blender 4.3 headless modular modeling script for Level 4 Hard (《移山见桥》困难模式)
Strictly follows .agents/rules/glb-modeling.md & level4_moving_mountain_concept_1796555188360.jpg:
- Official Design Style Bible: C4D / OC Render soft-clay Morandi macaron palette
- Exact 1:1 coordinate alignment with subpackages/levels/geoLevels.js Level 4 Hard:
  Start s(2,1,0) -> a0(1,1,0) -> st1(1,2,1, z+) -> a1(1,2,2)
  Moving obelisk slider: blk(sh4: x=2, y=3, z=1..3) on embedded double brass rails
  Colonnade wing: b0(4,4,0) -> b1(5,4,0) -> b2(6,4,0) -> st2(6,5,1, z+) -> b3(6,5,2)
  Sundial pivot bridge: piv4(cx=6, y=5, cz=4; pA(-1), pC(0), pB(+1)) + twin spoked brass wheels
  Sun switch: sw1(8,5,4) triggers sunGate hidden jade ascent:
    c0(6,5,6) -> st2b(5,6,6, x-) -> h1(4,6,6) -> h0(3,6,6) -> st3(2,7,6, x-) -> st3b(1,8,6, x-) -> g(0,8,6)
- Exports editable assets/blend/lv4_hard_modular.blend + 5 modular .glb files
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
    add_stair_flight,
    add_hollow_arch_bay,
    add_colonnade,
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
    # Module 1: Faceted floating island sandstone cliff + 3D clouds (lv4_hard_cliff.glb)
    # -------------------------------------------------------------------------
    col_cliff = create_collection("01_Lv4_Cliffs_And_Clouds")
    add_faceted_cliff(col_cliff, "Cliff_Lv4_Main", 3.4, -0.05, 3.6, 4.55, 4.35, 3.85, pal["rock"], seed=41)
    add_faceted_cliff(col_cliff, "Cliff_Lv4_Temple", 0.2, 0.25, 5.8, 1.95, 1.85, 3.25, pal["rock"], seed=42)
    add_cloud_cluster(col_cliff, "Cloud_L4_FL", -1.6, -1.0, -0.6, scale=1.25, mat=pal["cloud"], seed=1)
    add_cloud_cluster(col_cliff, "Cloud_L4_FR", 7.8, -0.8, -0.8, scale=1.20, mat=pal["cloud"], seed=2)
    add_cloud_cluster(col_cliff, "Cloud_L4_BL", -2.2, 0.4, 7.6, scale=1.22, mat=pal["cloud"], seed=3)
    add_cloud_cluster(col_cliff, "Cloud_L4_BR", 9.2, 0.2, 6.8, scale=1.18, mat=pal["cloud"], seed=4)

    # -------------------------------------------------------------------------
    # Module 2: Static Courtyard & Temple Architecture (lv4_hard_arch.glb)
    # -------------------------------------------------------------------------
    col_arch = create_collection("02_Lv4_Static_Architecture")

    # 2A. Main arched-skirt floating courtyard deck (z=0.60..6.60 so start s/a0 cantilevers cleanly!)
    add_box(col_arch, "Court_Deck_Body", 3.3, 0.16, 3.6, 6.4, 0.68, 6.0, pal["cream"], bevel=0.03)
    add_box(col_arch, "Court_Deck_Top",  3.3, 0.52, 3.6, 6.56, 0.12, 6.16, pal["cream_top"], bevel=0.02)
    add_colonnade(col_arch, "Skirt_Front_X", 3.3, -0.10, 0.56, 5, 1.24, 0.62, 0.34, 0.26, 0.22, pal["masonry"], axis="x")
    add_colonnade(col_arch, "Skirt_Front_Z", 0.16, -0.10, 3.6, 5, 1.18, 0.62, 0.34, 0.26, 0.22, pal["masonry"], axis="z")

    # Central water pool stone curb framing the live animated water mirror at (3.6, 0.64, 3.6)
    for tag, bx, bz, sx, sz in [
        ("N", 3.6, 5.26, 3.68, 0.32), ("S", 3.6, 1.94, 3.68, 0.32),
        ("W", 1.94, 3.6, 0.32, 3.04), ("E", 5.26, 3.6, 0.32, 3.04),
    ]:
        add_box(col_arch, f"PoolCurb_{tag}", bx, 0.62, bz, sx, 0.14, sz, pal["cream_top"], bevel=0.014)
        add_box(col_arch, f"PoolLiner_{tag}", bx, 0.58, bz, sx * 0.94, 0.08, sz * 0.94, pal["sage_top"], bevel=0.01)

    # 2B. Cantilevered start balcony s(2,1,0) -> a0(1,1,0) -> st1(1,2,1) -> a1(1,2,2)
    add_tile_block(col_arch, "Tile_s",  2.0, 1.0, 0.0, pal["cream"], pal["cream_top"], pillar_h=1.06)
    add_tile_block(col_arch, "Tile_a0", 1.0, 1.0, 0.0, pal["cream"], pal["cream_top"], pillar_h=1.06)
    add_box(col_arch, "Start_Dado", 1.5, 0.78, 0.0, 2.08, 0.16, 1.08, pal["terra"], bevel=0.016)
    # Sculpted balcony balustrade around s(2,1,0)
    add_box(col_arch, "Bal_Rail_E", 2.46, 1.72, 0.0, 0.07, 0.07, 0.96, pal["cream_top"], bevel=0.01)
    add_box(col_arch, "Bal_Rail_S", 2.0, 1.72, -0.46, 0.96, 0.07, 0.07, pal["cream_top"], bevel=0.01)
    add_box(col_arch, "Bal_Rail_N", 2.0, 1.72, 0.46, 0.96, 0.07, 0.07, pal["cream_top"], bevel=0.01)
    for bx, bz in [(2.46, -0.35), (2.46, 0.0), (2.46, 0.35), (1.72, -0.46), (2.10, -0.46), (1.72, 0.46), (2.10, 0.46)]:
        add_box(col_arch, f"Bal_Post_{bx:.2f}_{bz:.2f}", bx, 1.58, bz, 0.06, 0.24, 0.06, pal["cream"], bevel=0.008)

    add_stair_flight(col_arch, "Stair_st1", 1.0, 1.50, 1.0, "z+", pal["cream_top"], steps=6)
    for sx_off in [-0.46, 0.46]:
        add_box(col_arch, f"Stair_st1_Curb_{sx_off:+.2f}", 1.0 + sx_off, 2.02, 1.0, 0.10, 0.64, 0.98, pal["terra"], bevel=0.014)
    add_box(col_arch, "Stair_st1_Base", 1.0, 0.98, 1.0, 0.96, 0.96, 0.96, pal["cream"], bevel=0.02)
    add_tile_block(col_arch, "Tile_a1", 1.0, 2.0, 2.0, pal["cream"], pal["cream_top"], pillar_h=1.92)

    # 2C. Embedded Double Brass Track for Moving Obelisk blk(x=2, y=3, z=1..3) + Mint Foreground Mini-Pavilion
    add_box(col_arch, "Obelisk_Track_Base", 2.0, 1.26, 2.0, 1.04, 1.52, 3.48, pal["cream"], bevel=0.024)
    add_box(col_arch, "Obelisk_Track_Cap",  2.0, 2.05, 2.0, 1.10, 0.12, 3.54, pal["cream_top"], bevel=0.016)
    for rx in [1.76, 2.24]:
        add_cylinder(col_arch, f"Obelisk_Rail_{rx:.2f}", rx, 2.14, 2.0, 0.042, 0.042, 3.34, pal["brass"], segs=10, rot_euler=(math.pi * 0.5, 0, 0))

    # Slender 4-pillared mint-sage mini-pavilion matching concept render foreground right!
    for dx, dz in [(-0.24, -0.24), (0.24, -0.24), (-0.24, 0.24), (0.24, 0.24)]:
        add_box(col_arch, f"MiniPav_Col_{dx:+.2f}_{dz:+.2f}", 1.0 + dx, 1.26, 4.15 + dz, 0.13, 1.38, 0.13, pal["sage"], bevel=0.012)
    add_hollow_arch_bay(col_arch, "MiniPav_ArchX", 1.0, 1.58, 4.15, 0.64, 0.54, 0.20, 0.14, 0.62, pal["sage"], axis="x")
    add_box(col_arch, "MiniPav_Cornice", 1.0, 2.14, 4.15, 0.72, 0.12, 0.72, pal["sage_top"], bevel=0.014)
    add_dome(col_arch, "MiniPav_Dome", 1.0, 2.20, 4.15, 0.30, pal["sage_deep"], u_segs=12, v_segs=5, flat=True)

    # 2D. Three-bay mint-sage Roman colonnade b0(4,4,0)..b2(6,4,0) + parapet + coral stair st2(6,5,1) -> b3(6,5,2)
    for tid, tx in [("b0", 4.0), ("b1", 5.0), ("b2", 6.0)]:
        add_tile_block(col_arch, f"Tile_{tid}", tx, 4.0, 0.0, pal["sage"], pal["sage_top"], pillar_h=0.52)
    add_colonnade(col_arch, "Left_Arcade_F", 5.0, 0.56, 0.32, 3, 0.98, 3.40, 0.34, 2.52, 0.24, pal["cream"], axis="x")
    add_colonnade(col_arch, "Left_Arcade_B", 5.0, 0.56, -0.32, 3, 0.98, 3.40, 0.34, 2.52, 0.24, pal["sage"], axis="x")
    add_box(col_arch, "Left_Parapet_Rail", 5.0, 4.78, -0.46, 2.94, 0.08, 0.08, pal["cream_top"], bevel=0.01)
    for bx in [3.75, 4.25, 4.75, 5.25, 5.75, 6.25]:
        add_box(col_arch, f"Left_Parapet_Post_{bx:.2f}", bx, 4.62, -0.46, 0.07, 0.26, 0.07, pal["cream"], bevel=0.008)

    add_stair_flight(col_arch, "Stair_st2", 6.0, 4.50, 1.0, "z+", pal["terra"], steps=6)
    add_box(col_arch, "Stair_st2_Base", 6.0, 2.48, 1.0, 0.96, 3.92, 0.96, pal["cream"], bevel=0.022)
    add_tile_block(col_arch, "Tile_b3", 6.0, 5.0, 2.0, pal["cream"], pal["sage_top"], pillar_h=0.52)
    add_hollow_arch_bay(col_arch, "Arch_b3_X", 6.0, 0.56, 1.62, 0.96, 4.38, 0.34, 3.52, 0.22, pal["cream"], axis="x")
    add_hollow_arch_bay(col_arch, "Arch_b3_Z", 5.62, 0.56, 2.0, 0.96, 4.38, 0.34, 3.52, 0.22, pal["sage"], axis="z")

    # Slim gilded pivot spindle at (6, 4) (non-obstructing support for piv4)
    add_box(col_arch, "Pivot_Base_Plinth", 6.0, 0.66, 4.0, 0.68, 0.18, 0.68, pal["cream_top"], bevel=0.016)
    add_cylinder(col_arch, "Pivot_Brass_Spindle", 6.0, 2.65, 4.0, 0.085, 0.10, 3.90, pal["brass"], segs=10)

    # 2E. Rear 3-bay colonnade supporting c0(6,5,6) -> st2b(5,6,6, x-) + sw1 pad (8,5,4)
    add_tile_block(col_arch, "Tile_c0", 6.0, 5.0, 6.0, pal["cream"], pal["sage_top"], pillar_h=0.52)
    add_colonnade(col_arch, "Back_Gallery", 5.0, 0.56, 6.0, 3, 0.98, 4.38, 0.34, 3.48, 0.90, pal["cream"], axis="x")
    add_stair_flight(col_arch, "Stair_st2b", 5.0, 5.50, 6.0, "x-", pal["cream_top"], steps=6)
    add_tile_block(col_arch, "Tile_sw1_Pad", 8.0, 5.0, 4.0, pal["cream"], pal["cream_top"], pillar_h=1.12)
    add_box(col_arch, "Sw1_Corbel_A", 8.0, 4.18, 4.0, 0.72, 0.44, 0.72, pal["masonry"], bevel=0.016)
    add_box(col_arch, "Sw1_Corbel_B", 8.0, 3.82, 4.0, 0.44, 0.34, 0.44, pal["terra"], bevel=0.014)

    # 2F. Stepped Sandstone Sanctuary Temple & Golden-Dome Pavilion at g(0,8,6) (concept hero!)
    add_colonnade(col_arch, "Temple_FrontPorch", 0.95, 0.56, 5.5, 2, 0.94, 3.58, 0.30, 2.72, 0.84, pal["cream"], axis="z")
    add_box(col_arch, "Temple_Lower_Mass", 0.0, 2.76, 6.0, 1.88, 4.44, 1.88, pal["cream"], bevel=0.028)
    add_box(col_arch, "Temple_Terra_Band", 0.0, 5.00, 6.0, 1.98, 0.16, 1.98, pal["terra"], bevel=0.018)
    add_box(col_arch, "Temple_Upper_Mass", 0.0, 6.50, 6.0, 1.48, 2.94, 1.48, pal["masonry"], bevel=0.026)
    add_tile_block(col_arch, "Tile_g", 0.0, 8.0, 6.0, pal["cream"], pal["cream_top"], pillar_h=0.56)
    # 4-pillared golden-dome gazebo at (0, 8.52, 6)
    for dx, dz in [(-0.42, -0.42), (0.42, -0.42), (-0.42, 0.42), (0.42, 0.42)]:
        add_box(col_arch, f"Gazebo_Base_{dx:+.1f}_{dz:+.1f}", dx, 8.58, 6.0 + dz, 0.18, 0.12, 0.18, pal["terra"], bevel=0.012)
        add_cylinder(col_arch, f"Gazebo_Col_{dx:+.1f}_{dz:+.1f}", dx, 9.34, 6.0 + dz, 0.068, 0.076, 1.56, pal["cream_top"], segs=10)
    add_box(col_arch, "Gazebo_Entab",   0.0, 10.14, 6.0, 1.24, 0.14, 1.24, pal["cream"], bevel=0.018)
    add_box(col_arch, "Gazebo_Cornice", 0.0, 10.26, 6.0, 1.36, 0.12, 1.36, pal["terra"], bevel=0.018)
    add_dome(col_arch, "Gazebo_GoldDome", 0.0, 10.30, 6.0, 0.54, pal["brass"], u_segs=16, v_segs=7, flat=False)
    add_cylinder(col_arch, "Gazebo_Finial", 0.0, 10.92, 6.0, 0.02, 0.07, 0.22, pal["brass"], segs=8)

    # -------------------------------------------------------------------------
    # Module 3: Moving Relief Obelisk Tower Slider blk (lv4_moving_obelisk.glb)
    # Origin strictly at (0, 0, 0) -> placed at (2, 3, 1)!
    # -------------------------------------------------------------------------
    col_ob = create_collection("03_Lv4_Moving_Obelisk")
    add_box(col_ob, "Obelisk_Plinth", 0.0, -0.44, 0.0, 0.90, 0.88, 0.90, pal["terra"], bevel=0.026)
    add_box(col_ob, "Obelisk_Shaft",  0.0,  0.88, 0.0, 0.78, 1.84, 0.78, pal["terra"], bevel=0.024)
    add_box(col_ob, "Obelisk_Collar", 0.0,  1.82, 0.0, 0.88, 0.14, 0.88, pal["cream_top"], bevel=0.016)
    add_box(col_ob, "Obelisk_Relief_X", 0.0, 0.88, 0.0, 0.82, 1.44, 0.54, pal["sage"], bevel=0.016)
    add_box(col_ob, "Obelisk_Relief_Z", 0.0, 0.88, 0.0, 0.54, 1.44, 0.82, pal["sage"], bevel=0.016)
    add_pyramid(col_ob, "Obelisk_GoldCap", 0.0, 1.89, 0.0, 0.52, 0.66, pal["brass"], sides=4)
    for dz in [-0.20, 0.0, 0.20]:
        add_cylinder(col_ob, f"Obelisk_DotE_{dz:+.2f}",  0.44, 0.88, dz, 0.048, 0.048, 0.04, pal["cream_top"], segs=8, rot_euler=(0, math.pi * 0.5, 0))
        add_cylinder(col_ob, f"Obelisk_DotW_{dz:+.2f}", -0.44, 0.88, dz, 0.048, 0.048, 0.04, pal["cream_top"], segs=8, rot_euler=(0, math.pi * 0.5, 0))

    # -------------------------------------------------------------------------
    # Module 4: Iconic 3-Tile Sundial Pivot Bridge + Twin Spoked Wheels (lv4_sundial_pivot.glb)
    # Pivot strictly at (0, 0, 0) -> placed at (6, 5, 4)!
    # -------------------------------------------------------------------------
    col_piv = create_collection("04_Lv4_Sundial_Pivot")
    for px, smat in [(-1.0, pal["terra"]), (0.0, pal["cream"]), (1.0, pal["terra"])]:
        add_box(col_piv, f"Sundial_Tile_{px:+.0f}", px, 0.28, 0.0, 0.98, 0.44, 0.98, smat, bevel=0.024)
        add_box(col_piv, f"Sundial_Top_{px:+.0f}",  px, 0.50, 0.0, 1.02, 0.08, 1.02, pal["brass"], bevel=0.014)
    add_cylinder(col_piv, "Sundial_Disc", 0.0, 0.56, 0.0, 0.36, 0.38, 0.05, pal["sun"], segs=16)
    add_pyramid(col_piv, "Sundial_Gnomon", 0.0, 0.58, 0.0, 0.16, 0.36, pal["brass"], sides=3)
    add_cylinder(col_piv, "Sundial_Axle", 0.0, -0.22, 0.0, 0.12, 0.12, 0.94, pal["brass"], segs=10, rot_euler=(math.pi * 0.5, 0, 0))
    add_spoked_wheel(col_piv, "Sundial_Wheel_N", 0.0, -0.42,  0.32, 0.42, pal["brass"], axis="z")
    add_spoked_wheel(col_piv, "Sundial_Wheel_S", 0.0, -0.42, -0.32, 0.42, pal["brass"], axis="z")

    # -------------------------------------------------------------------------
    # Module 5: Hidden SunGate Jade Grand Staircase (lv4_hidden_jade_stairs.glb)
    # Origin at (0, 0, 0)!
    # -------------------------------------------------------------------------
    col_hid = create_collection("05_Lv4_Hidden_Jade_Stairs")
    add_tile_block(col_hid, "Hid_h1", 4.0, 6.0, 6.0, pal["cream"], pal["sage_top"], pillar_h=0.46)
    add_tile_block(col_hid, "Hid_h0", 3.0, 6.0, 6.0, pal["cream"], pal["sage_top"], pillar_h=0.46)
    add_hollow_arch_bay(col_hid, "Hid_Arch", 3.0, 0.56, 6.0, 0.94, 5.44, 0.32, 4.55, 0.72, pal["cream"], axis="x")
    add_stair_flight(col_hid, "Hid_st3",  2.0, 6.50, 6.0, "x-", pal["sage_deep"], steps=6)
    add_stair_flight(col_hid, "Hid_st3b", 1.0, 7.50, 6.0, "x-", pal["sage_deep"], steps=6)
    for rz in [5.54, 6.46]:
        add_box(col_hid, f"Hid_Curb_{rz:.2f}", 1.5, 7.65, rz, 2.08, 0.18, 0.10, pal["cream_top"], bevel=0.012)

    blend_path = os.path.join(BLEND_DIR, "lv4_hard_modular.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[BLEND] Saved editable source: {blend_path}")

    render_4_angles("lv4", center_three=(3.5, 4.8, 3.4), ortho_scale=18.2)

    for col, obj_name, pivot_t, fname in [
        (col_cliff, "lv4_hard_cliff",         (0.0, 0.0, 0.0), "lv4_hard_cliff.glb"),
        (col_arch,  "lv4_hard_arch",          (0.0, 0.0, 0.0), "lv4_hard_arch.glb"),
        (col_ob,    "lv4_moving_obelisk",     (0.0, 0.0, 0.0), "lv4_moving_obelisk.glb"),
        (col_piv,   "lv4_sundial_pivot",      (0.0, 0.0, 0.0), "lv4_sundial_pivot.glb"),
        (col_hid,   "lv4_hidden_jade_stairs", (0.0, 0.0, 0.0), "lv4_hidden_jade_stairs.glb"),
    ]:
        joined = apply_and_join_collection(col, obj_name, origin_three=pivot_t)
        if joined:
            export_obj_to_glb(joined, fname)
            bpy.data.objects.remove(joined, do_unlink=True)

    print("[DONE] Level 4 Hard modular .blend and .glb assets generated!")


if __name__ == "__main__":
    build_all()
