from functools import lru_cache
from typing import Literal
from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = ""
    database_ssl: bool | None = None
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    app_mode: Literal["demo", "cloud"] = "cloud"
    demo_token: str = ""
    supabase_url: str = ""
    supabase_anon_key: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    embedding_model: str = "gemini-embedding-001"
    radar_threshold: float = Field(
        default=0.75,
        validation_alias=AliasChoices("radar_threshold", "RADAR_THRESHOLD", "DISCOVERY_THRESHOLD"),
    )

@lru_cache
def settings() -> Settings:
    return Settings()