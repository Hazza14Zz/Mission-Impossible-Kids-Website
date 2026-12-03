"""Builds the portable Windows app: dist/MissionImpossible/MissionImpossible.exe and dist/MissionImpossible_Portable.zip.

    python desktop/build.py            (from the repo root; needs Python 3.13, PySide6, PyInstaller, Node.js on the BUILD machine only)

The result bundles Python, PySide6, Qt WebEngine, the Node runtime, backend, games, frontend, fonts, images and icons.
It never bundles .env, data/, test results or node_modules.
"""
from __future__ import annotations

import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DESK = ROOT / "desktop"
BUILD = ROOT / "build"
STAGE = BUILD / "stage" / "app"
DIST = ROOT / "dist"
APP = DIST / "MissionImpossible"


def run(cmd, **kw):
    print(">", " ".join(str(c) for c in cmd), flush=True)
    subprocess.run([str(c) for c in cmd], check=True, **kw)


def stage():
    if BUILD.exists():
        shutil.rmtree(BUILD)
    STAGE.mkdir(parents=True)
    ignore = shutil.ignore_patterns("*.log", "__pycache__", "*.map")
    for d in ("backend", "games", "frontend", "assets"):
        shutil.copytree(ROOT / d, STAGE / d, ignore=ignore)
    shutil.copy2(ROOT / "package.json", STAGE / "package.json")
    (STAGE / "runtime").mkdir()
    node = shutil.which("node")
    if not node:
        sys.exit("node.exe not found on the build machine")
    shutil.copy2(node, STAGE / "runtime" / "node.exe")
    # safety net: nothing secret or mutable may enter the package
    for bad in ("data", ".env", "node_modules"):
        assert not (STAGE / bad).exists(), bad
    print("staged", sum(f.stat().st_size for f in STAGE.rglob("*") if f.is_file()) // 1024, "KiB")


def licenses(dest: Path):
    lic = dest / "licenses"
    lic.mkdir(exist_ok=True)
    shutil.copy2(ROOT / "THIRD_PARTY_LICENSES.md", lic / "THIRD_PARTY_LICENSES.md")
    for name in ("README.md", "VOLUNTEER_GUIDE_AR.md", "VOLUNTEER_GUIDE_EN.md", "TROUBLESHOOTING.md", "BREVO_SETUP.md", "PRIVACY.md"):
        if (ROOT / name).exists():
            shutil.copy2(ROOT / name, dest / name)
    shutil.copy2(ROOT / "START_EVENT.bat", dest / "EMERGENCY_START_WEBSITE.bat") if (ROOT / "START_EVENT.bat").exists() else None


def pyinstaller():
    run([sys.executable, DESK / "make_icon.py"])
    run([sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", "--windowed", "--name", "MissionImpossible",
         "--icon", DESK / "icon" / "mission.ico", "--paths", DESK,
         "--add-data", f"{STAGE};app", "--add-data", f"{DESK / 'inject'};desktop_inject", "--add-data", f"{DESK / 'icon'};desktop_icon", "--add-data", f"{DESK / 'phone'};desktop_phone", "--hidden-import", "segno",
         "--distpath", DIST, "--workpath", BUILD / "pyi", "--specpath", BUILD,
         "--exclude-module", "tkinter", "--exclude-module", "PySide6.QtQuick", "--exclude-module", "PySide6.QtQml", "--exclude-module", "PySide6.Qt3DCore",
         "--exclude-module", "PySide6.QtMultimedia", "--exclude-module", "PySide6.QtCharts", "--exclude-module", "PySide6.QtDataVisualization",
         DESK / "main.py"])


def main():
    t0 = time.time()
    if DIST.exists():
        shutil.rmtree(DIST)
    stage()
    pyinstaller()
    licenses(APP)
    zpath = DIST / "MissionImpossible_Portable.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for f in sorted(APP.rglob("*")):
            if f.is_file():
                z.write(f, Path("MissionImpossible") / f.relative_to(APP))
    size = sum(f.stat().st_size for f in APP.rglob("*") if f.is_file())
    print(f"\nBUILD OK in {time.time() - t0:.0f}s\n  exe: {APP / 'MissionImpossible.exe'}\n  folder: {size / 1e6:.0f} MB\n  zip: {zpath} ({zpath.stat().st_size / 1e6:.0f} MB)")


if __name__ == "__main__":
    main()
