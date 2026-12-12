"""Central application settings for the DAYMARK backend.

Values are read from the environment, optionally seeded by the repository-root
``.env`` file. Environment variables use the ``DAYMARK_`` prefix; a small number
of legacy aliases are accepted so the existing ``.env.example`` keeps working.
"""

from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Typed runtime configuration."""

    model_config = SettingsConfigDict(
        env_prefix="DAYMARK_",
        env_file=REPO_ROOT / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        validate_by_name=True,
    )

    app_name: str = "DAYMARK"
    env: str = Field(
        default="development",
        validation_alias=AliasChoices("DAYMARK_ENV", "APP_ENV"),
    )
    api_v1_prefix: str = "/api/v1"
    database_url: str = Field(
        default="postgresql+psycopg://daymark:daymark@localhost:5432/daymark",
        validation_alias=AliasChoices("DAYMARK_DATABASE_URL", "DATABASE_URL"),
    )
    timezone: str = "UTC"


@lru_cache
def get_settings() -> Settings:
    """Return a cached settings instance, constructed once per process."""
    return Settings()


settings = get_settings()
