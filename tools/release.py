"""Write or verify the Gate Rush release inventory from a clean source tree."""
import argparse
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
output = root / "RELEASE.json"
skip = {".git", ".dream-loop", "__pycache__", ".venv", ".pytest_cache",
        ".DS_Store", "Thumbs.db", "node_modules", ".idea", ".vscode"}

def inventory():
    version = (root / "VERSION").read_text(encoding="utf-8").strip()
    if "Alpha " + version not in (root / "index.html").read_text(encoding="utf-8"):
        raise ValueError("Rebuild index.html with the current version")
    files = []
    for path in sorted(root.rglob("*"), key=lambda f: f.relative_to(root).as_posix()):
        rel = path.relative_to(root)
        if path == output or skip.intersection(rel.parts) or path.suffix in {".pyc", ".pyo"}:
            continue
        if path.is_file():
            data = path.read_bytes()
            files.append(dict(path=rel.as_posix(), version=version, bytes=len(data),
                              sha256=hashlib.sha256(data).hexdigest()))
    return dict(version=version, entry="index.html", files=files)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    info = inventory()
    content = (json.dumps(info, ensure_ascii=False, indent=2)+"\n").encode("utf-8")
    if args.check:
        if not output.exists() or output.read_bytes() != content:
            raise SystemExit("Inventory mismatch. Check files before regenerating RELEASE.json.")
    else:
        output.write_bytes(content)
    print("Release", info["version"], len(info["files"]), "files", "verified" if args.check else "indexed")
