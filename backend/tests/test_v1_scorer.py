from datetime import date

from fastapi.testclient import TestClient

from app.core.db import get_supabase_client, is_supabase_configured
from app.main import app
from app.matching.v1_scorer import score_pair_v1
from app.schemas import ItemInput, LocationPoint

client = TestClient(app)

LIBRARY = LocationPoint(name="Merkez Kütüphane", latitude=41.00820, longitude=28.97840)
ENGINEERING = LocationPoint(name="Mühendislik Fakültesi", latitude=41.00895, longitude=28.97910)


def test_strong_match_triggers_notify() -> None:
    lost = ItemInput(
        type="LOST",
        title="Siyah JBL kulaklık kaybettim",
        description="Kablosuz bluetooth kulak üstü kulaklık, kutusuz",
        main_category="elektronik",
        sub_category="kulaklik",
        color="siyah",
        brand="JBL",
        location=LIBRARY,
        event_date=date(2026, 12, 20),
    )
    found = ItemInput(
        type="FOUND",
        title="Kütüphanede siyah kablosuz kulaklık buldum",
        description="Sessiz çalışma salonunda masa üzerinde bulundu",
        main_category="elektronik",
        sub_category="kulaklik",
        color="siyah",
        brand="JBL",
        location=LIBRARY,
        event_date=date(2026, 12, 21),
    )

    result = score_pair_v1(lost, found)
    assert result.decision == "NOTIFY"
    assert result.percentage >= 75
    assert "category" in result.breakdown
    assert "location" in result.breakdown
    assert result.algorithm_version == "v1_rule"


def test_category_gate_blocks_mismatch() -> None:
    lost = ItemInput(
        type="LOST",
        title="Siyah deri cüzdan",
        main_category="kisisel",
        sub_category="cuzdan",
        color="siyah",
        location=LIBRARY,
        event_date=date(2026, 12, 20),
    )
    found = ItemInput(
        type="FOUND",
        title="Siyah kulaklık",
        main_category="elektronik",
        sub_category="kulaklik",
        color="siyah",
        location=LIBRARY,
        event_date=date(2026, 12, 20),
    )

    result = score_pair_v1(lost, found)
    assert result.decision == "IGNORE"
    assert result.total_score == 0.0
    assert result.breakdown["category"].reason.startswith("Ana kategori uyumsuz")


def test_missing_brand_normalizes_fairly_and_lowers_confidence() -> None:
    lost = ItemInput(
        type="LOST",
        title="Siyah kablosuz kulaklık",
        main_category="elektronik",
        sub_category="kulaklik",
        color="siyah",
        brand="JBL",
        location=LIBRARY,
        event_date=date(2026, 12, 20),
    )
    found = ItemInput(
        type="FOUND",
        title="Siyah kablosuz kulaklık bulundu",
        main_category="elektronik",
        sub_category="kulaklik",
        color="siyah",
        brand=None,
        location=LIBRARY,
        event_date=date(2026, 12, 20),
    )

    result = score_pair_v1(lost, found)
    assert result.percentage >= 75
    assert result.confidence_ratio < 1.0


def test_similar_color_and_neighboring_building() -> None:
    lost = ItemInput(
        type="LOST",
        title="Koyu gri termos",
        main_category="diger",
        sub_category="matara_termos",
        color="koyu_gri",
        location=LIBRARY,
        event_date=date(2026, 12, 20),
    )
    found = ItemInput(
        type="FOUND",
        title="Siyah termos bulundu",
        main_category="diger",
        sub_category="matara_termos",
        color="siyah",
        location=ENGINEERING,
        event_date=date(2026, 12, 21),
    )

    result = score_pair_v1(lost, found)
    assert result.breakdown["color"].score == 0.65
    assert result.breakdown["location"].score == 0.75
    assert result.decision in {"CANDIDATE", "NOTIFY"}


def test_api_endpoints() -> None:
    root_get = client.get("/")
    assert root_get.status_code == 200
    assert root_get.json()["docs"] == "/docs"
    assert client.head("/").status_code == 200

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert health.json()["matching_engine"] == "v1_rule"

    taxonomy = client.get("/api/v1/taxonomy")
    assert taxonomy.status_code == 200
    assert "elektronik" in taxonomy.json()["categories"]

    preview = client.post(
        "/api/v1/match/preview",
        json={
            "lost_item": {
                "type": "LOST",
                "title": "Siyah JBL kulaklık",
                "main_category": "elektronik",
                "sub_category": "kulaklik",
                "color": "siyah",
                "brand": "JBL",
                "location": {
                    "name": "Merkez Kütüphane",
                    "latitude": 41.0082,
                    "longitude": 28.9784,
                },
                "event_date": "2026-12-20",
            },
            "found_item": {
                "type": "FOUND",
                "title": "Kütüphanede siyah kablosuz kulaklık buldum",
                "main_category": "elektronik",
                "sub_category": "kulaklik",
                "color": "siyah",
                "location": {
                    "name": "Merkez Kütüphane",
                    "latitude": 41.0082,
                    "longitude": 28.9784,
                },
                "event_date": "2026-12-21",
            },
        },
    )
    assert preview.status_code == 200
    data = preview.json()
    assert data["percentage"] >= 75
    assert data["decision"] == "NOTIFY"


def test_supabase_client_unconfigured_returns_none() -> None:
    if not is_supabase_configured():
        assert get_supabase_client() is None
