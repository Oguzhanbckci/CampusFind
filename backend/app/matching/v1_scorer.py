import math

from rapidfuzz import fuzz

from app.schemas import FieldScoreDetail, ItemInput, LocationPoint, MatchResult
from app.core.taxonomy import (
    COLORS,
    get_color_similarity,
    infer_synonyms,
    normalize_code,
    normalize_turkish,
)

# V1 baz agirliklari (DESIGN.md ile birebir uyumlu)
# photo (0.10) V1'de devre disidir; mevcut alanlar dinamik olarak 1.0'a normalize edilir.
V1_BASE_WEIGHTS: dict[str, float] = {
    "category": 0.25,
    "color": 0.20,
    "location": 0.20,
    "brand_text": 0.15,
    "date": 0.10,
    "photo": 0.10,
}

ALGORITHM_VERSION_V1 = "v1_rule"


def haversine_distance_meters(loc_a: LocationPoint, loc_b: LocationPoint) -> float:
    """Calculate distance in meters between two WGS84 coordinates."""
    earth_radius_m = 6_371_000.0
    lat1 = math.radians(loc_a.latitude)
    lat2 = math.radians(loc_b.latitude)
    d_lat = math.radians(loc_b.latitude - loc_a.latitude)
    d_lon = math.radians(loc_b.longitude - loc_a.longitude)

    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin(d_lon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return earth_radius_m * c


def _combined_text(item: ItemInput) -> str:
    return " ".join(part for part in [item.title, item.description or "", item.brand or ""] if part)


def _score_category(lost: ItemInput, found: ItemInput) -> tuple[float, str, bool]:
    """Return (score, explanation, gate_passed)."""
    lost_main = normalize_code(lost.main_category)
    found_main = normalize_code(found.main_category)
    if not lost_main or not found_main or lost_main != found_main:
        return 0.0, f"Ana kategori uyumsuz ({lost.main_category} ↔ {found.main_category})", False

    lost_sub = normalize_code(lost.sub_category)
    found_sub = normalize_code(found.sub_category)
    if lost_sub and found_sub:
        if lost_sub == found_sub:
            return 1.0, f"Alt kategori tam eşleşti ({lost.sub_category})", True
        return 0.4, f"Sadece ana kategori aynı ({lost.main_category})", True

    return 0.7, f"Ana kategori eşleşti ({lost.main_category}), alt kategori eksik", True


def _score_color(lost: ItemInput, found: ItemInput) -> tuple[float | None, str]:
    sim = get_color_similarity(lost.color, found.color)
    if sim is None:
        return None, "Renk bilgisi eksik"
    lost_label = COLORS.get(normalize_code(lost.color), lost.color)
    found_label = COLORS.get(normalize_code(found.color), found.color)
    if sim == 1.0:
        return 1.0, f"Aynı renk ({lost_label})"
    if sim > 0.0:
        return sim, f"Yakın renk ({lost_label} ↔ {found_label})"
    return 0.0, f"Farklı renk ({lost_label} ↔ {found_label})"


def _score_location(lost: ItemInput, found: ItemInput) -> tuple[float | None, str]:
    if lost.location is None or found.location is None:
        return None, "Konum bilgisi eksik"

    same_name = normalize_turkish(lost.location.name) == normalize_turkish(found.location.name)
    distance = haversine_distance_meters(lost.location, found.location)

    if same_name or distance <= 30.0:
        return 1.0, f"Aynı bina / bölge ({lost.location.name}, ~{round(distance)} m)"
    if distance <= 150.0:
        return 0.75, f"Komşu bina ({round(distance)} m mesafe)"
    if distance <= 400.0:
        return 0.45, f"Yakın kampüs bölgesi ({round(distance)} m mesafe)"
    return 0.10, f"Uzak kampüs bölgesi ({round(distance)} m mesafe)"


def _score_brand_and_text(lost: ItemInput, found: ItemInput) -> tuple[float, str]:
    lost_text = normalize_turkish(_combined_text(lost))
    found_text = normalize_turkish(_combined_text(found))
    lost_inferred_brands, _ = infer_synonyms(lost_text)
    found_inferred_brands, _ = infer_synonyms(found_text)

    lost_brand = normalize_turkish(lost.brand)
    found_brand = normalize_turkish(found.brand)

    brand_score: float | None = None
    brand_reason = ""

    if lost_brand and found_brand:
        ratio = fuzz.ratio(lost_brand, found_brand) / 100.0
        brand_score = 1.0 if ratio >= 0.85 else (ratio if ratio >= 0.65 else 0.0)
        brand_reason = f"Marka benzerliği %{round(ratio * 100)}"
    elif lost_inferred_brands and found_inferred_brands:
        if lost_inferred_brands & found_inferred_brands:
            brand_score = 1.0
            common = ", ".join(sorted(lost_inferred_brands & found_inferred_brands))
            brand_reason = f"Eşanlamlı marka eşleşmesi ({common})"
        else:
            brand_score = 0.0
            brand_reason = "Farklı marka çıkarımı"

    text_sim = (
        fuzz.token_set_ratio(lost_text, found_text) / 100.0
        if lost_text and found_text
        else 0.0
    )

    if brand_score is not None:
        combined = 0.6 * brand_score + 0.4 * text_sim
        return round(combined, 4), f"{brand_reason}, metin %{round(text_sim * 100)}"

    # Bir tarafta marka yoksa sadece metin benzerligi kullanilir (cezalandirmadan)
    return round(text_sim, 4), f"Metin benzerliği %{round(text_sim * 100)} (marka eksik)"


def _score_date(lost: ItemInput, found: ItemInput) -> tuple[float, str]:
    delta_days = (found.event_date - lost.event_date).days
    if delta_days < -1:
        return 0.15, f"Bulunma tarihi kayıptan {abs(delta_days)} gün önce (tutarsız)"
    score = math.exp(-0.15 * abs(delta_days))
    if delta_days == 0:
        return 1.0, "Aynı gün"
    if delta_days > 0:
        return round(score, 4), f"{delta_days} gün sonra bulundu"
    return round(score, 4), "1 gün tolerans içinde"


def score_pair_v1(
    lost_item: ItemInput,
    found_item: ItemInput,
    notify_threshold: float = 0.75,
    candidate_threshold: float = 0.55,
) -> MatchResult:
    """Compute explainable V1 rule-based match score with dynamic normalization."""
    cat_score, cat_reason, gate_passed = _score_category(lost_item, found_item)
    if not gate_passed:
        return MatchResult(
            total_score=0.0,
            percentage=0,
            confidence_ratio=1.0,
            decision="IGNORE",
            algorithm_version=ALGORITHM_VERSION_V1,
            breakdown={
                "category": FieldScoreDetail(
                    score=0.0,
                    weight_used=V1_BASE_WEIGHTS["category"],
                    reason=cat_reason,
                )
            },
        )

    raw_scores: dict[str, tuple[float | None, str]] = {
        "category": (cat_score, cat_reason),
        "color": _score_color(lost_item, found_item),
        "location": _score_location(lost_item, found_item),
        "brand_text": _score_brand_and_text(lost_item, found_item),
        "date": _score_date(lost_item, found_item),
        "photo": (None, "V1 sürümünde görsel benzerlik pasif (V2'de CLIP eklenecek)"),
    }

    # Marka bilgisi iki tarafta da yoksa confidence_ratio bilgisinde hafifleme gostermek icin
    available_weight = sum(
        V1_BASE_WEIGHTS[key]
        for key, (val, _) in raw_scores.items()
        if val is not None
    )
    total_base_weight = sum(V1_BASE_WEIGHTS.values())

    weighted_sum = 0.0
    breakdown: dict[str, FieldScoreDetail] = {}
    for key, (val, reason) in raw_scores.items():
        if val is None:
            continue
        normalized_weight = V1_BASE_WEIGHTS[key] / available_weight
        weighted_sum += val * normalized_weight
        breakdown[key] = FieldScoreDetail(
            score=round(val, 4),
            weight_used=round(normalized_weight, 4),
            reason=reason,
        )

    total_score = round(min(max(weighted_sum, 0.0), 1.0), 4)
    percentage = int(round(total_score * 100))
    confidence_ratio = round(available_weight / total_base_weight, 4)

    # Marka iki taraftan birinde bossa guven oranina kucuk bir bilgi yansit
    if not (normalize_turkish(lost_item.brand) and normalize_turkish(found_item.brand)):
        confidence_ratio = round(max(0.0, confidence_ratio - 0.05), 4)

    if total_score >= notify_threshold:
        decision = "NOTIFY"
    elif total_score >= candidate_threshold:
        decision = "CANDIDATE"
    else:
        decision = "IGNORE"

    return MatchResult(
        total_score=total_score,
        percentage=percentage,
        confidence_ratio=confidence_ratio,
        decision=decision,
        algorithm_version=ALGORITHM_VERSION_V1,
        breakdown=breakdown,
    )
