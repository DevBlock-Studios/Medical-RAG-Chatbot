import os
import shutil
from typing import Dict, List, Any
from fastapi import FastAPI, UploadFile, File, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel

from backend.config import settings
from backend.rag_engine import RAGEngine

# Initialize FastAPI app
app = FastAPI(
    title="Medical RAG Chatbot API",
    description="Backend service for chunking, embedding, retrieving and querying medical documents.",
    version="1.0.0"
)

# CORS middleware for local development flexibility
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Shared RAGEngine instance (dependency)
_rag_engine = RAGEngine()

def get_rag_engine() -> RAGEngine:
    return _rag_engine

# Request models
class QueryRequest(BaseModel):
    query: str

# API Endpoints
@app.get("/api/config-status")
def get_config_status(engine: RAGEngine = Depends(get_rag_engine)):
    """Checks if the OpenAI API Key is configured on the server."""
    return {
        "api_key_configured": engine.api_key_configured,
        "llm_model": settings.llm_model,
        "embedding_model": settings.embedding_model
    }

@app.get("/api/documents")
def list_documents(engine: RAGEngine = Depends(get_rag_engine)):
    """Returns list of all indexed medical PDF documents."""
    return engine.get_indexed_documents()

@app.post("/api/upload")
async def upload_document(
    file: UploadFile = File(...), 
    engine: RAGEngine = Depends(get_rag_engine)
):
    """
    Uploads a medical PDF document, stores it in the uploads folder,
    chunks, embeds, and indexes it into the vector database.
    """
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF documents are supported.")
        
    try:
        engine.check_config()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
        
    # Save the file to disk
    temp_path = os.path.join(settings.upload_dir, file.filename)
    try:
        with open(temp_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        # Ingest and index PDF
        chunks_created = engine.ingest_pdf(temp_path, file.filename)
        
        return {
            "filename": file.filename,
            "status": "success",
            "message": f"Successfully indexed {file.filename} into {chunks_created} chunks."
        }
    except Exception as e:
        # Cleanup file if upload failed
        if os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except Exception:
                pass
        raise HTTPException(status_code=500, detail=f"Failed to process document: {str(e)}")

@app.post("/api/query")
def query_rag(
    request: QueryRequest, 
    engine: RAGEngine = Depends(get_rag_engine)
):
    """
    Accepts a user query, retrieves relevant context from documents,
    and returns LLM response with source citations.
    """
    if not request.query.strip():
        raise HTTPException(status_code=400, detail="Query cannot be empty.")
        
    try:
        engine.check_config()
        response = engine.query(request.query)
        return response
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing query: {str(e)}")

# Mount Frontend files
# Check if frontend directory exists first to prevent errors
if os.path.exists("frontend"):
    app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")
else:
    # Fallback endpoint if running APIs independently
    @app.get("/")
    def read_root():
        return {"message": "Medical RAG Backend is running. Frontend static directory not found."}
