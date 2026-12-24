"""Configuration loader for FENIX PREMIUM STORE Telegram Bot.

All secrets are loaded strictly from environment variables.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class BotConfig:
    telegram_bot_token: str
    admin_chat_id: int
    firebase_credentials_path: str
    firebase_project_id: str
    firestore_database_id: str
    firebase_storage_bucket: str
    rate_limit_seconds: float
    default_processing_minutes: int


def load_config() -> BotConfig:
    token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    if not token:
        raise RuntimeError(
            "TELEGRAM_BOT_TOKEN is missing. Set it in your .env file or host environment."
        )

    admin_raw = os.getenv("ADMIN_TELEGRAM_CHAT_ID", "0").strip()
    try:
        admin_chat_id = int(admin_raw)
    except ValueError as exc:
        raise RuntimeError("ADMIN_TELEGRAM_CHAT_ID must be a numeric Telegram chat ID.") from exc

    return BotConfig(
        telegram_bot_token=token,
        admin_chat_id=admin_chat_id,
        firebase_credentials_path=os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH", "").strip(),
        firebase_project_id=os.getenv("FIREBASE_PROJECT_ID", "gen-lang-client-0131846143").strip(),
        firestore_database_id=os.getenv(
            "FIRESTORE_DATABASE_ID", "ai-studio-5891ed89-d00a-4e75-8bdc-e9920b31a161"
        ).strip(),
        firebase_storage_bucket=os.getenv(
            "FIREBASE_STORAGE_BUCKET", "gen-lang-client-0131846143.firebasestorage.app"
        ).strip(),
        rate_limit_seconds=float(os.getenv("RATE_LIMIT_SECONDS", "1.2")),
        default_processing_minutes=int(os.getenv("DEFAULT_PROCESSING_MINUTES", "10")),
    )
