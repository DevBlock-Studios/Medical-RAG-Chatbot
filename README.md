# AegisMed RAG: Clinical Knowledge Copilot MVP

AegisMed RAG is a production-style, high-performance Retrieval-Augmented Generation (RAG) chatbot MVP designed for clinical reference exploration. Users can upload medical PDF manuals, academic papers, or guidelines, index them into a secure local vector database, and perform precise search and QA querying. All generated responses are fully grounded in the uploaded documents and return rich, verifiable citations referencing source filenames and exact page numbers.

---

## Key Features

- **PDF Ingestion & Extraction**: Automated page-level parsing of medical PDFs using LangChain loaders.
- **Intelligent Chunking & Embeddings**: Semantic text-splitting combined with OpenAI embeddings (`text-embedding-3-small` by default) to capture medical contexts cleanly.
- **Persistent Local Vector Store**: Seamless in-memory/persistent indexing using Chroma DB (no complex database servers required).
- **Grounded QA with Citations**: Medical-tuned LLM responses that output bracketed citations matching actual document details.
- **Interactive Source Inspector**: Beautiful frontend panel exposing exact text snippets from source documents on demand.
- **Professional Client-Ready UI**: Clinical blue/slate dark interface equipped with drag-and-drop loading, micro-animations, and responsive layouts.
- **Dockerized Execution**: Ready-to-ship Docker configuration for local or cloud deployments.

---

## System Architecture

```
                    ┌─────────────────────────┐
                    │  Single Page Frontend   │
                    │  (HTML5 / CSS3 / JS)    │
                    └────────────┬────────────┘
                                 │ HTTP API
                                 ▼
                    ┌─────────────────────────┐
                    │     FastAPI Backend     │
                    └────────────┬────────────┘
                                 │
            ┌────────────────────┴────────────────────┐
            ▼ Ingestion                               ▼ Retrieval & QA
┌───────────────────────┐                 ┌───────────────────────┐
│     PyPDF Loader      │                 │  Similarity Retriever │
└───────────┬───────────┘                 └───────────▲───────────┘
            │ Chunks                                  │ Context
            ▼                                         │ Chunks
┌───────────────────────┐                 ┌───────────┴───────────┐
│  Chroma Vector Store  │                 │    LangChain Chain    │
│  (Persistent Storage) │                 └───────────▲───────────┘
└───────────────────────┘                             │ OpenAI API
                                          ┌───────────┴───────────┐
                                          │     GPT-4o-mini       │
                                          └───────────────────────┘
```

---

## Project Structure

```
Medical RAG/
├── backend/
│   ├── __init__.py
│   ├── main.py            # FastAPI endpoints, CORS setup, static file router
│   ├── config.py          # Settings management with pydantic-settings
│   └── rag_engine.py      # Core LangChain ingestion, vector indexing, and QA chain
├── frontend/
│   ├── index.html         # Interactive single-page dashboard structure
│   ├── styles.css         # Clinical UI custom styling rules & animations
│   └── app.js             # API communications, upload handling, state rendering
├── data/                  # Created at runtime (ignored in Git)
│   ├── db/                # Chroma DB sqlite database files
│   └── uploads/           # Temporarily cached document copies
├── Dockerfile             # Multi-stage/Slim container setup
├── requirements.txt       # Core Python library dependencies
├── .env.template          # Environment variables template
└── README.md              # Deployment guide & documentation (This file)
```

---

## Local Setup Instructions

### Prerequisites
- **Python**: Version 3.10 or 3.11 installed.
- **API Key**: A valid OpenAI API key.

### Step 1: Clone & Navigate
Place the files into your local directory and navigate to the project directory:
```bash
cd "Medical RAG"
```

### Step 2: Create a Virtual Environment
Initialize a clean Python virtual environment to manage dependencies:
```bash
python3 -m venv venv
source venv/bin/activate
```

### Step 3: Install Dependencies
Install all package requirements:
```bash
pip install -r requirements.txt
```

### Step 4: Configure Environment Variables
Copy the template file to `.env` and insert your OpenAI API key:
```bash
cp .env.template .env
```
Open `.env` in a text editor and update:
```env
OPENAI_API_KEY=your-actual-api-key-here
```

### Step 5: Start the Application
Run the local FastAPI server with auto-reload activated:
```bash
uvicorn backend.main:app --reload
```

### Step 6: Access the Application
Open your web browser and navigate to:
```
http://localhost:8000
```

---

## Docker Deployment Instructions

To run the entire application inside an isolated Docker container:

### 1. Build the Docker Image
```bash
docker build -t aegismed-rag .
```

### 2. Run the Container
Run the container, mount a local folder for database persistence, and pass in your `.env` configuration file:
```bash
docker run -d \
  -p 8000:8000 \
  --env-file .env \
  -v $(pwd)/data:/app/data \
  --name aegismed-rag-app \
  aegismed-rag
```

The container will launch and persist vector embeddings inside the `./data` directory on your host machine.

---

## Demonstration Script (For Client Demos)

Follow these steps to conduct a clean demo showing the full capabilities of the MVP:

1. **Verify Config**: Open the application at `http://localhost:8000`. Show the client that the warning banner is gone (system is online).
2. **Library Upload**: Locate a sample medical guideline PDF (e.g. a short CDC protocol or study). Drag and drop the PDF into the sidebar. Point out the animated loading progress bar.
3. **Reference Verification**: Once uploaded, show the client the updated **Reference Library** list in the sidebar displaying the exact page count and chunk count generated for that file.
4. **Ask a Query**: Use one of the **Suggested Clinical Queries** cards on the welcome screen (e.g. asking for warning signs or dosages).
5. **Inspect the Answer**: Highlight the response. Point out that the response contains inline citations like `[filename.pdf, p. X]`.
6. **Verify Citations**: Click on one of the **Sources** pill tags at the bottom of the bot's response. A modal overlay will appear displaying the exact original text chunk extracted from that specific page, proving the AI answer is grounded in hard evidence.
