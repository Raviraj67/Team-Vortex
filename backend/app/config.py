from functools import lru_cache
from typing import Literal
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = ""
    database_ssl: bool | None = None
    cors_origins: str = "http://localhost:3000"
    app_mode: Literal["demo", "cloud"] = "cloud"
    demo_token: str = ""
    supabase_url: str = ""
    supabase_anon_key: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    embedding_model: str = "gemini-embedding-001"
    radar_threshold: float = 0.82

@lru_cache
def settings() -> Settings:
    return Settings()