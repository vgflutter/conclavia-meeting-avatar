"""Measure the two approved Daily plates for the offline motion preview."""
import json
import sys
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
from scipy.spatial import Delaunay
from scipy.ndimage import distance_transform_edt

LIP_UP = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308]
LIP_DOWN = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]
REST_OUTLINE = [
    (0,1100),(69,1059),(133,1034),(201,1056),(329,1090),(452,1118),(484,1127),
    (525,1144),(625,1132),(695,1126),(741,1149),(792,1182),(828,1234),(859,1288),
    (846,1308),(823,1316),(798,1323),(769,1317),(744,1327),(709,1316),(673,1286),
    (641,1270),(565,1274),(497,1272),(445,1276),(390,1296),(277,1288),(103,1272),(0,1257),
]
LIFT_OUTLINE = [
    (0,1111),(60,1093),(132,1053),(203,1060),(340,1035),(448,994),(477,995),
    (505,1015),(606,993),(669,985),(744,1000),(801,1027),(835,1056),(864,1085),
    (848,1106),(810,1120),(775,1128),(742,1124),(690,1114),(647,1107),
    (588,1119),(534,1122),(475,1126),(451,1145),(391,1176),(286,1210),(125,1256),(0,1266),
]


def load_image(path):
    image = cv2.imread(str(path))
    if image is None:
        raise ValueError(f"Cannot read {path}")
    return cv2.cvtColor(image, cv2.COLOR_BGR2RGB)


def points(landmarks, image):
    height, width = image.shape[:2]
    return np.array([(p.x * width, p.y * height) for p in landmarks])


def face_points(image, mesh):
    faces = mesh.process(image).multi_face_landmarks
    if not faces or len(faces[0].landmark) != 478:
        raise ValueError("Expected an undisturbed face with both eyes visible")
    return points(faces[0].landmark, image)


def hand_points(image, hands):
    recognized = hands.process(image).multi_hand_landmarks or []
    return sorted((points(hand.landmark, image) for hand in recognized), key=lambda hand: hand[0][0])


