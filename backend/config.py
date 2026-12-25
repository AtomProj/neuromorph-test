from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Конфигурация ядра NeuroMorph."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "NeuroMorph"
    database_url: str = (
        "postgresql+asyncpg://neuromorph:neuromorph_dev_password@localhost:5432/neuromorph"
    )

    epoch_id: str = "epoch-2026-12-24"
    epoch_salt: str = "neuromorph-organic-synapse-v1"

    # simulator | openai_compatible | gemini
    llm_mode: str = "simulator"
    llm_base_url: str = "https://openrouter.ai/api/v1"
    llm_api_key: str = ""
    gemini_api_key: str = ""

    llm_model_aesthete: str = "openai/gpt-4o-mini"
    llm_model_logician: str = "anthropic/claude-3.5-haiku"
    llm_model_chameleon: str = "google/gemini-2.0-flash-001"
    llm_model_provocateur: str = "deepseek/deepseek-chat"

    default_chain_length: int = 5
    embedding_dim: int = 384


settings = Settings()
