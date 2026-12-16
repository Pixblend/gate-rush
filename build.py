"""Generate one offline playable HTML with the pinned r160 engine, tables and 3D assets."""
import base64
import hashlib
import json
import re
from pathlib import Path

base = Path(__file__).parent

def read(name):
    return (base / name).read_text(encoding="utf-8")

def inject(page, key, value):
    marker = "/*__" + key + "__*/"
    assert page.count(marker) == 1, marker
    assert "</script" not in value.lower(), key
    return page.replace(marker, value)

page = read("template.html")
# Game code lives in src/ (one file per domain). Each /*@include src/x.js*/ line in
# template.html is replaced by that file, in the order listed in the template.
INCLUDE = re.compile(r"^/\*@include (src/[\w/.-]+\.js)\*/$", re.M)
def expand(match):
    code = read(match.group(1))
    assert "</script" not in code.lower(), match.group(1)
    return code[:-1] if code.endswith("\n") else code
page = INCLUDE.sub(expand, page)
for name in ("catalog", "scenarios", "layout", "personas", "stories", "crises"):
    page = inject(page, name.upper(), json.dumps(json.loads(read(name+".json")), ensure_ascii=False))
manifest = json.loads(read("assets/manifest.json"))
pack = (base / "assets/airport.grpack").read_bytes()
assert hashlib.sha256(pack).hexdigest() == manifest["sha256"]
assert len(manifest["models"]) == 90
page = inject(page, "LIGHT_JS", read("src/render/light.js"))
page = inject(page, "AIRPORT_JS", read("src/render/airport.js"))
page = inject(page, "COLLECTION_JS", read("src/render/collection.js"))
page = inject(page, "AIRPORT_DATA", base64.b64encode(pack).decode("ascii"))
engine = "/*\n"+read("vendor/THREE-LICENSE.txt")+"\n*/\n"+read("vendor/three-r160.js")
assert "</script" not in engine.lower()
page = page[:page.index("// Three.js is loaded")] + engine + "\n" + page[page.index("const THREE = __T.THREE;"):]
page = "\n".join(line for line in page.splitlines() if not line.startswith("<link ") or "fonts.g" not in line)
(base/"index.html").write_bytes((page+"\n").encode("utf-8"))
print("Gate Rush 0.12.1 | 90 models |", len(page.encode("utf-8")), "bytes")
