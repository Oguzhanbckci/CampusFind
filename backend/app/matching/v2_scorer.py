"""V2 Hibrit Eslestirme Motoru (Kural Tabanli + CLIP Gorsel/Metin Embedding).

Foto<->Foto ve Foto<->Metin benzerliklerini V1 agirlikli kural motoruyla
dinamik normalizasyon koruyarak birlestirir.
"""

from typing import Sequence

from app.matching.v1_scorer import (
    _score_brand_and_text,
    _score_category,
    _score_color,
    _score_date,
    _score_location,
)
from app.matching.v2_visual import cosine_similarity
from app.schemas import FieldScoreDetail, ItemInput, MatchResult

ALGORITHM_VERSION_V2 = "v2_hybrid_clip"

V2_BASE_WEIGHTS: dict[str, float] = {
    "category": 0.20,
    "color": 0.15,
    "location": 0.15,
    "brand_text": 0.15,
    "date": 0.10,
    "photo": 0.25,
}


def _score_visual_component(
    lost_image_embedding: Sequence[float] | None,
    found_image_embedding: Sequence[float] | None,
    lost_text_embedding: Sequence[float] | None,
    found_text_embedding: Sequence[float] | None,
) -> tuple[float | None, str]:
    """Return photo/CLIP similarity score using Foto<->Foto or Foto<->Metin fallback."""
    if lost_image_embedding and found_image_embedding:
        sim = cosine_similarity(lost_image_embedding, found_image_embedding)
        return round(sim, 4), f"CLIP Foto↔Foto kosinüs benzerliği %{round(sim * 100)}"

    cross_scores: list[float] = []
    if lost_image_embedding and found_text_embedding:
        cross_scores.append(cosine_similarity(lost_image_embedding, found_text_embedding))
    if found_image_embedding and lost_text_embedding:
        cross_scores.append(cosine_similarity(found_image_embedding, lost_text_embedding))

    if cross_scores:
        best_cross = max(cross_scores)
        return round(best_cross, 4), f"CLIP Foto↔Metin çapraz benzerliği %{round(best_cross * 100)}"

    return None, "Görsel/CLIP embedding sağlanmadı (kural tabanlı ağırlıklar normalize edildi)"


def score_pair_v2_hybrid(
    lost_item: ItemInput,
    found_item: ItemInput,
    *,
    lost_image_embedding: Sequence[float] | None = None,
    found_image_embedding: Sequence[float] | None = None,
    lost_text_embedding: Sequence[float] | None = None,
    found_text_embedding: Sequence[float] | None = None,
    notify_threshold: float = 0.75,
    candidate_threshold: float = 0.55,
) -> MatchResult:
    """Compute explainable V2 hybrid match score combining rules and CLIP embeddings."""
    cat_score, cat_reason, gate_passed = _score_category(lost_item, found_item)
    if not gate_passed:
        return MatchResult(
            total_score=0.0,
            percentage=0,
            confidence_ratio=1.0,
            decision="IGNORE",
            algorithm_version=ALGORITHM_VERSION_V2,
            breakdown={
                "category": FieldScoreDetail(
                    score=0.0,
                    weight_used=V2_BASE_WEIGHTS["category"],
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
        "photo": _score_visual_component(
            lost_image_embedding,
            found_image_embedding,
            lost_text_embedding,
            found_text_embedding,
        ),
    }

    available_weight = sum(
        V2_BASE_WEIGHTS[key]
        for key, (val, _) in raw_scores.items()
        if val is not None
    )
    total_base_weight = sum(V2_BASE_WEIGHTS.values())

    weighted_sum = 0.0
    breakdown: dict[str, FieldScoreDetail] = {}
    for key, (val, reason) in raw_scores.items():
        if val is None:
            continue
        normalized_weight = V2_BASE_WEIGHTS[key] / available_weight
        weighted_sum += val * normalized_weight
        breakdown[key] = FieldScoreDetail(
            score=round(val, 4),
            weight_used=round(normalized_weight, 4),
            reason=reason,
        )

    total_score = round(min(max(weighted_sum, 0.0), 1.0), 4)
    percentage = int(round(total_score * 100))
    confidence_ratio = round(available_weight / total_base_weight, 4)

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
        algorithm_version=ALGORITHM_VERSION_V2,
        breakdown=breakdown,
    )
