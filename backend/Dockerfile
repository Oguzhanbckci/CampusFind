# Render.com Free (512 MB RAM) ve hafif bulut konteynerleri icin optimize Dockerfile
FROM python:3.11-slim

RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR $HOME/app

COPY --chown=user requirements.txt ./
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Not: 16 GB RAM / GPU sunucuda canli OpenCLIP agirliklarini acmak isterseniz
# requirements-v2-ai.txt kurup ENABLE_CLIP_RUNTIME=true ortam degiskeni verin.

COPY --chown=user app ./app

EXPOSE 7860

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
