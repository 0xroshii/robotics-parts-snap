"""Build a single-file, zero-network offline HTML export of Robotics Parts Snap.
Embeds styles/workbench.css, all 86 WebP photos (base64 data URIs), all JSON data packs,
and all 4 JS modules wrapped in isolated IIFEs so it runs directly via file:// with zero CORS issues.
"""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
DIST.mkdir(parents=True, exist_ok=True)
OUT_PATH = DIST / "robotics-parts-snap-offline.html"


def strip_exports(js: str) -> str:
    # Convert `export function foo`, `export const foo`, `export async function foo` to local declarations
    js = re.sub(r"^\s*export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)", "", js, flags=re.MULTILINE)
    # Remove trailing `export { ... };` blocks
    js = re.sub(r"^\s*export\s*\{[^}]*\}\s*;?\s*$", "", js, flags=re.MULTILINE)
    return js


def strip_imports(js: str) -> str:
    return re.sub(r"^\s*import\s+[^;]+;\s*$", "", js, flags=re.MULTILINE)


def safe_script_json(obj) -> str:
    # Escape </script> safely inside inline script tags
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def main():
    components = json.loads((ROOT / "data" / "components.json").read_text(encoding="utf-8"))
    en_pack = json.loads((ROOT / "data" / "packs" / "en-US.json").read_text(encoding="utf-8"))
    zh_path = ROOT / "data" / "packs" / "zh-CN.json"
    if not zh_path.exists():
        zh_path = ROOT / "data" / "packs" / "zh-CN.sample.json"
    zh_pack = json.loads(zh_path.read_text(encoding="utf-8"))
    ja_path = ROOT / "data" / "packs" / "ja-JP.json"
    packs = {
        "en-US": en_pack,
        "zh-CN": zh_pack,
    }
    if ja_path.exists():
        packs["ja-JP"] = json.loads(ja_path.read_text(encoding="utf-8"))

    photos = {}
    for comp in components["components"]:
        cid = comp["id"]
        p = ROOT / comp["photo"]
        if not p.exists():
            raise FileNotFoundError(f"Missing photo for {cid}: {p}")
        b64 = base64.b64encode(p.read_bytes()).decode("ascii")
        photos[cid] = f"data:image/webp;base64,{b64}"

    inline_data = {
        "components": components,
        "packs": packs,
        "photos": photos,
    }

    css = (ROOT / "styles" / "workbench.css").read_text(encoding="utf-8").replace("</style", "<\\/style")
    audio_js = strip_exports((ROOT / "src" / "audio.js").read_text(encoding="utf-8"))
    engine_js = strip_exports((ROOT / "src" / "engine.js").read_text(encoding="utf-8"))
    svg_js = strip_exports((ROOT / "src" / "workbench-svg.js").read_text(encoding="utf-8"))
    ui_js = strip_imports((ROOT / "src" / "ui.js").read_text(encoding="utf-8"))

    bundled_js = "\n".join([
        "(function() {",
        "  'use strict';",
        f"  window.__INLINE_DATA__ = {safe_script_json(inline_data)};",
        "  const __AUDIO__ = (function() {",
        audio_js,
        "    return { createAudio };",
        "  })();",
        "  const __ENGINE__ = (function() {",
        engine_js,
        "    return { loadGameData, createEngine, STORAGE_KEY, createSeededRng };",
        "  })();",
        "  const __SVG__ = (function() {",
        svg_js,
        "    return { renderBoard, PCB_HOTSPOTS, ROVER_HOTSPOTS };",
        "  })();",
        "  (function() {",
        "    const { loadGameData, createEngine } = __ENGINE__;",
        "    const { createAudio } = __AUDIO__;",
        "    const { renderBoard, PCB_HOTSPOTS, ROVER_HOTSPOTS } = __SVG__;",
        ui_js,
        "  })();",
        "})();",
    ]).replace("</script", "<\\/script")

    html = f"""<!doctype html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Robotics Parts Snap — PCB &amp; Robotics Hardware Lab (Offline Edition)</title>
  <script>
    try {{
      if (localStorage.getItem('robotics-parts-snap-theme') === 'light') {{
        document.documentElement.dataset.theme = 'light';
      }}
    }} catch {{}}
  </script>
  <style>
{css}
  </style>
</head>
<body>
  <noscript>Enable JavaScript to explore the hardware boards and play Robotics Parts Snap.</noscript>
  <div id="app"></div>
  <script>
{bundled_js}
  </script>
</body>
</html>
"""
    OUT_PATH.write_text(html, encoding="utf-8")
    mb = OUT_PATH.stat().st_size / (1024 * 1024)
    print(f"Built offline standalone HTML: {OUT_PATH} ({mb:.2f} MB, {len(photos)} embedded WebP photos)")


if __name__ == "__main__":
    main()
