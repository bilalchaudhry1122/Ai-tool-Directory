"""Normalize DATABASE_URL for SQLAlchemy + psycopg3."""


def sqlalchemy_database_url(url: str) -> str:
    if not url:
        return url
    if url.startswith("postgresql+psycopg://"):
        return url
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url
