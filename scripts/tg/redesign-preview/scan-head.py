"""Build a depth mesh for the approved close-up. Uses local landmarks only."""
import json
import sys
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.spatial import Delaunay

LIP_TOP = [78,191,80,81,82,13,312,311,310,415,308]
LIP_BOTTOM = [78,95,88,178,87,14,317,402,318,324,308]
JAW = [234,93,132,58,172,136,150,149,176,148,152,377,400,378,379,365,397,288,361,323,454]


def scan(image, engine):
    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    result = engine.process(rgb).multi_face_landmarks
    if not result:
        raise ValueError("Expected a visible face")
    height, width = image.shape[:2]
    return np.array([(v.x*width,v.y*height,v.z*width) for v in result[0].landmark])


def main():
    portrait, calibration, output = map(Path, sys.argv[1:])
    front = cv2.imread(str(portrait))
    donor = cv2.imread(str(calibration / "ah.png"))
    width = front.shape[1]
    height = front.shape[0]
    matte = cv2.imread(str(calibration / "front-matte.png"), cv2.IMREAD_GRAYSCALE)
    if matte is None or matte.shape != front.shape[:2]:
        raise ValueError("The head and foreground matte must be registered")
    with mp.solutions.face_mesh.FaceMesh(static_image_mode=True, refine_landmarks=True) as mesh:
        landmarks = scan(front, mesh)
        vowel = scan(donor, mesh)
    chin_y = round(landmarks[152,1]+8)
    mask = (matte > 194).astype(np.uint8)
    mask[chin_y+1:] = 0
    jaw = np.zeros_like(mask)
    line = np.round(landmarks[JAW,:2]).astype(np.int32)
    cv2.fillPoly(jaw, [line], 1)
    jaw = cv2.dilate(jaw, np.ones((9,9),np.uint8))
    join = 382
    mask[join:] &= jaw[join:]
    contours,_ = cv2.findContours(mask,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    rim = max(contours,key=cv2.contourArea).reshape(-1,2)[::5].astype(float)
    face = landmarks[:,:2]
    controls = np.concatenate([face[:468], rim])
    # Preserve the facial depth captured by Face Mesh. Along the visible
    # hair/ear silhouette, bring the mesh back toward a curved skull.
    depth = (35-landmarks[:468,2])*.0039
    rim_depth = -.01 + .09*np.exp(-((rim[:,0]-570)/105)**2)
    fit = RBFInterpolator(controls/100,np.concatenate([depth,rim_depth]),neighbors=34,smoothing=.045)
    grid = np.array([(x,y) for y in range(14,chin_y,8) for x in range(375,747,8) if mask[y,x]])
    points = np.concatenate([face, rim, grid])
    triangles = Delaunay(points).simplices
    in_mask = points[triangles].mean(axis=1).astype(int)
    triangles = triangles[mask[in_mask[:,1],in_mask[:,0]] > 0]
    z = np.clip(fit(points/100),-.05,.63)
    render = np.column_stack((points,z))
    lips = vowel[LIP_TOP+LIP_BOTTOM,:2]/[width,height]
    result = {
        "size":[width,height], "nodes":np.round(render,5).tolist(),
        "indices":triangles.flatten().tolist(), "rim":list(range(len(face),len(face)+len(rim))),
        "upper":LIP_TOP,"lower":LIP_BOTTOM,"donor":np.round(lips,7).tolist(),
    }
    (output/"head.json").write_text(json.dumps(result,separators=(",",":")))


if __name__ == "__main__":
    main()
