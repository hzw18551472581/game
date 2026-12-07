#!/usr/bin/env python3
"""
Blender 4.3 headless modular modeling script for Level 3 Hard (《彼降此连》困难模式)
Strictly follows .agents/rules/glb-modeling.md & level3_concept_v2_1796492334160.jpg:
- Official Design Style Bible: C4D / OC Render soft-clay Morandi macaron palette
- Exact 1:1 coordinate alignment with subpackages/levels/geoLevels.js Level 3 Hard:
  Start s(2,1,0) -> a0(1,1,0) -> a1(0,1,0) -> st1(0,2,1, z+) -> elA(0,2..4,2)
  West viaduct: b0(0,4,3) -> b1(0,4,4) -> b1b(1,4,4) -> b2(2,4,4)
  East pulley: elB(4,4..2,1) -> e0(5,4,1) -> st2(5,5,2, z+) -> r1(5,5,3) -> sw1(6,5,3)
  Hidden belfrySky: h1(5,6,4, z+) + w_blk(4..2,6,4) on heavy gilded double I-beam track
  Upper ascent: st3(2,7,5, z+) -> p1(2,7,6) -> illusion -> g1(5,9,4) -> g2(5,9,5) -> g3(3,10,4) -> g(2,10,4)
- Zero pillar clipping: g1/g2 column strictly at (5,5); g3 & g belfry use floating corbels above y=8.45!
- Exports editable assets/blend/lv3_hard_modular.blend + 5 modular .glb files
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
    add_conical_turret,
    apply_and_join_collection,
    export_obj_to_glb,
    render_4_angles,
)


def build_domed_pulley_pavilion(col, prefix, px, pz, pal):
    """Tall open-arched pulley pavilion with slender mint columns & cream dome so elA/elB stay 100% visible."""
    # 4 slender corner pillars with mint bands
    for dx, dz in [(-0.74, -0.74), (0.74, -0.74), (-0.74, 0.74), (0.74, 0.74)]:
        add_box(col, f"{prefix}_Col_{dx:+.1f}_{dz:+.1f}", px + dx, 3.42, pz + dz, 0.14, 5.55, 0.14, pal["sage"], bevel=0.014)
        add_box(col, f"{prefix}_Band_{dx:+.1f}_{dz:+.1f}", px + dx, 2.55, pz + dz, 0.20, 0.12, 0.20, pal["sage_top"], bevel=0.012)
        add_box(col, f"{prefix}_Cap_{dx:+.1f}_{dz:+.1f}", px + dx, 6.14, pz + dz, 0.22, 0.12, 0.22, pal["cream_top"], bevel=0.012)
    # 4 upper arch spandrels framing the shaft cleanly (high clearance above y=4.8)
    add_hollow_arch_bay(col, f"{prefix}_ArchN", px, 4.55, pz + 0.72, 1.48, 1.62, 0.56, 0.85, 0.12, pal["cream"], axis="x")
    add_hollow_arch_bay(col, f"{prefix}_ArchS", px, 4.55, pz - 0.72, 1.48, 1.62, 0.56, 0.85, 0.12, pal["cream"], axis="x")
    add_hollow_arch_bay(col, f"{prefix}_ArchE", px + 0.72, 4.55, pz, 1.48, 1.62, 0.56, 0.85, 0.12, pal["cream"], axis="z")
    add_hollow_arch_bay(col, f"{prefix}_ArchW", px - 0.72, 4.55, pz, 1.48, 1.62, 0.56, 0.85, 0.12, pal["cream"], axis="z")
    # Entablature + drum + sage collar + cream dome + pulley bracket
    add_box(col, f"{prefix}_RoofSlab", px, 6.22, pz, 1.72, 0.16, 1.72, pal["cream_top"], bevel=0.02)
    add_cylinder(col, f"{prefix}_Drum", px, 6.38, pz, 0.66, 0.70, 0.20, pal["sage_top"], segs=14)
    add_dome(col, f"{prefix}_Dome", px, 6.46, pz, 0.66, pal["cream_top"], u_segs=14, v_segs=6, flat=False)
    add_box(col, f"{prefix}_Bracket", px, 7.10, pz, 0.18, 0.42, 0.18, pal["terra"], bevel=0.014)


def build_all():
    clear_scene()
    setup_cycles_scene()
    pal = make_morandi_palette()

    # -------------------------------------------------------------------------
    # Module 1: Faceted floating island cliff + 3D clouds (lv3_hard_cliff.glb)
    # -------------------------------------------------------------------------
    col_cliff = create_collection("01_Lv3_Cliffs_And_Clouds")
    add_faceted_cliff(col_cliff, "Cliff_Lv3_Island", 2.6, 0.08, 2.4, 4.65, 4.55, 3.85, pal["rock"], seed=31)
    add_cloud_cluster(col_cliff, "Cloud_L3_FL", -2.2, -0.8, -1.8, scale=1.28, mat=pal["cloud"], seed=1)
    add_cloud_cluster(col_cliff, "Cloud_L3_FR", 7.4, -0.9, -1.6, scale=1.22, mat=pal["cloud"], seed=2)
    add_cloud_cluster(col_cliff, "Cloud_L3_BL", -2.4, -0.5, 6.2, scale=1.18, mat=pal["cloud"], seed=3)
    add_cloud_cluster(col_cliff, "Cloud_L3_BR", 7.6, -0.4, 6.0, scale=1.26, mat=pal["cloud"], seed=4)

    # -------------------------------------------------------------------------
    # Module 2: Static Sanctuary Architecture (lv3_hard_arch.glb)
    # -------------------------------------------------------------------------
    col_arch = create_collection("02_Lv3_Static_Architecture")

    # 2A. Main courtyard deck slab + front arched wall apron
    add_box(col_arch, "Deck_Main_Body", 2.6, 0.22, 2.4, 7.2, 0.62, 6.8, pal["cream"], bevel=0.03)
    add_box(col_arch, "Deck_Main_Top",  2.6, 0.56, 2.4, 7.36, 0.10, 6.96, pal["cream_top"], bevel=0.02)
    add_colonnade(col_arch, "Deck_Apron_S", 2.6, -0.10, -0.96, 5, 1.32, 0.64, 0.36, 0.26, 0.22, pal["masonry"], axis="x")
    add_colonnade(col_arch, "Deck_Apron_E", 6.16, -0.10, 2.4, 5, 1.28, 0.64, 0.36, 0.26, 0.22, pal["masonry"], axis="z")

    # 2B. Start terrace s(2,1,0) -> a0(1,1,0) -> a1(0,1,0) -> coral stair st1(0,2,1, z+)
    for tid, tx in [("s", 2.0), ("a0", 1.0), ("a1", 0.0)]:
        add_tile_block(col_arch, f"Tile_{tid}", tx, 1.0, 0.0, pal["cream"], pal["cream_top"], pillar_h=0.92)
    add_stair_flight(col_arch, "Stair_st1", 0.0, 1.50, 1.0, "z+", pal["terra"], steps=6)
    add_box(col_arch, "Stair_st1_Base", 0.0, 1.02, 1.0, 0.96, 0.96, 0.96, pal["cream"], bevel=0.02)

    # 2C. Twin open-arched pulley pavilions at elA(0,2) and elB(4,1)
    build_domed_pulley_pavilion(col_arch, "PavA", 0.0, 2.0, pal)
    build_domed_pulley_pavilion(col_arch, "PavB", 4.0, 1.0, pal)

    # 2D. Two-tier mint-sage sunken water basin rims (matches live waterPool + waterfall at (2.05,0.57,1.80) & (2.55,2.34,2.75))
    # Lower basin surround
    for tag, bx, bz, sx, sz in [
        ("LowN", 2.05, 2.68, 2.04, 0.18), ("LowS", 2.05, 0.92, 2.04, 0.18),
        ("LowW", 1.10, 1.80, 0.18, 1.84), ("LowE", 3.00, 1.80, 0.18, 1.84),
    ]:
        add_box(col_arch, f"Basin_{tag}", bx, 0.66, bz, sx, 0.16, sz, pal["sage_top"], bevel=0.012)
    # Upper basin pedestal & surround
    add_box(col_arch, "Basin_UpPedestal", 2.55, 1.46, 2.75, 1.72, 1.72, 1.32, pal["sage"], bevel=0.024)
    for tag, bx, bz, sx, sz in [
        ("UpN", 2.55, 3.38, 1.76, 0.18), ("UpW", 1.72, 2.75, 0.18, 1.32), ("UpE", 3.38, 2.75, 0.18, 1.32),
    ]:
        add_box(col_arch, f"Basin_{tag}", bx, 2.40, bz, sx, 0.18, sz, pal["sage_top"], bevel=0.012)

    # 2E. West coral-peach arched viaduct b0(0,4,3) -> b1(0,4,4) -> b1b(1,4,4) -> b2(2,4,4)
    for tid, tx, tz, smat in [
        ("b0", 0.0, 3.0, pal["terra"]), ("b1", 0.0, 4.0, pal["cream"]),
        ("b1b", 1.0, 4.0, pal["terra"]), ("b2", 2.0, 4.0, pal["terra"]),
    ]:
        add_tile_block(col_arch, f"Tile_{tid}", tx, 4.0, tz, smat, pal["cream_top"], pillar_h=0.52)
    add_colonnade(col_arch, "West_Viaduct_Z", 0.0, 0.60, 3.5, 2, 0.96, 3.38, 0.30, 2.05, 0.84, pal["cream"], axis="z")
    add_colonnade(col_arch, "West_Viaduct_X", 1.5, 0.60, 4.0, 2, 0.96, 3.38, 0.30, 2.05, 0.84, pal["terra"], axis="x")

    # 2F. East coral viaduct e0(5,4,1) -> st2(5,5,2) -> r1(5,5,3) -> sw1(6,5,3)
    add_tile_block(col_arch, "Tile_e0", 5.0, 4.0, 1.0, pal["cream"], pal["cream_top"], pillar_h=3.85)
    add_stair_flight(col_arch, "Stair_st2", 5.0, 4.50, 2.0, "z+", pal["terra"], steps=6)
    add_colonnade(col_arch, "East_Viaduct", 5.0, 0.60, 2.5, 2, 0.96, 3.88, 0.30, 2.35, 0.86, pal["terra"], axis="z")
    add_tile_block(col_arch, "Tile_r1", 5.0, 5.0, 3.0, pal["cream"], pal["cream_top"], pillar_h=4.85)
    add_tile_block(col_arch, "Tile_sw1_Pad", 6.0, 5.0, 3.0, pal["masonry"], pal["cream_top"], pillar_h=4.85)

    # 2G. Iconic Heavy Gilded Brass Double I-Beam Girder Track (x=1.62..4.48, y=5.48, z=4.0)
    for rz in [-0.45, 0.45]:
        add_box(col_arch, f"Girder_Web_{rz:+.2f}", 3.05, 5.44, 4.0 + rz, 2.86, 0.16, 0.10, pal["brass"], bevel=0.012)
        add_box(col_arch, f"Girder_Cap_{rz:+.2f}", 3.05, 5.54, 4.0 + rz, 2.86, 0.06, 0.16, pal["terra"], bevel=0.01)
    for rb in range(5):
        add_box(col_arch, f"Girder_Cross_{rb}", 1.95 + rb * 0.55, 5.38, 4.0, 0.10, 0.10, 0.96, pal["terra_deep"], bevel=0.01)

    # 2H. Upper climb st3(2,7,5, z+) -> p1(2,7,6)
    add_stair_flight(col_arch, "Stair_st3", 2.0, 6.50, 5.0, "z+", pal["terra"], steps=6)
    add_box(col_arch, "Stair_st3_Base", 2.0, 3.55, 5.0, 0.88, 5.88, 0.88, pal["cream"], bevel=0.022)
    add_tile_block(col_arch, "Tile_p1", 2.0, 7.0, 6.0, pal["cream"], pal["cream_top"], pillar_h=6.85)

    # 2I. Upper Sanctuary Platform g1(5,9,4) & g2(5,9,5) (single clean column strictly at (5,5)!)
    add_tile_block(col_arch, "Tile_g1", 5.0, 9.0, 4.0, pal["cream"], pal["cream_top"], pillar_h=0.58)
    add_tile_block(col_arch, "Tile_g2", 5.0, 9.0, 5.0, pal["cream"], pal["cream_top"], pillar_h=0.58)
    add_box(col_arch, "Col_g2_Support", 5.0, 4.65, 5.0, 0.84, 8.15, 0.84, pal["cream"], bevel=0.022)

    # 2J. Floating Corbelled Bridge g3(3,10,4) + Golden Belfry Cathedral g(2,10,4) + Twin Corbelled Turrets (ZERO clipping!)
    add_tile_block(col_arch, "Tile_g3", 3.0, 10.0, 4.0, pal["cream"], pal["cream_top"], pillar_h=0.62)
    add_inverted_corbel(col_arch, "Corbel_g3", 3.0, 9.78, 4.0, 0.52, 0.74, pal["masonry"])

    # Goal Belfry Cathedral plinth & corbel at (2, 10, 4) (bottom stops cleanly at y = 8.45!)
    add_box(col_arch, "Belfry_Top",    2.0, 10.45, 4.0, 1.24, 0.14, 1.24, pal["cream_top"], bevel=0.018)
    add_box(col_arch, "Belfry_Deck",   2.0, 10.10, 4.0, 1.14, 0.54, 1.14, pal["cream"], bevel=0.022)
    add_box(col_arch, "Belfry_Terra",  2.0, 9.60, 4.0, 0.98, 0.44, 0.98, pal["terra"], bevel=0.02)
    add_inverted_corbel(col_arch, "Belfry_Corbel", 2.0, 9.38, 4.0, 0.62, 0.90, pal["masonry"])
    # 4-arched tall open belfry canopy (clear arch height > 1.02 so wizard hat never clips!)
    add_hollow_arch_bay(col_arch, "Belfry_ArchN", 2.0, 10.52, 4.50, 1.16, 1.44, 0.30, 0.74, 0.14, pal["cream"], axis="x")
    add_hollow_arch_bay(col_arch, "Belfry_ArchS", 2.0, 10.52, 3.50, 1.16, 1.44, 0.30, 0.74, 0.14, pal["cream"], axis="x")
    add_hollow_arch_bay(col_arch, "Belfry_ArchE", 2.50, 10.52, 4.0, 1.16, 1.44, 0.30, 0.74, 0.14, pal["cream"], axis="z")
    add_hollow_arch_bay(col_arch, "Belfry_ArchW", 1.50, 10.52, 4.0, 1.16, 1.44, 0.30, 0.74, 0.14, pal["cream"], axis="z")
    add_box(col_arch, "Belfry_Cornice", 2.0, 11.98, 4.0, 1.32, 0.14, 1.32, pal["cream_top"], bevel=0.018)
    add_pyramid(col_arch, "Belfry_GoldRoof", 2.0, 12.05, 4.0, 0.92, 1.38, pal["brass"], sides=4)

    # Twin corner Morandi lavender conical turrets on lower deck & upper belfry
    add_conical_turret(col_arch, "Turret_FrontL", -0.95, 0.56, -0.90, 0.42, 1.80, pal, "lavender")
    add_conical_turret(col_arch, "Turret_FrontR",  6.05, 0.56, -0.90, 0.42, 1.80, pal, "lavender")
    for idx, (tx, tz) in enumerate([(0.95, 3.35), (2.15, 2.75)]):
        add_conical_turret(col_arch, f"Turret_Top_{idx}", tx, 8.85, tz, 0.35, 1.50, pal, "lavender")
        add_inverted_corbel(col_arch, f"Turret_TopCorbel_{idx}", tx, 8.85, tz, 0.38, 0.68, pal["cream"], sides=10, rot_z=0.0)
        dx, dz = 2.0 - tx, 4.0 - tz
        add_box(col_arch, f"Turret_Brace_{idx}", (2.0 + tx) * 0.5, 9.48, (4.0 + tz) * 0.5, math.hypot(dx, dz) + 0.08, 0.32, 0.32, pal["cream"], bevel=0.016, rot_y=-math.atan2(dz, dx))

    # -------------------------------------------------------------------------
    # Module 3: Pulley Elevator Carriage (lv3_pulley_car.glb) - instanced for elA & elB
    # Origin strictly at (0, 0, 0)!
    # -------------------------------------------------------------------------
    col_car = create_collection("03_Lv3_Pulley_Car")
    add_box(col_car, "Car_Body", 0.0, 0.24, 0.0, 0.96, 0.46, 0.96, pal["terra"], bevel=0.028)
    add_box(col_car, "Car_Top",  0.0, 0.48, 0.0, 1.02, 0.08, 1.02, pal["cream_top"], bevel=0.016)
    for rx in [-0.44, 0.44]:
        add_box(col_car, f"Car_GoldTrim_{rx:+.2f}", rx, 0.52, 0.0, 0.05, 0.05, 0.92, pal["brass"], bevel=0.008)
    for dx in [-0.20, 0.0, 0.20]:
        add_cylinder(col_car, f"Car_Dot_{dx:+.2f}", dx, 0.54, 0.0, 0.045, 0.045, 0.03, pal["brass"], segs=8)

    # -------------------------------------------------------------------------
    # Module 4: Spoked Brass Pulley Wheel (lv3_pulley_wheel.glb) - instanced for pulleyA & pulleyB
    # Origin strictly at (0, 0, 0)!
    # -------------------------------------------------------------------------
    col_wheel = create_collection("04_Lv3_Pulley_Wheel")
    add_spoked_wheel(col_wheel, "Pulley_Wheel", 0.0, 0.0, 0.0, 0.44, pal["brass"], axis="z")

    # -------------------------------------------------------------------------
    # Module 5: Hidden Belfry Sky Stair h1(5, 6, 4, z+) (lv3_hidden_belfry.glb)
    # Origin at (0, 0, 0)!
    # -------------------------------------------------------------------------
    col_hid = create_collection("05_Lv3_Hidden_Belfry")
    add_stair_flight(col_hid, "Hidden_h1", 5.0, 5.50, 4.0, "z+", pal["terra"], steps=6)
    add_box(col_hid, "Hidden_h1_Under", 5.0, 5.26, 4.0, 0.94, 0.48, 0.96, pal["cream"], bevel=0.018)

    blend_path = os.path.join(BLEND_DIR, "lv3_hard_modular.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[BLEND] Saved editable source: {blend_path}")

    render_4_angles("lv3", center_three=(2.8, 5.2, 2.8), ortho_scale=18.0)

    for col, obj_name, pivot_t, fname in [
        (col_cliff, "lv3_hard_cliff",    (0.0, 0.0, 0.0), "lv3_hard_cliff.glb"),
        (col_arch,  "lv3_hard_arch",     (0.0, 0.0, 0.0), "lv3_hard_arch.glb"),
        (col_car,   "lv3_pulley_car",    (0.0, 0.0, 0.0), "lv3_pulley_car.glb"),
        (col_wheel, "lv3_pulley_wheel",  (0.0, 0.0, 0.0), "lv3_pulley_wheel.glb"),
        (col_hid,   "lv3_hidden_belfry", (0.0, 0.0, 0.0), "lv3_hidden_belfry.glb"),
    ]:
        joined = apply_and_join_collection(col, obj_name, origin_three=pivot_t)
        if joined:
            export_obj_to_glb(joined, fname)
            bpy.data.objects.remove(joined, do_unlink=True)

    print("[DONE] Level 3 Hard modular .blend and .glb assets generated!")


if __name__ == "__main__":
    build_all()
