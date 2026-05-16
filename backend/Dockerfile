# =====================================================================
# Lexaffin worker — FastAPI + BGE embeddings
# =====================================================================
FROM python:3.11-slim

# System deps for lxml + sentence-transformers
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libxml2-dev \
    libxslt1-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python deps (cached layer)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Pre-download the BGE embedding model into the image so cold starts
# don't take 30+ seconds. Adds ~130 MB to the image but worth it.
RUN python -c "from sentence_transformers import SentenceTransformer; \
    SentenceTransformer('BAAI/bge-small-en-v1.5')"

# Copy app code
COPY app ./app

# Expose port (Railway/Fly inject their own PORT env var)
ENV PORT=8000
EXPOSE 8000

# Listen on 0.0.0.0 and use $PORT if provided
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
