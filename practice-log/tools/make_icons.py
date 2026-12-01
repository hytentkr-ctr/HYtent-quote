# 아이콘 생성: python3 tools/make_icons.py
from PIL import Image, ImageDraw
for size in (180, 192, 512):
    s = 4  # supersample
    W = size * s
    im = Image.new("RGB", (W, W), (47, 62, 56))
    d = ImageDraw.Draw(im)
    c = W / 2
    # 동심원 3개: 소리를 듣는 귀 / 울림
    for r, w in ((0.34, 0.035), (0.22, 0.035)):
        R = W * r
        d.ellipse((c - R, c - R, c + R, c + R), outline=(243, 236, 224), width=int(W * w))
    R = W * 0.07
    d.ellipse((c - R, c - R, c + R, c + R), fill=(226, 170, 110))
    im.resize((size, size), Image.LANCZOS).save(f"icons/icon-{size}.png")
print("ok")
