from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
WORKSPACE_DIR = BASE_DIR / "workspace"
ASSETS_SFX_DIR = BASE_DIR / "assets" / "sfx"
ASSETS_BG_DIR = BASE_DIR / "assets" / "default_bgs"
FRONTEND_DIR = BASE_DIR / "frontend"

WORKSPACE_DIR.mkdir(parents=True, exist_ok=True)
ASSETS_SFX_DIR.mkdir(parents=True, exist_ok=True)
ASSETS_BG_DIR.mkdir(parents=True, exist_ok=True)

VIDEO_WIDTH = 1080
VIDEO_HEIGHT = 1920
VIDEO_FPS = 30
