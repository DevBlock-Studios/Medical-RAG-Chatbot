import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field

class Settings(BaseSettings):
    # API Keys
    openai_api_key: str = Field(default="", validation_alias="OPENAI_API_KEY")
    
    # Models
    llm_model: str = Field(default="gpt-4o-mini", validation_alias="LLM_MODEL")
    embedding_model: str = Field(default="text-embedding-3-small", validation_alias="EMBEDDING_MODEL")
    llm_temperature: float = Field(default=0.0, validation_alias="LLM_TEMPERATURE")
    
    # Paths (defaults relative to workspace root)
    db_dir: str = Field(default="data/db", validation_alias="DB_DIR")
    upload_dir: str = Field(default="data/uploads", validation_alias="UPLOAD_DIR")
    
    # Text splitting configs
    chunk_size: int = Field(default=1000, validation_alias="CHUNK_SIZE")
    chunk_overlap: int = Field(default=200, validation_alias="CHUNK_OVERLAP")
    
    # Server configs
    host: str = Field(default="0.0.0.0", validation_alias="HOST")
    port: int = Field(default=8000, validation_alias="PORT")
    
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

# Instantiate settings singleton
settings = Settings()

# Ensure necessary directories exist
os.makedirs(settings.db_dir, exist_ok=True)
os.makedirs(settings.upload_dir, exist_ok=True)
