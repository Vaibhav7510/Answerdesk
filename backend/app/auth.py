import hashlib, hmac, os, sqlite3, time
import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from . import config
from .db import db

router = APIRouter(prefix="/api/auth")
bearer = HTTPBearer()
failures: dict[str, list[float]] = {}  # in memory, per server process


class Register(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=8, max_length=100)
    tenant: str = Field(pattern=r"^[a-z0-9-]{3,40}$")


class Login(BaseModel):
    username: str
    password: str


def _hash(password: str, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600_000)


def _token(username: str, tenant: str) -> dict:
    payload = {"sub": username, "tenant": tenant, "exp": int(time.time()) + 8 * 3600}
    return {"token": jwt.encode(payload, config.JWT_SECRET, algorithm="HS256"), "tenant": tenant}


@router.post("/register")
def register(body: Register):
    salt = os.urandom(16)
    try:
        with db() as c:
            c.execute("INSERT INTO users VALUES(?,?,?,?)",
                      (body.username, body.tenant, salt, _hash(body.password, salt)))
    except sqlite3.IntegrityError:
        raise HTTPException(409, "Username or workspace already taken")
    return _token(body.username, body.tenant)


@router.post("/login")
def login(body: Login):
    recent = [t for t in failures.get(body.username, []) if time.time() - t < 300]
    if len(recent) >= 5:
        raise HTTPException(429, "Too many attempts. Try again in 5 minutes.")
    with db() as c:
        row = c.execute("SELECT tenant, salt, pw FROM users WHERE username=?", (body.username,)).fetchone()
    if not row or not hmac.compare_digest(row[2], _hash(body.password, row[1])):
        failures[body.username] = recent + [time.time()]
        raise HTTPException(401, "Invalid username or password")
    failures.pop(body.username, None)
    return _token(body.username, row[0])


def current_tenant(cred: HTTPAuthorizationCredentials = Depends(bearer)) -> str:
    try:
        return jwt.decode(cred.credentials, config.JWT_SECRET, algorithms=["HS256"])["tenant"]
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid or expired token")
