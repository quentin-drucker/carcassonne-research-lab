"""Puts pictures side by side for a look: sheet.py OUT COLUMNS WIDTH FILE..."""
import sys
from PIL import Image
out, cols, w, *files = sys.argv[1:]; cols, w = int(cols), int(w); h = w * 9 // 16
o = Image.new("RGB", (cols * w, -(-len(files) // cols) * h))
for i, f in enumerate(files): o.paste(Image.open(f).convert("RGB").resize((w, h), Image.LANCZOS), (i % cols * w, i // cols * h))
o.save(out, quality=90)
