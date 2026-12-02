"""Builds desktop/icon/mission.ico (and a PNG) from the project's own wheel mark SVG. Run: python desktop/make_icon.py"""
import io
from pathlib import Path

from PIL import Image
from PySide6.QtCore import QBuffer, QByteArray, QIODevice, Qt
from PySide6.QtGui import QColor, QGuiApplication, QImage, QPainter
from PySide6.QtSvg import QSvgRenderer

root = Path(__file__).resolve().parents[1]
app = QGuiApplication([])
svg = QSvgRenderer(str(root / "assets" / "images" / "logo_wheel_mark.svg"))
out = Path(__file__).parent / "icon"
out.mkdir(exist_ok=True)
imgs = []
for size in (256, 128, 64, 48, 32, 24, 16):
    img = QImage(size, size, QImage.Format.Format_ARGB32)
    img.fill(QColor(0, 0, 0, 0))
    p = QPainter(img)
    p.setRenderHint(QPainter.RenderHint.Antialiasing)
    pad = max(1, size // 16)
    from PySide6.QtCore import QRectF
    svg.render(p, QRectF(pad, pad, size - 2 * pad, size - 2 * pad))
    p.end()
    ba = QByteArray()
    buf = QBuffer(ba)
    buf.open(QIODevice.OpenModeFlag.WriteOnly)
    img.save(buf, "PNG")
    imgs.append(Image.open(io.BytesIO(bytes(ba))).convert("RGBA"))
imgs[0].save(out / "mission.ico", sizes=[(i.width, i.height) for i in imgs], append_images=imgs[1:])
imgs[0].save(out / "mission.png")
print("icon written", (out / "mission.ico").stat().st_size, "bytes")
