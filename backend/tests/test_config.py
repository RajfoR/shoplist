from app.config import asyncpg_url


def test_neon_url_is_converted_for_asyncpg():
    # Tak wygląda connection string z panelu Neona (styl libpq).
    neon = "postgresql://user:p%40ss@ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    assert asyncpg_url(neon) == (
        "postgresql+asyncpg://user:p%40ss@ep-x.eu-central-1.aws.neon.tech/neondb?ssl=require"
    )


def test_local_url_stays_the_same():
    local = "postgresql+asyncpg://shoplist:shoplist@db:5432/shoplist"
    assert asyncpg_url(local) == local
