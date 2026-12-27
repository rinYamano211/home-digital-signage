"""A1（造形範囲256 mm角）で印刷するための、左右2分割の形（Issue #177）。

メインシャーシ（幅293）とリアカバー（幅286）は、256 mm角のプリンタに平らに置けない。
元の形（chassis.py・rear_cover.py）は変えず、できた形を切り、つなぐ部品を足す。

- シャーシ：画面の左横（X = SPLIT_CHASSIS_X）で分ける。画面を囲む枠・固定耳の台・
  上部ストッパーの台は、全部が右の部品に残る。左の部品は端子とケーブルを覆うだけ
  - つなぎ目の両側のボスに、背面から「つなぎ板」（4枚）をネジで留める
  - つなぎ目に沿って、前面の板の裏に低いリブを付ける（板の補強。接着する場合の面にもなる）
- リアカバー：X = SPLIT_COVER_X で分ける。シャーシのつなぎ目と離し、左のカバーが
  シャーシの両方の部品にネジで留まるようにする
  - つなぎ目の内側に「当て板」（1枚）を当て、背面からネジで留める

座標は params.py と同じ（X右・Y上・Z＝奥行き）で作り、最後に to_cad で直す。
強度は実機で確かめていない。
"""

import cadquery as cq

import chassis as ch
import params as p
import rear_cover as rc
from reference import to_cad

SX = p.SPLIT_CHASSIS_X
CX = p.SPLIT_COVER_X
HALF_GAP = p.SPLIT_GAP / 2
FAR = 500.0

# --- シャーシのつなぎ目 ---
JOINT_LEFT_X = SX - p.JOINT_SCREW_PITCH / 2 - p.JOINT_OFFSET_X
JOINT_RIGHT_X = JOINT_LEFT_X + p.JOINT_SCREW_PITCH
JOINT_X0, JOINT_X1 = SX - 7.5, SX + 7.0  # ボスの範囲（X）。左は配線口、右は位置決めリブの手前まで
JOINT_HALF_Y = 3.5
# (中心のY, ボスの下端のY, ボスの上端のY, ボスの高さ＝奥行き)
JOINTS = [
    (ch.Y_IN0 + 3.8, ch.Y_IN0 - 0.5, ch.Y_IN0 + 7.3, p.JOINT_END_Z),
    (70.0, 66.5, 73.5, p.JOINT_MID_Z),
    (108.0, 104.5, 111.5, p.JOINT_MID_Z),
    (ch.Y_IN1 - 3.8, ch.Y_IN1 - 7.3, ch.Y_IN1 + 0.5, p.JOINT_END_Z),
]


def half_space(x_cut, side, z0=-FAR, z1=FAR):
    """x_cut の左（side=-1）・右（+1）を残すための箱。隙間の半分だけ手前で切る。"""
    if side < 0:
        return ch.box(-FAR, -FAR, z0, x_cut - HALF_GAP, FAR, z1)
    return ch.box(x_cut + HALF_GAP, -FAR, z0, FAR, FAR, z1)


def groove(x_cut, z_face, sign):
    """つなぎ目の外側の縁を45度で落とす型（両側で幅 2×SPLIT_CHAMFER＋隙間 のV溝になる）。

    床に着く面の角が広がって（エレファントフット）つなぎ目が閉じなくなるのを防ぐ。
    sign：材料のある向き（奥行きの＋が +1）。
    """
    w = p.SPLIT_CHAMFER + HALF_GAP
    e = 0.5  # 面より外まで抜く
    pts = [
        (x_cut - w - e, z_face - sign * e),
        (x_cut + w + e, z_face - sign * e),
        (x_cut, z_face + sign * w),
    ]
    return (
        cq.Workplane("XZ").polyline(pts).close().extrude(FAR, both=True)
    )


def joint_tools():
    """つなぎ目に足す形（ボス・リブ）と、下穴。"""
    y0, y1 = ch.Y_IN0 - 0.5, ch.Y_IN1 + 0.5
    add = ch.box(SX - p.JOINT_RIB_W, y0, -0.5, SX + p.JOINT_RIB_W, y1, p.JOINT_RIB_H)
    pilots = None
    for cy, b0, b1, top in JOINTS:
        add = add.union(ch.box(JOINT_X0, b0, -0.5, JOINT_X1, b1, top))
        for cx in (JOINT_LEFT_X, JOINT_RIGHT_X):
            hole = ch.cylinder_z(cx, cy, top - p.JOINT_SCREW_DEPTH, top + 0.5, p.SCREW_PILOT_D)
            pilots = hole if pilots is None else pilots.union(hole)
    return add, pilots


