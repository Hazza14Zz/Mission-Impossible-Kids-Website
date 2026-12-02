"""Render every page of a PDF to PNG at 200 DPI for visual inspection: python tests/pdf_render.py in.pdf outdir"""
import sys, pathlib, fitz
src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
doc = fitz.open(src)
for i, p in enumerate(doc):
    pix = p.get_pixmap(dpi=200); f = out / f"{src.stem}_p{i+1}.png"; pix.save(f)
    print(f, pix.width, pix.height, "page size pt:", round(p.rect.width), round(p.rect.height))
print("pages:", len(doc))
