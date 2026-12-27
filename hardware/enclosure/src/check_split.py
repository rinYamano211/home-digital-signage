"""左右2分割の形の確認（Issue #177。形は split.py）。元の形の確認は check.py。

実行：venvのPythonで `python hardware/enclosure/src/check_split.py`
1つでも満たさなければ、終了コード1で終わる。
OKでも、強度・実物の組立は保証しない。
"""

import sys

import chassis
import cables
import engraving
import params as p
import rear_cover
import split
import stand
from check import TOLERANCE, check_contact, check_interference, check_solid, overlap, report
from reference import to_cad


def flat_size(part):
    bb = part.val().BoundingBox()
    return bb.xlen, bb.ylen, bb.zlen


def main():
    ok = []
    parts = {
        "シャーシ左": split.chassis_left(),
        "シャーシ右": split.chassis_right(),
        "カバー左": split.cover_left(),
        "カバー右": split.cover_right(),
        "当て板": split.cover_strap(),
    }
    plates = split.joint_plates()
    parts.update({f"つなぎ板{i}": x for i, x in enumerate(plates, 1)})
    parts.update({f"押さえ板{i}": x for i, x in enumerate(chassis.clamp_plates(), 1)})
    parts.update({f"上部ストッパー{i}": x for i, x in enumerate(chassis.top_stoppers(), 1)})
    parts.update({f"スタンド{i}": x for i, x in enumerate(stand.brackets(), 1)})
    names = list(parts)
    for i, name in enumerate(names):
        ok.append(check_solid(name, parts[name]))
        ok.append(check_interference(name, parts[name], {n: parts[n] for n in names[i + 1 :]}))

    # 接触：つなぐ部品が、両側に載っているか
    for i, plate in enumerate(plates, 1):
        for side in ("シャーシ左", "シャーシ右"):
            ok.append(check_contact(f"つなぎ板{i}", plate, side, parts[side], 0.1))
    for side in ("カバー左", "カバー右"):
        ok.append(check_contact(side, parts[side], "当て板", parts["当て板"], 0.1))
        ok.append(check_contact(side, parts[side], "シャーシ右", parts["シャーシ右"], 0.1))
    ok.append(check_contact("カバー左", parts["カバー左"], "シャーシ左", parts["シャーシ左"], 0.1))

    # ネジ：M3×10の軸（径2.4の円柱で代用）が何にも当たらず通り、先が下穴の中で終わるか
    joined = [parts["シャーシ左"], parts["シャーシ右"], parts["カバー左"], parts["カバー右"], parts["当て板"]] + plates
    screws = []
    for cy, _, _, top in split.JOINTS:
        for cx in (split.JOINT_LEFT_X, split.JOINT_RIGHT_X):
            screws.append((f"つなぎ板 ({cx:.1f}, {cy:.1f})", cx, cy, top + p.JOINT_PLATE_T))
    for x, y in split.STRAP_SCREWS:
        screws.append((f"当て板 ({x:.1f}, {y:.1f})", x, y, rear_cover.Z1))
    for name, x, y, head in screws:
        shaft = to_cad(chassis.cylinder_z(x, y, head - 10.0, head, 2.4))
        ok.append(report(sum(overlap(shaft, q) for q in joined) <= TOLERANCE, f"ネジ {name}：M3×10が底に当たらない"))
        thread = to_cad(chassis.cylinder_z(x, y, head - 10.0, head, 3.0))
        ok.append(report(sum(overlap(thread, q) for q in joined) > 5.0, f"ネジ {name}：ねじ山が下穴の壁にかかる"))

    # 足した形が、配線口・通気口・結束バンドの穴・カバーのネジ穴をふさいでいないか
    openings = {
        "配線口": to_cad(chassis.cable_holes()),
        "通気口（上下）": to_cad(chassis.vents()),
        "結束バンドの穴": to_cad(chassis.tie_slots()),
        "カバーのネジの下穴": to_cad(chassis.cover_pilots()),
        "通気口（背面）": to_cad(rear_cover.vents()),
    }
    for oname, tool in openings.items():
        total = sum(overlap(tool, q) for q in joined if oname != "通気口（背面）" or q is not parts["シャーシ右"])
        ok.append(report(total <= TOLERANCE, f"ふさがない {oname}：重なり {total:.3f} mm3"))
    for cname, cable in cables.cables().items():
        total = sum(overlap(cable, q) for q in joined)
        ok.append(report(total <= TOLERANCE, f"ケーブル {cname}：重なり {total:.3f} mm3"))

    # 刻印とつなぎ目の溝の距離
    bb = engraving.front_tool().val().BoundingBox()
    dist = split.SX - split.HALF_GAP - p.SPLIT_CHAMFER - bb.xmax
    ok.append(report(dist >= p.SIGN_MARGIN, f"前面の刻印とつなぎ目：{dist:.1f}（最小{p.SIGN_MARGIN}）"))
    bb = engraving.back_tool().val().BoundingBox()
    dist = split.CX - split.HALF_GAP - p.SPLIT_CHAMFER - bb.xmax
    ok.append(report(dist >= p.SIGN_MARGIN, f"背面の刻印とつなぎ目：{dist:.1f}（最小{p.SIGN_MARGIN}）"))

    # 造形範囲（平らに置く向き）
    for name, part in parts.items():
        x, y, z = flat_size(part)
        margin = (p.A1_BED - max(x, y)) / 2
        mini = (p.A1_MINI_BED - max(x, y)) / 2
        ok.append(
            report(
                margin >= 5.0 and z <= p.A1_BED,
                f"造形範囲 {name}：{x:.1f}×{y:.1f}×{z:.1f}、A1の片側の余り{margin:.1f}（ブリム5以上）"
                + ("、A1 miniにも入る" if mini >= 5.0 else ""),
            )
        )
    print("すべてOK" if all(ok) else "NGあり")
    return 0 if all(ok) else 1


if __name__ == "__main__":
    sys.exit(main())
