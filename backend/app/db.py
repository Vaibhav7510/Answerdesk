import sqlite3
from contextlib import contextmanager
from . import config


@contextmanager
def db():
    con = sqlite3.connect(config.DB_PATH, timeout=30)
    try:
        with con:
            yield con
    finally:
        con.close()


def init():
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS users(username TEXT PRIMARY KEY, tenant TEXT UNIQUE, salt BLOB, pw BLOB);
        CREATE TABLE IF NOT EXISTS chunks(tenant TEXT, source TEXT, chunk_id TEXT,
            PRIMARY KEY(tenant, source, chunk_id));
        """)
