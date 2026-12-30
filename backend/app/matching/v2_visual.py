"""V2 Gorsel Benzerlik Modulu (Faz 4 — OpenCLIP ViT-B-32).

Yerel Windows ortaminda agir PyTorch bagimliliklarini zorunlu kilmamak icin
`open_clip` ve `torch` yalnizca kuruluysa lazy-load edilir.
Hugging Face Spaces veya GPU ortaminda `requirements-v2-ai.txt` kuruldugunda
gercek Foto<->Foto ve Foto<->Metin 512-boyutlu embedding uretimi otomatik devreye girer.
"""

from io import BytesIO
import json
import math
from typing import Any, Sequence

from PIL import Image

from app.core.config import get_settings


def cosine_similarity(vec_a: Sequence[float], vec_b: Sequence[float]) -> float:
    """Compute cosine similarity between two embedding vectors, mapped to [0, 1]."""
    if len(vec_a) != len(vec_b) or not vec_a:
        raise ValueError("Embedding vektörleri boş olmamalı ve aynı uzunlukta olmalıdır.")

    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0

    raw = dot / (norm_a * norm_b)
    return max(0.0, min(1.0, (raw + 1.0) / 2.0))


def parse_pgvector(raw: Any) -> list[float] | None:
    """Parse a pgvector column value returned as list/tuple or JSON string '[0.1, ...]'."""
    if raw is None:
        return None
    if isinstance(raw, (list, tuple)):
        if not raw:
            return None
        try:
            return [float(x) for x in raw]
        except (TypeError, ValueError):
            return None
    if isinstance(raw, str):
        text = raw.strip()
        if not text or not text.startswith("["):
            return None
        try:
            parsed = json.loads(text)
            if isinstance(parsed, list) and parsed:
                return [float(x) for x in parsed]
        except (json.JSONDecodeError, TypeError, ValueError):
            return None
    return None


class VisualMatcher:
    """Lazy-loaded OpenCLIP ViT-B-32 wrapper for image-to-image and image-to-text scoring."""

    def __init__(
        self,
        model_name: str = "ViT-B-32",
        pretrained: str = "laion2b_s34b_b79k",
    ) -> None:
        self.model_name = model_name
        self.pretrained = pretrained
        self._model = None
        self._preprocess = None
        self._tokenizer = None
        self._torch = None
        self.is_loaded = False

    @staticmethod
    def is_available() -> bool:
        """Return True only if torch and open_clip_torch are installed."""
        try:
            import open_clip  # noqa: F401
            import torch  # noqa: F401

            return True
        except ImportError:
            return False

    def _ensure_loaded(self) -> None:
        if self.is_loaded:
            return
        if not self.is_available():
            raise RuntimeError(
                "OpenCLIP bağımlılıkları kurulu değil. "
                "Etkinleştirmek için backend/requirements-v2-ai.txt paketlerini yükleyin."
            )
        import open_clip
        import torch

        model, _, preprocess = open_clip.create_model_and_transforms(
            self.model_name,
            pretrained=self.pretrained,
        )
        model.eval()
        self._model = model
        self._preprocess = preprocess
        self._tokenizer = open_clip.get_tokenizer(self.model_name)
        self._torch = torch
        self.is_loaded = True

    def encode_image_bytes(self, image_bytes: bytes) -> list[float]:
        """Encode raw image bytes into a normalized 512-dim CLIP embedding."""
        self._ensure_loaded()
        assert self._model is not None and self._preprocess is not None and self._torch is not None
        with Image.open(BytesIO(image_bytes)) as img:
            rgb = img.convert("RGB")
            tensor = self._preprocess(rgb).unsqueeze(0)
        with self._torch.no_grad():
            features = self._model.encode_image(tensor)
            features /= features.norm(dim=-1, keepdim=True)
        return [float(x) for x in features[0].tolist()]

    def encode_text(self, text: str) -> list[float]:
        """Encode text into a normalized 512-dim CLIP embedding."""
        self._ensure_loaded()
        assert self._model is not None and self._tokenizer is not None and self._torch is not None
        tokens = self._tokenizer([text])
        with self._torch.no_grad():
            features = self._model.encode_text(tokens)
            features /= features.norm(dim=-1, keepdim=True)
        return [float(x) for x in features[0].tolist()]


_DEFAULT_MATCHER: VisualMatcher | None = None


def get_visual_matcher() -> VisualMatcher:
    """Return process-wide lazy singleton VisualMatcher instance."""
    global _DEFAULT_MATCHER
    if _DEFAULT_MATCHER is None:
        _DEFAULT_MATCHER = VisualMatcher()
    return _DEFAULT_MATCHER


def try_encode_image_bytes(image_bytes: bytes) -> list[float] | None:
    """Safely encode image bytes with CLIP only when ENABLE_CLIP_RUNTIME=true and installed."""
    if not get_settings().enable_clip_runtime or not VisualMatcher.is_available():
        return None
    try:
        return get_visual_matcher().encode_image_bytes(image_bytes)
    except Exception:
        return None


def try_encode_text(text: str) -> list[float] | None:
    """Safely encode text with CLIP only when ENABLE_CLIP_RUNTIME=true and installed."""
    cleaned = (text or "").strip()
    if not cleaned or not get_settings().enable_clip_runtime or not VisualMatcher.is_available():
        return None
    try:
        return get_visual_matcher().encode_text(cleaned)
    except Exception:
        return None
