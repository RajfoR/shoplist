from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi.errors import RateLimitExceeded

from app.config import settings
from app.ratelimit import limiter, rate_limit_exceeded
from app.routers import auth, items, lists, photos, ws

app = FastAPI(title="Shoplist API", version="0.1.0")
app.state.limiter = limiter  # slowapi szuka limitera tutaj
app.add_exception_handler(RateLimitExceeded, rate_limit_exceeded)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(lists.router)
app.include_router(items.router)
app.include_router(photos.router)
app.include_router(ws.router)


@app.get("/health", tags=["meta"])
async def health() -> dict[str, str]:
    return {"status": "ok"}
