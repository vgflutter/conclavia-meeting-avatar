"""Make independent stage and actor textures from the approved Daily portraits."""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from scipy.ndimage import distance_transform_edt


def read(path):
    image = cv2.imread(str(path))
    if image is None:
        raise ValueError(f"Missing source plate: {path}")
    return image


def polygon(shape, points):
    mask = np.zeros(shape, np.uint8)
    cv2.fillPoly(mask, [np.asarray(points, np.int32)], 255)
    return mask


def feather(mask, sigma):
    return cv2.GaussianBlur(mask, (0, 0), sigma)


def matte(image, outline, radius):
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * radius + 1,) * 2)
    labels = np.where(outline > 0, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
    labels[cv2.erode(outline, kernel) > 0] = cv2.GC_FGD
    labels[cv2.dilate(outline, kernel) == 0] = cv2.GC_BGD
    cv2.grabCut(image, labels, None, np.zeros((1, 65)), np.zeros((1, 65)),
                3, cv2.GC_INIT_WITH_MASK)
    return np.where((labels == cv2.GC_FGD) | (labels == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)


def solid_silhouette(mask):
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    solid = np.zeros_like(mask)
    cv2.drawContours(solid, [max(contours, key=cv2.contourArea)], -1, 255, cv2.FILLED)
    return solid


def mix(a, b, amount):
    weight = amount[:, :, None].astype(np.float32) / 255
    return np.rint(a * (1 - weight) + b * weight).astype(np.uint8)


def write(directory, file, color, opacity=None):
    pixels = cv2.merge((*cv2.split(color), opacity)) if opacity is not None else color
    if not cv2.imwrite(str(directory / f"{file}.png"), pixels):
        raise ValueError(f"Cannot write {file}")


def fixed_studio(rest, silhouette):
    # Fill the occluded area once. Near the moving contour, extend the actual
    # surrounding set. Nothing in this texture takes part in the pose solve.
    blocked = cv2.dilate(silhouette, np.ones((13, 13), np.uint8)) > 0
    distance, nearest = distance_transform_edt(blocked, return_indices=True)
    y, x = np.indices(blocked.shape)
    reflected_y = np.clip(2 * nearest[0] - y, 0, rest.shape[0] - 1)
    reflected_x = np.clip(2 * nearest[1] - x, 0, rest.shape[1] - 1)
    use_nearest = blocked[reflected_y, reflected_x] | (distance > 45)
    extension = rest[np.where(use_nearest, nearest[0], reflected_y),
                     np.where(use_nearest, nearest[1], reflected_x)]
    background = rest.copy()
    background[blocked] = feather(extension, 2.1)[blocked]
    return background


def continue_window(rest, stage, silhouette, left, top, bottom):
    """Continue the horizontal window features behind the side sleeve."""
    region = rest[top:bottom, left:]
    blocked = cv2.dilate(silhouette, np.ones((17, 17), np.uint8))[top:bottom, left:] > 0
    x = np.arange(region.shape[1])
    rows = np.flatnonzero(np.sum(~blocked, axis=1) > 3)
    stripes = np.empty_like(region)
    for row in rows:
        true = ~blocked[row]
        for channel in range(3):
            stripes[row, :, channel] = np.interp(x, x[true], region[row, true, channel])
    for row in np.flatnonzero(np.sum(~blocked, axis=1) <= 3):
        before = rows[max(0, np.searchsorted(rows, row) - 1)]
        after = rows[min(len(rows) - 1, np.searchsorted(rows, row))]
        weight = abs(row - before) / max(1, abs(after - before)) if before != after else 0
        stripes[row] = stripes[before] * (1 - weight) + stripes[after] * weight
    stripes = cv2.GaussianBlur(stripes, (0, 0), 6.5, sigmaY=1.6)
    fixed = stage.copy()
    fade = np.minimum(1, x / 56)[None, :] * np.minimum(1, np.arange(len(blocked))[:, None] / 18)
    corrected = mix(region, stripes, feather(blocked.astype(np.uint8) * 255, 2.1))
    fixed[top:bottom, left:] = mix(stage[top:bottom, left:], corrected, fade * 255)
    return fixed


def extend_far_sleeve(cloth, body, desk):
    """Keep the photographed wrist occluded by the fixed desk in side view."""
    x = np.arange(cloth.shape[1])
    for row in range(desk - 2, desk + 43):
        depth = row - (desk - 3)
        sample = np.minimum(cloth.shape[1] - 1, x + round(depth * .28))
        far = x >= 887
        # The continuing section remains under the desk through the range of
        # the oblique pickup. Only the last few pixels can meet its edge.
        cloth[row, far] = cloth[desk - 3, sample[far]]
        body[row, far] = body[desk - 3, sample[far]]


def prepare(design, sources, output):
    rest = read(design / "alex-tre-quarti.png")
    lift = read(sources / "lift.png")
    shape = rest.shape[:2]
    height, width = shape
    if (width, height) != (1122, 1402) or rest.shape != lift.shape:
        raise ValueError("This calibration is for the 1122×1402 approved side view")

    data = json.loads((sources / "calibration.json").read_text())
    y, x = np.indices(shape)
    desk = 1249
    actor_outline = polygon(shape, [
        (0, 642), (24, 604), (55, 580), (141, 558), (270, 517), (318, 476), (342, 444),
        (365, 433), (371, 340), (353, 321), (342, 277), (346, 231), (366, 211),
        (366, 169), (359, 151), (379, 110), (400, 81), (402, 60), (432, 34),
        (472, 14), (516, 10), (576, 19), (635, 44), (676, 79), (692, 116), (690, 153),
        (702, 189), (703, 214), (686, 263), (686, 277), (690, 294), (677, 333), (658, 367),
        (645, 413), (634, 440), (609, 466), (600, 495), (597, 514), (629, 549), (718, 577),
        (795, 594), (820, 607), (843, 628), (869, 697), (896, 771), (953, 846), (1011, 929),
        (1061, 981), (1121, 1022), (1121, desk), (920, desk), (933, 1186), (884, 1134),
        (836, 1071), (791, 1022), (775, 1087), (769, 1145), (789, desk), (0, desk),
    ])
    # The two reference photos have the same set, pose and light except below
    # the near sleeve. Use the lifted reference to reconstruct the jacket
    # and the studio behind the original resting forearm.
    outer = matte(rest, actor_outline, 11)
    head_cut = polygon(shape, [
        (250, 0), (800, 0), (800, 509), (598, 508), (588, 561), (585, 596),
        (557, 612), (500, 610), (449, 596), (413, 578), (383, 524), (362, 478),
        (355, 442), (250, 402),
    ])
    head = cv2.bitwise_and(outer, head_cut)
    near, raised = [polygon(shape, part) for part in data["gesture"]["silhouettes"]]
    # Include the inner cloth overlap at the elbow, but retain the individually
    # cut fingers and cuff from the close-up calibration.
    join = polygon(shape, [(0, 1040), (74, 1026), (159, 1019), (202, 1054),
                           (210, 1110), (81, 1190), (0, 1180)])
    near = cv2.bitwise_or(near, cv2.bitwise_and(join, outer))
    censor = cv2.dilate(near, np.ones((9, 9), np.uint8))
    lift_open = cv2.dilate(raised, np.ones((13, 13), np.uint8)) == 0
    hidden = (censor > 0) & lift_open & (y < desk)
    lower_jacket = polygon(shape, [(0, 1030), (201, 1030), (747, 1045), (773, 1115),
                                   (786, desk), (0, desk)])
    body = outer.copy()
    body[(near > 0) & (lower_jacket == 0) & (y > 1050)] = 0
    body[(near > 0) & (lower_jacket > 0) & (y < desk)] = 255
    body[head > 0] = 0
    # The collar is the blend seam between the two parts. The neck and the
    # top of the sweater use identical geometry here.
    head_alpha = feather(head, 1.25)
    head_alpha[head == 255] = np.maximum(head_alpha[head == 255], 210)

    cloth = mix(rest, lift, feather(hidden.astype(np.uint8) * 255, 3.3))
    # Continue the plain shoulder fabric under the area occluded in both
    # references. This seam lies underneath the moving elbow and cuff.
    unresolved = (censor > 0) & ~lift_open & (y > 1100) & (lower_jacket > 0) & (x > 220)
    # Fill only with jacket pixels, excluding skin.
    source = (lower_jacket > 0) & (y < desk) & ~unresolved & ((near == 0) | hidden)
    _, indices = distance_transform_edt(~source, return_indices=True)
    under_sleeve = cloth[indices[0], indices[1]]
    cloth = mix(cloth, feather(under_sleeve, 2.5), feather(unresolved.astype(np.uint8) * 255, 1.4))
    extend_far_sleeve(cloth, body, desk)

    visible = cv2.bitwise_or(outer, near)
    stage = fixed_studio(rest, visible)
    # Where the resting fingertips reach into the gap beside the far arm,
    # the alternate pose reveals the real studio rather than jacket cloth.
    stage = continue_window(rest, stage, visible, 718, 715, desk)

    # Extract a stationary desktop, including surface texture but with the
    # near hand's original cast shadow removed. The renderer adds contact
    # shadows at the position of the animated forearm and palm.
    level = np.clip(np.rint(2 * 1328.5 - y).astype(np.int32), 0, height - 1)
    table = mix(lift, lift[level, x], feather(
        ((x < 907) & (y >= desk) & (y < 1334)).astype(np.uint8) * 255, 11))
    table_alpha = np.where(y >= desk, 255, 0).astype(np.uint8)
    table_alpha[desk] = 170

    output.mkdir(parents=True, exist_ok=True)
    write(output, "stage", stage)
    write(output, "desk", table, table_alpha)
    write(output, "head", rest, head_alpha)
    write(output, "body", cloth, feather(body, 1.25))
    write(output, "near", rest, feather(near, .85))


def prepare_front(design, output, joined=False):
    rest = read(design / "alex-frontale.png")
    shape = rest.shape[:2]
    if shape != (1402, 1122):
        raise ValueError("This calibration is for the 1122×1402 approved frontal view")
    y, x = np.indices(shape)
    desk = 1233
    outline = polygon(shape, [
        (0, 1068), (33, 974), (54, 879), (60, 865), (72, 804), (86, 781),
        (104, 707), (129, 654), (130, 633), (155, 589), (197, 574), (291, 550),
        (377, 523), (410, 495), (433, 464), (444, 451), (437, 357), (419, 354),
        (399, 327), (386, 284), (387, 258), (399, 242), (404, 241), (399, 204),
        (388, 193), (398, 138), (429, 81), (473, 36), (520, 23), (557, 20),
        (611, 27), (648, 42), (680, 69), (704, 103), (717, 148), (718, 188),
        (707, 249), (719, 253), (725, 276), (718, 319), (703, 351), (682, 358),
        (670, 453), (693, 480), (733, 517), (793, 539), (906, 570), (970, 591),
        (991, 630), (994, 646), (1019, 705), (1028, 773), (1041, 793), (1055, 855),
        (1071, 884), (1094, 955), (1121, 1015), (1121, desk), (0, desk),
    ])
    outer = matte(rest, outline, 12)
    body_source = rest
    if joined:
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
        # A highlight from the set can get selected beside the neck.
        # Keep only the contiguous actor before restoring the collar.
        red = rest[:, :, 2].astype(np.int16)
        warm = cv2.dilate(((red > 75) & (red - rest[:, :, 0] > 13)).astype(np.uint8), kernel) > 0
        shoulder_edge = ((x < 438) | (x > 674)) & (y >= 468) & (y < 646)
        outer[shoulder_edge & warm] = 0
        known = solid_silhouette(cv2.morphologyEx(outer, cv2.MORPH_OPEN, kernel))
        outer = known.copy()
        for row in range(428, 631):
            occupied = np.flatnonzero(known[row])
            outer[row, occupied[0]:occupied[-1] + 1] = 255
        repairs = (outer > 0) & (known == 0)
        _, nearest = distance_transform_edt(known == 0, return_indices=True)
        body_source = rest.copy()
        body_source[repairs] = rest[nearest[0], nearest[1]][repairs]
    head_cut = polygon(shape, [
        (361, 0), (744, 0), (744, 450), (671, 450), (671, 520), (664, 571),
        (641, 592), (599, 604), (535, 606), (490, 595), (467, 579), (452, 546),
        (447, 448), (358, 424),
    ])
    head = cv2.bitwise_and(outer, head_cut)
    arm_outlines = [
        [
            (0, 1069), (23, 1043), (54, 1023), (86, 1008), (111, 1007), (146, 1018),
            (181, 1037), (214, 1073), (247, 1094), (285, 1119), (316, 1149),
            (364, 1148), (415, 1143), (441, 1153), (466, 1177), (486, 1197),
            (513, 1235), (530, 1263), (545, 1285), (540, 1296), (517, 1299),
            (508, 1307), (481, 1310), (465, 1316), (445, 1312), (429, 1305),
            (416, 1316), (398, 1312), (374, 1297), (346, 1272), (319, 1261),
            (285, 1274), (236, 1260), (214, 1272), (160, 1281), (121, 1273),
            (79, 1260), (45, 1252), (15, 1227), (0, 1192),
        ], [
            (1121, 1041), (1096, 1017), (1062, 1006), (1029, 1005), (992, 1012),
            (960, 1035), (932, 1071), (905, 1102), (873, 1126), (854, 1149),
            (798, 1154), (760, 1161), (728, 1185), (697, 1222), (674, 1259),
            (665, 1283), (671, 1299), (694, 1304), (715, 1309), (752, 1303),
            (784, 1307), (807, 1300), (834, 1286), (860, 1268), (894, 1269),
            (926, 1260), (954, 1257), (982, 1266), (1026, 1264), (1069, 1255),
            (1103, 1238), (1121, 1211),
        ],
    ]
    arms = [matte(rest, polygon(shape, outline), 10) for outline in arm_outlines]
    if joined:
        # Keep the full sleeve-to-fingertip silhouette in each foreground
        # piece. Loose islands and sub-pixel holes become spikes when lifted.
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        red = rest[:, :, 2].astype(np.int16)
        warmth = red - rest[:, :, 0]
        skin = cv2.morphologyEx(((red >= 91) & (warmth >= 17)).astype(np.uint8),
                                cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)) > 0
        for index, arm in enumerate(arms):
            solid = solid_silhouette(cv2.morphologyEx(arm, cv2.MORPH_CLOSE, kernel))
            # There is a cast shadow in the photograph underneath the
            # fingers. Keep its revealed gap out of the moving skin.
            distal = (x >= 287) if index == 0 else (x <= 846)
            solid[distal & (y >= 1138) & ~skin] = 0
            arms[index] = solid
    forearms = cv2.bitwise_or(*arms)
    visible = cv2.bitwise_or(outer, forearms)
    lower_jacket = polygon(shape, [
        (235, 1031), (892, 1031), (907, 1138), (918, desk), (210, desk), (221, 1138),
    ] if joined else [(235, 1031), (892, 1031), (905, desk), (223, desk)])
    overhang = cv2.dilate(forearms, np.ones((25, 25), np.uint8)) > 0
    # Reserve an overlap around the hands so anti-aliased skin is neither
    # baked into the moving jacket nor sampled to fill the hidden cloth.
    hidden = overhang & (lower_jacket > 0) & (y <= desk)
    if joined:
        under_waist = (lower_jacket > 0) & (y >= 1088) & (y < desk)
        hidden |= under_waist & ((outer == 0) | (y >= desk - 5))
    source = (lower_jacket > 0) & (y < 1140) & (outer > 0) & ~overhang
    _, nearest = distance_transform_edt(~source, sampling=(.52, 1), return_indices=True)
    cloth = mix(body_source, feather(body_source[nearest[0], nearest[1]], 2.8),
                feather(hidden.astype(np.uint8) * 255, 1.9))
    body = outer.copy()
    body[overhang & (lower_jacket == 0) & (y > 1046)] = 0
    body[hidden] = 255
    if joined:
        body[under_waist] = 255
    if not joined:
        body[head > 0] = 0
    if joined:
        edge = slice(208, 921)
        for row in range(desk, desk + 34):
            body[row, edge] = body[desk - 2, edge]
            cloth[row, edge] = cloth[desk - 2, edge]
    else:
        for row in range(desk, desk + 19):
            body[row, 231:894] = body[desk - 2, 231:894]
            cloth[row, 231:894] = cloth[desk - 2, 231:894]

    # Use the visible desktop below the fingers to fill their old positions.
    desk_sample = np.clip(np.rint(1335 + (y - desk) * .59).astype(np.int32), 0, shape[0] - 1)
    desk_coverage = np.maximum(
        cv2.dilate(forearms, np.ones((43, 43), np.uint8)),
        polygon(shape, [(0, desk), (1121, desk), (1121, 1270), (875, 1270),
                        (860, 1326), (637, 1326), (584, 1285), (558, 1327),
                        (348, 1327), (221, 1304), (0, 1267)]),
    )
    table = mix(rest, rest[desk_sample, x], feather(desk_coverage, 11))
    table_alpha = np.where(y >= desk, 255, 0).astype(np.uint8)
    table_alpha[desk] = 170

    output.mkdir(parents=True, exist_ok=True)
    stage = fixed_studio(rest, visible)
    if joined:
        stage = continue_window(rest, stage, visible, 320, 0, 637)
        stage = continue_window(rest, stage, visible, 829, 666, desk)
        stage = continue_window(rest[:, ::-1], stage[:, ::-1], visible[:, ::-1], 829, 666, desk)[:, ::-1]
    write(output, "stage", stage)
    write(output, "desk", table, table_alpha)
    if joined:
        # The photograph itself contains a continuous neck and collar.
        # Keep that opaque surface intact through the animated head hinge.
        write(output, "actor", cloth, feather(body, 1.10))
    else:
        write(output, "head", rest, feather(head, 1.15))
        write(output, "body", cloth, feather(body, 1.20))
    for name, matte_image in zip(("near", "far"), arms):
        write(output, name, rest, feather(matte_image, .85))


if __name__ == "__main__":
    design, sources, output = map(Path, sys.argv[1:4])
    if "--front-only" in sys.argv[4:]:
        prepare_front(design, output / "front", joined=True)
    else:
        prepare(design, sources, output)
        if "--front" in sys.argv[4:]:
            prepare_front(design, output / "front")
