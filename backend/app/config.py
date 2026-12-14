import os, secrets
from dotenv import load_dotenv

load_dotenv()
env = os.getenv

PINECONE_API_KEY = env("PINECONE_API_KEY", "")
INDEX_NAME = env("PINECONE_INDEX", "answerdesk")
CLOUD = env("PINECONE_CLOUD", "aws")
REGION = env("PINECONE_REGION", "us-east-1")
EMBED_MODEL = env("EMBED_MODEL", "multilingual-e5-large")
EMBED_DIM = 1024
RERANK_MODEL = env("RERANK_MODEL", "bge-reranker-v2-m3")
LLM_API_KEY = env("LLM_API_KEY", "")
LLM_BASE_URL = env("LLM_BASE_URL", "https://api.groq.com/openai/v1")
LLM_MODEL = env("LLM_MODEL", "openai/gpt-oss-120b")
# Low thinking makes Gemini answer much faster
REASONING_EFFORT = env("REASONING_EFFORT", "low" if "googleapis" in LLM_BASE_URL else "")
# Without JWT_SECRET, logins expire on every restart
JWT_SECRET = env("JWT_SECRET") or secrets.token_hex(32)
# true = show source and page citations under each answer
SHOW_SOURCES = env("SHOW_SOURCES", "false").lower() == "true"
MIN_SCORE = float(env("MIN_SCORE", "0.02"))
CORS_ORIGINS = env("CORS_ORIGINS", "http://localhost:5173").split(",")
DB_PATH = env("DB_PATH", "answerdesk.db")
MAX_UPLOAD = 15 * 1024 * 1024
