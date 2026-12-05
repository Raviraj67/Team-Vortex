import os
from fastapi import HTTPException
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
from app.config import settings

cfg = settings()
url = cfg.database_url
if url.startswith(("postgresql://", "postgres://")):
    url = "postgresql+asyncpg://" + url.split("://", 1)[1]
url = url.replace("sslmode=require", "ssl=require")

connect_args = {
    "timeout": 12,
    "command_timeout": 20,
    # Supabase's pooler (port 6543) is transaction-mode: named/cached prepared statements
    # collide across clients ("prepared statement ... already exists"). Disable them.
    "statement_cache_size": 0,
    "prepared_statement_name_func": lambda: "",
}
# Poolers reject unknown startup parameters, so search_path is opt-in.
# Only set DB_SEARCH_PATH=public,extensions if you get "type vector does not exist".
if os.getenv("DB_SEARCH_PATH"):
    connect_args["server_settings"] = {"search_path": os.getenv("DB_SEARCH_PATH")}
if cfg.database_ssl is not None:
    connect_args["ssl"] = "require" if cfg.database_ssl else False

engine = None
if url:
    db_url = make_url(url).update_query_pairs([("prepared_statement_cache_size", "0")])
    engine = create_async_engine(db_url, pool_pre_ping=True, pool_size=3, max_overflow=2,
                                 connect_args=connect_args)
Session = async_sessionmaker(engine, expire_on_commit=False) if engine is not None else None

async def get_db():
    if Session is None:
        raise HTTPException(503, "Database is not configured")
    async with Session() as session:
        yield session