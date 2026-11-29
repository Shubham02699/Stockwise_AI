from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from stocks import router as stocks_router
from predictions import router as predictions_router

from ai_chat import router as ai_chat_router

import os
from pathlib import Path
from dotenv import load_dotenv

# Load the root Stockwise .env file
ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")

app = FastAPI(
    title="Stockwise AI API",
    description="Backend API for Stockwise AI stock analysis platform",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8080",
        "https://stockwise-ai-phi.vercel.app",
        "http://127.0.0.1:8080"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API routers
app.include_router(stocks_router)
app.include_router(predictions_router)
app.include_router(ai_chat_router)


@app.get("/")
def home():
    return {
        "message": "Welcome to Stockwise AI API",
        "status": "Running"
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}