# Use an official lightweight Python runtime as a parent image
FROM python:3.10-slim

# Set system-level environment variables
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=off \
    PIP_DISABLE_PIP_VERSION_CHECK=on \
    PIP_DEFAULT_TIMEOUT=100

# Install system dependencies (needed for compiling certain native packages if any)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Set working directory inside the container
WORKDIR /app

# Copy dependency definition file
COPY requirements.txt .

# Install dependencies
RUN pip install -r requirements.txt

# Copy backend codebase and frontend assets
COPY backend/ ./backend/
COPY frontend/ ./frontend/
COPY README.md .
COPY .env.template .

# Create persistent storage directories for PDF uploads and Chroma database
RUN mkdir -p data/db data/uploads && chmod -R 777 data

# Expose port FastAPI runs on
EXPOSE 8000

# Set environment variables defaults
ENV PORT=8000 \
    HOST=0.0.0.0

# Start FastAPI application using Uvicorn
CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
