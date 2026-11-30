from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://shoplist:shoplist@localhost:5432/shoplist"
    # Wymagane i min. 32 znaki (HS256). Generowanie: openssl rand -hex 32
    jwt_secret: str = Field(min_length=32)
    jwt_ttl_days: int = 30
    cors_origins: list[str] = ["http://localhost:5173"]
    # Wyłączenie (RATE_LIMIT_ENABLED=false) tylko do testu obciążeniowego z jednej maszyny.
    rate_limit_enabled: bool = True

    @field_validator("database_url")
    @classmethod
    def _asyncpg_url(cls, value: str) -> str:
        return asyncpg_url(value)


def asyncpg_url(value: str) -> str:
    """Adres bazy w formacie dla sterownika asyncpg.

    Neon (i inni dostawcy) dają adres w stylu libpq:
    postgresql://user:pass@host/db?sslmode=require&channel_binding=require
    asyncpg nie zna parametrów sslmode i channel_binding, a SSL włącza się w nim przez ssl=require.
    """
    url = make_url(value)
    if url.drivername in ("postgres", "postgresql"):
        url = url.set(drivername="postgresql+asyncpg")
    query = dict(url.query)
    sslmode = query.pop("sslmode", None)
    query.pop("channel_binding", None)
    if sslmode and sslmode != "disable":
        query["ssl"] = "require"
    return url.set(query=query).render_as_string(hide_password=False)


settings = Settings()
