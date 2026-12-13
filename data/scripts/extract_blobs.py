# pulls the solid black building shapes out of the 1915 map inside the fairgrounds,
# and saves them with pixel polygons + an id sheet image so each can be named by hand
import json
import numpy as np, cv2
from georef import HERE

img = cv2.imread(f'{HERE}/raw/ppie_map.jpg')
gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
b, g, r = cv2.split(img.astype(np.int16))
# black ink only: dark and not blue (lagoon/bay contours are blue)
ink = ((gray < 95) & (np.abs(b - r) < 40)).astype(np.uint8) * 255
ink = cv2.morphologyEx(ink, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
ink = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))  # drops thin lines and text strokes

# fairgrounds area in map pixels (hand drawn around the exposition, leaves out the city grid and presidio)
fair = np.array([[930, 560], [1100, 495], [1760, 495], [1860, 560], [1860, 800], [1700, 860], [1460, 880], [1370, 930],
                 [1230, 960], [1150, 930], [1060, 900], [930, 800]], np.int32)
mask = np.zeros_like(ink); cv2.fillPoly(mask, [fair], 255)
ink &= mask

n, lab, stats, cent = cv2.connectedComponentsWithStats(ink, 8)
blobs = []
for i in range(1, n):
    if stats[i, cv2.CC_STAT_AREA] < 60: continue
    cs, _ = cv2.findContours((lab == i).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cs, key=cv2.contourArea)
    poly = cv2.approxPolyDP(c, 1.8, True)[:, 0, :].tolist()
    rect = cv2.minAreaRect(c)
    blobs.append({'id': len(blobs), 'area_px': int(stats[i, cv2.CC_STAT_AREA]), 'centroid_px': [round(float(cent[i][0]), 1), round(float(cent[i][1]), 1)],
                  'poly_px': poly, 'rect_px': [list(rect[0]), list(rect[1]), rect[2]]})
json.dump(blobs, open(f'{HERE}/raw/blobs_px.json', 'w'))

sheet = img.copy()
cv2.polylines(sheet, [fair], True, (0, 140, 255), 2)
for bl in blobs:
    cv2.polylines(sheet, [np.array(bl['poly_px'], np.int32)], True, (0, 0, 255), 2)
    x, y = map(int, bl['centroid_px'])
    cv2.putText(sheet, str(bl['id']), (x - 8, y + 5), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 200, 0), 2)
cv2.imwrite(f'{HERE}/raw/crops/blobs_sheet.png', sheet[470:980, 920:1880])
print(len(blobs), 'blobs')
