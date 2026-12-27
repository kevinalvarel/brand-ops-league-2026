from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class ScraperSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    scraper_internal_secret: str = ""
    request_timeout_seconds: float = 5.0
    robots_timeout_seconds: float = 3.0
    max_response_bytes: int = 524_288
    max_robots_bytes: int = 65_536
    max_target_urls: int = 5
    user_agent: str = "BrandOpsBot/1.0 (+https://brandops.local/safe-scraper)"


@lru_cache
def get_settings() -> ScraperSettings:
    return ScraperSettings()

