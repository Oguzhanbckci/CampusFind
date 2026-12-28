"""V2 Gorsel Benzerlik Modulu Iskeleti (Faz 4 - Hafta 8).

Bu dosya CLIP (clip-ViT-B-32) veya MobileNetV3 tabanli gorsel embedding
uretimini ve kosinus benzerligini mevcut V1 skorlama motoruna moduler
olarak baglamak icin hazirlanmistir.
"""

import math
from typing import Sequence


def cosine_similarity(vec_a: Sequence[float], vec_b: Sequence[float]) -> float:
    """Compute cosine similarity between two embedding vectors, clamped to [0, 1]."""
    if len(vec_a) != len(vec_b) or not vec_a:
        raise ValueError("Embedding vektörleri boş olmamalı ve aynı uzunlukta olmalıdır.")

    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0

    raw = dot / (norm_a * norm_b)
    return max(0.0, min(1.0, (raw + 1.0) / 2.0))


class VisualMatcher:
    """Placeholder interface for V2 CLIP image-to-image and image-to-text scoring."""

    def __init__(self, model_name: str = "ViT-B-32") -> None:
        self.model_name = model_name
        self.is_loaded = False

    def encode_image(self, image_url_or_path: str) -> list[float]:
        raise NotImplementedError(
            "V2 görsel benzerlik modülü (CLIP) Faz 4 / Hafta 8'de etkinleştirilecektir."
        )

    def encode_text(self, text: str) -> list[float]:
        raise NotImplementedError(
            "V2 foto-metin eşleştirme modülü (CLIP) Faz 4 / Hafta 8'de etkinleştirilecektir."
        )
