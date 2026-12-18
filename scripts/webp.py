"""목록·상세 사진(jpg/png)을 같은 이름의 .webp로 하나 더 만들어요 (보통 25~35% 작아져 첫 화면이 빨리 떠요).
사용: python3 webp.py <폴더> <파일1> <파일2> ...  (이미 .webp가 있으면 건너뛰어요)"""
import os, sys
from PIL import Image

d = sys.argv[1]
ok = fail = 0
for f in sys.argv[2:]:
    src = os.path.join(d, f)
    out = os.path.join(d, os.path.splitext(f)[0] + '.webp')
    if os.path.exists(out) or not os.path.exists(src):
        continue
    try:
        im = Image.open(src)
        im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
        im.save(out, 'WEBP', quality=74, method=4)
        if os.path.getsize(out) >= os.path.getsize(src):  # 더 커지면 원본을 그대로 써요
            os.remove(out)
            open(out + '.skip', 'w').close()
        ok += 1
    except Exception:
        fail += 1
print(f'webp ok={ok} fail={fail}')
