from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    supabase_url: str = ""
    supabase_key: str = ""
    cors_origins: str = "http://localhost:3000"
    google_maps_api_key: str = Field(default="", validation_alias=AliasChoices("GOOGLE_MAPS_API_KEY", "VITE_GOOGLE_MAPS_API_KEY"))

settings = Settings()