def body_calibration(image, angle, output, poser, segmentation):
    neutral = poser.process(image).pose_landmarks
    if not neutral:
        raise ValueError(f"Cannot measure shoulder, elbow and wrist in {angle}")
    joints = points(neutral.landmark, image)
    # Pairs ordered by screen position. Refine the seated wrist with the
    # hand detector where it is visible rather than averaging both wrists.
    arms = [joints[[12, 14, 16]], joints[[11, 13, 15]]]
    confidence = segmentation.process(image).segmentation_mask
    actor = (confidence >= .46).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(actor)
    if count < 2:
        raise ValueError(f"Cannot separate {angle} from the studio")
    mask = (labels == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
    matte = cv2.GaussianBlur(mask.astype(np.float32), (5,5), .9)
    cv2.imwrite(str(output / f"{angle}-matte.png"), (matte * 255).astype(np.uint8))

    # Only a thin strip behind a moving silhouette can be revealed. Extend
    # actual studio pixels across that strip, without painting over the desk.
    height = image.shape[0]
    y = np.arange(height)[:, None]
    border = cv2.dilate(mask, np.ones((9,9), dtype=np.uint8))
    distance, nearest = distance_transform_edt(border, return_indices=True)
    yy, xx = np.indices(mask.shape)
    reflected_y = np.clip(2 * nearest[0] - yy, 0, height - 1)
    reflected_x = np.clip(2 * nearest[1] - xx, 0, image.shape[1] - 1)
    use_nearest = border[reflected_y, reflected_x] > 0
    source = image[np.where(use_nearest, nearest[0], reflected_y),
                   np.where(use_nearest, nearest[1], reflected_x)]
    reveal = (border > 0) & (distance < 65) & (y < 1140)
    backdrop = image.copy()
    backdrop[reveal] = cv2.GaussianBlur(source, (9,9), 1.8)[reveal]
    cv2.imwrite(str(output / f"{angle}-studio.jpg"), cv2.cvtColor(backdrop, cv2.COLOR_RGB2BGR),
                [cv2.IMWRITE_JPEG_QUALITY, 96])
    return [arm.tolist() for arm in arms]


def plate(image, mesh, hands, angle):
    height, width = image.shape[:2]
    face = face_points(image, mesh)
    # MediaPipe cannot see the far hand of the three-quarter frame through
    # the desk. Only move visible, measured fingers in that view.
    measured = hand_points(image, hands)
    if len(measured) != (2 if angle == "front" else 1):
        raise ValueError(f"Unexpected number of visible hands in {angle}")
    # The perimeter stays pinned. The underlying locations are retained as
    # texture coordinates. The mouth insert uses a separate donor atlas.
    grid = [[x, y] for y in np.linspace(0, height, 55) for x in np.linspace(0, width, 45)]
    controls = np.round(np.concatenate([face, grid, *measured]), 3)
    triangles = Delaunay(controls).simplices
    return {
        "width": width,
        "height": height,
        "points": controls.tolist(),
        "indices": triangles.flatten().tolist(),
        "hands": [hand.tolist() for hand in measured],
        "angle": angle,
    }


def silhouette(image, outline):
    """Fit the foreground matte locally around its measured silhouette."""
    y0, y1, x1 = 958, 1360, 920
    crop = image[y0:y1, :x1]
    polygon = np.array(outline, dtype=np.int32) - [0, y0]
    seed = np.zeros(crop.shape[:2], dtype=np.uint8)
    cv2.fillPoly(seed, [polygon.astype(np.int32)], 255)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25,25))
    inside = cv2.erode(seed, kernel) > 0
    outside = cv2.dilate(seed, kernel) == 0
    labels = np.where(seed, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
    labels[inside] = cv2.GC_FGD
    labels[outside] = cv2.GC_BGD
    cv2.grabCut(crop, labels, None, np.zeros((1,65)), np.zeros((1,65)), 3, cv2.GC_INIT_WITH_MASK)
    matte = np.where((labels == cv2.GC_FGD) | (labels == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    contours, _ = cv2.findContours(matte, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    contour = max(contours, key=cv2.contourArea)
    return (cv2.approxPolyDP(contour, .7, True).reshape(-1, 2) + [0, y0]).tolist()


def hand_lock(resting, lifted, outline, size):
    """Measure one rotation and wrist travel; the alternate pose supplies no skin."""
    joints = [5, 9, 13, 17, 8, 12, 16, 20]
    a = resting[joints] - resting[0]
    b = lifted[joints] - lifted[0]
    cross = np.sum(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0])
    dot = np.sum(a * b)
    turn = float(np.clip(np.arctan2(cross, dot), -.24, .24))
    edge = float(resting[0, 0] - 78)
    hand = np.asarray(outline)
    visible = hand[hand[:, 0] >= edge - 4]
    low = np.maximum(0, visible.min(axis=0) - 12)
    high = np.minimum(size, visible.max(axis=0) + 12)
    return {
        "pivot": resting[0].tolist(),
        "travel": (lifted[0] - resting[0]).tolist(),
        "turn": turn,
        "edge": edge,
        "bounds": [*(low / size), *(high / size)],
    }


def lifted_forearm(side_plate, resting_image, image, hands):
    """Calibrate the near arm and its shadow against the second pose."""
    near = hand_points(image, hands)
    width, height = side_plate["width"], side_plate["height"]
    if image.shape[:2] != (height, width) or len(near) != 1:
        raise ValueError("The lifted pose must match the side plate and show the near hand")
    resting = np.array(side_plate["hands"][0])
    lifted = near[0]
    if not 50 < resting[0, 1] - lifted[0, 1] < 165:
        raise ValueError("The lifted wrist does not match the calibrated forearm range")
    # Keep the shoulder, far arm, and the perimeter of the desk stationary.
    # Tie the cloth and cuffs to matching seams around the planted elbow.
    fixed = [
        (0, 844), (180, 844), (360, 844), (540, 844), (720, 844), (950, 844),
        (950, 1010), (950, 1160), (950, 1253), (950, 1402), (750, 1402),
        (540, 1402), (300, 1402), (0, 1402), (0, 1255), (0, 1100), (0, 980),
        (320, 967), (508, 916), (701, 905), (882, 1041), (904, 1335),
    ]
    # Measured off the actual two plates, from upper sleeve and its elbow
    # crease through the cuff opening and the shadow directly under the hand.
    seams = [
        ((115, 1034), (113, 1049)), ((225, 1061), (226, 1051)),
        ((335, 1092), (347, 1026)), ((472, 1128), (448, 1011)),
        ((546, 1143), (531, 1019)), ((685, 1127), (683, 987)),
        ((82, 1258), (82, 1258)), ((204, 1275), (199, 1225)),
        ((315, 1287), (315, 1190)), ((389, 1295), (388, 1172)),
        ((438, 1266), (442, 1136)), ((529, 1278), (536, 1123)),
    ]
    joints = [0, 5, 8, 9, 12, 13, 16, 17, 20]
    rest = np.array([*fixed, *[a for a, _ in seams], *resting[joints]])
    raised = np.array([*fixed, *[b for _, b in seams], *lifted[joints]])
    triangles = Delaunay(rest).simplices
    for amount in np.linspace(0, 1, 11):
        shape = (rest + (raised - rest) * amount)[triangles]
        a = shape[:, 1] - shape[:, 0]
        b = shape[:, 2] - shape[:, 0]
        if np.any(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] <= 0):
            raise ValueError("The lifted pose would fold the skin or sleeve between poses")
    size = np.array([width, height])
    outlines = [silhouette(resting_image, REST_OUTLINE), silhouette(image, LIFT_OUTLINE)]
    return {
        "rest": np.round(rest / size, 7).tolist(),
        "raised": np.round(raised / size, 7).tolist(),
        "indices": triangles.flatten().tolist(),
        "bounds": [0, 844 / height, 950 / width, 1],
        "silhouettes": outlines,
        "handLock": hand_lock(resting, lifted, outlines[0], size),
    }


def main():
    design, output = map(Path, sys.argv[1:])
    side_image = load_image(design / "alex-tre-quarti.png")
    front_image = load_image(design / "alex-frontale.png")
    with mp.solutions.face_mesh.FaceMesh(static_image_mode=True, refine_landmarks=True) as mesh:
        with mp.solutions.hands.Hands(static_image_mode=True, min_detection_confidence=.3) as hands:
            plates = [
                plate(front_image, mesh, hands, "front"),
                plate(side_image, mesh, hands, "angle"),
            ]
            lift = output / "lift.png"
            gesture = lifted_forearm(plates[1], side_image, load_image(lift), hands) if lift.exists() else None
        with mp.solutions.pose.Pose(static_image_mode=True) as poser:
            with mp.solutions.selfie_segmentation.SelfieSegmentation(model_selection=0) as segmentation:
                for current, image in zip(plates, (front_image, side_image)):
                    current["arms"] = body_calibration(image, current["angle"], output, poser, segmentation)
                    for n, hand in enumerate(current["hands"]):
                        current["arms"][n][2] = hand[0]
        donor = load_image(output / "ah.png")
        landmarks = face_points(donor, mesh)
        if landmarks[14, 1] - landmarks[13, 1] < 9:
            raise ValueError("Mouth atlas must show a relaxed open vowel")
        height, width = donor.shape[:2]
        coordinates = landmarks / [width, height]
    data = {
        "plates": plates,
        "gesture": gesture,
        "mouth": {
            "upper": LIP_UP, "lower": LIP_DOWN,
            "atlas": np.round(coordinates[LIP_UP + LIP_DOWN], 7).tolist(),
        },
    }
    (output / "calibration.json").write_text(json.dumps(data, separators=(",", ":")))


if __name__ == "__main__":
    main()
