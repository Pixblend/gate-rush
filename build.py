"""Generate one offline playable HTML with the pinned r160 engine and tables."""
import json
from pathlib import Path
base = Path(__file__).parent
def read(name):
    return (base / name).read_text(encoding="utf-8")
page = read("template.html")
for name in ("catalog", "scenarios"):
    data = json.dumps(json.loads(read(name+".json")), ensure_ascii=False)
    assert "</script" not in data.lower()
    page = page.replace("/*__"+name.upper()+"__*/",data)
engine = "/*\n"+read("vendor/THREE-LICENSE.txt")+"\n*/\n"+read("vendor/three-r160.js")
assert "</script" not in engine.lower()
page = page[:page.index("// Three.js is loaded")] + engine + "\n" + page[page.index("const THREE = __T.THREE;"):]
page = "\n".join(line for line in page.splitlines() if not line.startswith("<link ") or "fonts.g" not in line)
(base/"index.html").write_text(page,encoding="utf-8")
