# Backend — Python 3.11 + FastAPI (`backend/`)

Kastamonu Üniversitesi Kuzeykent Yerleşkesi Kayıp Eşya Eşleştirme ve Akıllı Bildirim Sistemi backend servisi.

## Klasör Hiyerarşisi

```text
backend/
├── app/
│   ├── main.py              # FastAPI uygulaması ve router bağlantıları
│   ├── core/                # config.py, db.py, deps.py, taxonomy.py
│   ├── schemas/             # Pydantic istek/yanıt modelleri (__init__.py)
│   ├── matching/            # v1_scorer.py, v2_visual.py (Faz 4)
│   ├── services/            # matching_service.py, claim_service.py
│   └── routers/             # auth, locations, items, notifications, claims, stats
├── tests/                   # pytest testleri (V1, Faz 1, Faz 2, Faz 3)
├── Dockerfile               # Hugging Face Spaces (port 7860)
├── pyproject.toml
├── requirements.txt
└── requirements-v2-ai.txt   # Faz 4 CLIP bağımlılıkları
```

## Çalıştırma ve Test (Windows PowerShell)
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
.\.venv\Scripts\python.exe -m pytest -v
```
- Swagger UI: `http://localhost:8000/docs`