def chassis_halves_raw():
    add, pilots = joint_tools()
    body = ch.chassis_raw().union(add).cut(pilots).cut(groove(SX, ch.Z_FRONT, +1))
    return [body.intersect(half_space(SX, s)) for s in (-1, +1)]


def joint_plates_raw():
    """つなぎ板4枚（同じ形）。ボスの上面に載る。"""
    plates = []
    for cy, _, _, top in JOINTS:
        plate = ch.box(
            JOINT_X0, cy - JOINT_HALF_Y, top, JOINT_X1 - 0.2, cy + JOINT_HALF_Y, top + p.JOINT_PLATE_T
        )
        for cx in (JOINT_LEFT_X, JOINT_RIGHT_X):
            plate = plate.cut(
                ch.cylinder_z(cx, cy, top - 0.5, top + p.JOINT_PLATE_T + 0.5, p.CLAMP_SCREW_CLEAR_D)
            )
        plates.append(plate)
    return plates


# --- リアカバーのつなぎ目 ---
STRAP_SCREWS = [(CX + dx, y) for y in p.STRAP_SCREW_Y for dx in (-p.STRAP_SCREW_DX, p.STRAP_SCREW_DX)]
STRAP_BOSS_Z0 = rc.Z0 - p.STRAP_BOSS_H


def cover_halves_raw():
    body = rc.rear_cover_raw().cut(groove(CX, rc.Z1, -1))
    for x, y in STRAP_SCREWS:
        body = body.cut(ch.cylinder_z(x, y, rc.Z0 - 0.5, rc.Z1 + 0.5, p.COVER_SCREW_CLEAR_D))
    return [body.intersect(half_space(CX, s)) for s in (-1, +1)]


def cover_strap_raw():
    """カバーのつなぎ目の当て板。内側の面に当て、背面からのネジを受けるボスを付ける。"""
    y0, y1 = ch.Y_IN0 + 1.5, ch.Y_IN1 - 1.5
    z0 = rc.Z0 - p.STRAP_T
    strap = ch.box(CX - p.STRAP_HALF_W, y0, z0, CX + p.STRAP_HALF_W, y1, rc.Z0)
    # キーホール・ワイヤーの台を避ける
    block = rc.keyhole_parts(p.KEYHOLE_X[1])[0].val().BoundingBox()
    anchor = rc.wire_anchor_parts(p.KEYHOLE_X[1])[0].val().BoundingBox()
    strap = strap.cut(
        ch.box(anchor.xmin - 0.6, anchor.ymin - 1.0, z0 - 1, CX + FAR, block.ymax + 1.0, rc.Z0 + 1)
    )
    for x, y in STRAP_SCREWS:
        strap = strap.union(ch.cylinder_z(x, y, STRAP_BOSS_Z0, rc.Z0, p.COVER_BOSS_D))
    for x, y in STRAP_SCREWS:
        strap = strap.cut(
            ch.cylinder_z(x, y, rc.Z0 - p.STRAP_SCREW_DEPTH, rc.Z0 + 0.5, p.SCREW_PILOT_D)
        )
    return strap


# --- CADの座標の部品 ---
def one(shape):
    """1つのつながった立体であることを確かめる（切り分けでかけらが出ていないか）。"""
    solids = shape.solids().vals()
    if len(solids) != 1 or not solids[0].isValid():
        raise ValueError(f"1つの正しい立体にならない（{len(solids)}個）")
    return cq.Workplane().add(solids[0])


def chassis_left():
    return to_cad(one(chassis_halves_raw()[0]))


def chassis_right():
    return to_cad(one(chassis_halves_raw()[1]))


def cover_left():
    return to_cad(one(cover_halves_raw()[0]))


def cover_right():
    return to_cad(one(cover_halves_raw()[1]))


def cover_strap():
    return to_cad(one(cover_strap_raw()))


def joint_plates():
    return [to_cad(one(x)) for x in joint_plates_raw()]
