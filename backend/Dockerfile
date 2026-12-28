# Hugging Face Spaces (Free CPU - 16 GB RAM) ve lokal konteyner icin uyumlu Dockerfile
FROM python:3.11-slim

# CPU PyTorch (libgomp.so.1) icin gereken sistem kutuphanesini root iken kur
RUN apt-get update && \
    apt-get install -y --no-install-recommends libgomp1 && \
    rm -rf /var/lib/apt/lists/*

# Hugging Face Spaces guvenlik geregi root olmayan kullanici (UID 1000) ister
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR $HOME/app

COPY --chown=user requirements.txt requirements-v2-ai.txt ./
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt && \
    pip install --no-cache-dir -r requirements-v2-ai.txt

COPY --chown=user app ./app

# Hugging Face Spaces varsayilan portu 7860
EXPOSE 7860

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
