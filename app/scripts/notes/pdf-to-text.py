"""Extract text from a PDF: python3 -I pdf-to-text.py <in.pdf> <out.txt>.

Uses pypdf (falls back to pdfminer.six). Writes <out.txt> (cited text) and <out.txt>.layout
(layout-preserving variant, only used for parsing which bullets sit under which heading).
"""
import re
import sys

# The PDF font leaves some punctuation unmapped (private use area); map the ones seen so far.
PUA = {
    "": "(", "": ")", "": "(", "": ")",
    "": "-", "": "-", "": "-", "": ":",
}


def fix(t: str) -> str:
    return re.sub("[-]", lambda m: PUA.get(m.group(0), "?"), t)


def extract(path: str, **kw) -> str:
    try:
        from pypdf import PdfReader

        return "\n\n".join((p.extract_text(**kw) or "") for p in PdfReader(path).pages)
    except ImportError:
        from pdfminer.high_level import extract_text

        return extract_text(path)


text = fix(extract(sys.argv[1]))
with open(sys.argv[2], "w", encoding="utf-8") as f:
    f.write(text)
try:
    with open(sys.argv[2] + ".layout", "w", encoding="utf-8") as f:
        f.write(fix(extract(sys.argv[1], extraction_mode="layout")))
except Exception:
    pass
print(f"{len(text)} chars")
