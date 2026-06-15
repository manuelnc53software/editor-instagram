from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    data_dir: str = "/data"
    gemini_api_key: str = ""
    whisper_model: str = "base"
    renderer_url: str = "http://renderer:3001"
    # URL reachable from the renderer container (Docker: http://backend:8000)
    api_base_url: str = "http://backend:8000"

    class Config:
        env_file = ".env"


settings = Settings()
