"""Verify the export, model bindings and the single-file distribution."""
import base64
import gzip
import hashlib
import json
import math
import re
import struct
from pathlib import Path

root = Path(__file__).resolve().parents[1]

def read(name):
    return (root/name).read_text(encoding="utf-8")

def decode(encoded):
    return base64.b64decode(encoded, validate=True)

def finite(vector, size):
    return len(vector) == size and all(map(math.isfinite, vector))

def inspect(record):
    origin, extent, vertices, faces, slots = record
    assert finite(origin, 3) and finite(extent, 3) and min(extent) >= 0
    vertices, faces, slots = map(decode, (vertices, faces, slots))
    assert 0 < len(vertices) < 65536*6 and len(vertices)%6 == 0
    assert len(faces) == len(slots)*6 > 0
    assert max(struct.unpack("<%dH" % (len(faces)//2), faces)) < len(vertices)//6
    return len(slots), max(slots)

page = read("index.html")
version = read("VERSION").strip()
assert version == "0.12.1" and "Alpha "+version in page
assert "GAME_VERSION='"+version+"'" in page
assert not re.search(r'<script\b[^>]*\bsrc\s*=|/\*__[A-Z_]+__\*/', page, re.I)
blob = (root/"assets/airport.grpack").read_bytes()
assert "unpack('"+base64.b64encode(blob).decode("ascii")+"')" in page
manifest = json.loads(read("assets/manifest.json"))
assert hashlib.sha256(blob).hexdigest() == manifest["sha256"]
pack = json.loads(gzip.decompress(blob))
assert pack["format"] == manifest["format"] == 1
materials, models = pack["materials"], pack["models"]
assert len(materials) == manifest["materialCount"] == 46
for name, color, roughness, metallic, alpha, emission, strength in materials:
    assert name and finite(color, 3) and finite(emission, 3) and math.isfinite(strength)
    assert all(0 <= v <= 1 for v in (roughness, metallic, alpha))
labels = json.loads(read("tools/model_names.json"))
assert len(labels) == 89
labels["T1"] = "Terminal A"
assert set(models) == set(labels) == set(manifest["models"])
assert len(models["T1"]["parts"]) == 2977
geometry = []
for name, full, low in pack["meshes"]:
    triangles, slot = inspect(full)
    if low:
        reduced, other = inspect(low)
        assert reduced <= triangles, name
        slot = max(slot, other)
    geometry.append((triangles, slot))
assert len(geometry) == manifest["meshCount"]
used = set()
for key, model in models.items():
    report = manifest["models"][key]
    assert model["title"] == labels[key] == report["name"]
    assert model["bounds"] == report["bounds"]
    assert len(model["parts"]) == report["objects"] > 0
    total = 0
    for name, mesh, matrix, palette, *extra in model["parts"]:
        assert name and finite(matrix, 12) and 0 <= mesh < len(geometry)
        count, slot = geometry[mesh]
        assert slot < len(palette) and all(0 <= m < len(materials) for m in palette), name
        used.add(mesh)
        total += count
    assert total == report["triangles"], key
assert len(used) == len(geometry)
for row in json.loads(read("catalog.json")):
    assert set(row.get("BrowserModels", [])) <= set(models), row["Name"]
print(f"Alpha {version} offline build OK | {len(models)} models | {len(used)} meshes | {len(materials)} materials")
