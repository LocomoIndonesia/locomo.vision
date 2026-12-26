"""Runtime configuration for locomo.vision BFF."""
from __future__ import annotations

import os
from pathlib import Path


class Settings:
    APP_NAME: str = "locomo.vision"
    SERVICE_ID: str = "id.locomo.vision"
    VERSION: str = "1.0.0"
    ENV: str = os.getenv("VISION_ENV", "production")
    HOST: str = os.getenv("VISION_HOST", "0.0.0.0")
    PORT: int = int(os.getenv("VISION_PORT", "8260"))

    DATA_DIR: Path = Path(os.getenv("VISION_DATA_DIR", "/var/lib/locomo-vision"))
    LIVE_GATEWAY_URL: str = os.getenv("VISION_LIVE_GATEWAY_URL", "http://locomo-gateway:8000").rstrip("/")
    DEV_GATEWAY_URL: str = os.getenv("VISION_DEV_GATEWAY_URL", "http://locomo-dev-gateway:8000").rstrip("/")
    KEYLOCKER_UI_URL: str = os.getenv("VISION_KEYLOCKER_UI_URL", "http://locomo-keylocker.localhost").rstrip("/")

    SESSION_TTL_MINUTES: int = int(os.getenv("VISION_SESSION_TTL_MINUTES", "240"))
    COOKIE_NAME: str = "locomo_vision_session"
    DEFAULT_ENV: str = os.getenv("VISION_DEFAULT_TARGET_ENV", "live")  # "live" | "dev"


settings = Settings()
