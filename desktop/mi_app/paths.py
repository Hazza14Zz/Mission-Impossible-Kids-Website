"""Where things live. Works from source (repo checkout) and from the PyInstaller one-folder build."""
from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

APP_NAME = "Mission Impossible — Kids Edition"
APP_NAME_AR = "مهمة المستحيل — العميل الصغير"
VERSION = "1.0.0"
FROZEN = bool(getattr(sys, "frozen", False))


def resource_root() -> Path:
    """Folder that contains backend/, games/, frontend/, assets/ and package.json."""
    if FROZEN:
        base = Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
        return base / "app"
    return Path(__file__).resolve().parents[2]


def node_exe() -> Path | None:
    if FROZEN:
        p = resource_root() / "runtime" / "node.exe"
        return p if p.exists() else None
    found = shutil.which("node")
    return Path(found) if found else None


def data_dir(override: str | None = None) -> Path:
    """Writable production data (database, reports, secrets, logs, web profile), outside the install folder."""
    if override:
        d = Path(override)
    else:
        d = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local") / "MissionImpossible"
    d.mkdir(parents=True, exist_ok=True)
    return d


def icon_path() -> Path | None:
    for p in (resource_root().parent / "desktop_icon" / "mission.ico", Path(__file__).resolve().parents[1] / "icon" / "mission.ico"):
        if p.exists():
            return p
    return None


def inject_dir() -> Path:
    return (resource_root().parent / "desktop_inject") if FROZEN else Path(__file__).resolve().parents[1] / "inject"


def phone_dir() -> Path:
    """Static files of the phone controller page."""
    return (resource_root().parent / "desktop_phone") if FROZEN else Path(__file__).resolve().parents[1] / "phone"
