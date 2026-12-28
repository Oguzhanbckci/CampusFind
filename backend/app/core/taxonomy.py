import re
from typing import Any

# Ana kategori -> alt kategori taksonomisi (kodlar ASCII, etiketler Turkce)
CATEGORY_TAXONOMY: dict[str, dict[str, Any]] = {
    "elektronik": {
        "label": "Elektronik",
        "subcategories": {
            "kulaklik": "Kulaklık",
            "telefon": "Telefon",
            "sarj_aleti": "Şarj Aleti / Kablo",
            "laptop": "Dizüstü Bilgisayar",
            "powerbank": "Powerbank",
            "akilli_saat": "Akıllı Saat / Bileklik",
        },
    },
    "kisisel": {
        "label": "Kişisel Eşya",
        "subcategories": {
            "cuzdan": "Cüzdan / Kartlık",
            "anahtar": "Anahtar / Anahtarlık",
            "gozluk": "Gözlük / Güneş Gözlüğü",
            "kimlik_kart": "Kimlik / Öğrenci Kartı",
            "saat": "Kol Saati",
        },
    },
    "canta_giyim": {
        "label": "Çanta & Giyim",
        "subcategories": {
            "sirt_cantasi": "Sırt Çantası / Çanta",
            "mont": "Mont / Ceket / Hırka",
            "semsiye": "Şemsiye",
            "sapka": "Şapka / Bere / Atkı",
        },
    },
    "egitim": {
        "label": "Eğitim Materyali",
        "subcategories": {
            "defter_kitap": "Defter / Kitap",
            "kalemlik": "Kalemlik / Kırtasiye",
            "hesap_makinesi": "Hesap Makinesi",
        },
    },
    "diger": {
        "label": "Diğer",
        "subcategories": {
            "matara_termos": "Matara / Termos",
            "diger": "Diğer Eşya",
        },
    },
}

COLORS: dict[str, str] = {
    "siyah": "Siyah",
    "beyaz": "Beyaz",
    "koyu_gri": "Koyu Gri",
    "gri": "Gri",
    "gumus": "Gümüş",
    "lacivert": "Lacivert",
    "mavi": "Mavi",
    "turkuaz": "Turkuaz",
    "yesil": "Yeşil",
    "sari": "Sarı",
    "turuncu": "Turuncu",
    "kirmizi": "Kırmızı",
    "bordo": "Bordo",
    "pembe": "Pembe",
    "mor": "Mor",
    "bej": "Bej",
    "kahverengi": "Kahverengi",
    "altin": "Altın",
}

_RAW_SIMILAR_COLOR_PAIRS: dict[tuple[str, str], float] = {
    ("siyah", "koyu_gri"): 0.65,
    ("koyu_gri", "gri"): 0.75,
    ("gri", "gumus"): 0.80,
    ("lacivert", "mavi"): 0.80,
    ("lacivert", "siyah"): 0.55,
    ("mavi", "turkuaz"): 0.70,
    ("bej", "kahverengi"): 0.65,
    ("bej", "beyaz"): 0.60,
    ("pembe", "kirmizi"): 0.55,
    ("bordo", "kirmizi"): 0.75,
    ("bordo", "mor"): 0.60,
    ("altin", "sari"): 0.70,
}

SIMILAR_COLOR_PAIRS: dict[tuple[str, str], float] = {}
for (c1, c2), score in _RAW_SIMILAR_COLOR_PAIRS.items():
    SIMILAR_COLOR_PAIRS[(c1, c2)] = score
    SIMILAR_COLOR_PAIRS[(c2, c1)] = score

BRAND_SYNONYMS: dict[str, dict[str, str]] = {
    "airpods": {"brand": "apple", "main_category": "elektronik", "sub_category": "kulaklik"},
    "airpod": {"brand": "apple", "main_category": "elektronik", "sub_category": "kulaklik"},
    "iphone": {"brand": "apple", "main_category": "elektronik", "sub_category": "telefon"},
    "macbook": {"brand": "apple", "main_category": "elektronik", "sub_category": "laptop"},
    "apple watch": {"brand": "apple", "main_category": "elektronik", "sub_category": "akilli_saat"},
    "galaxy buds": {"brand": "samsung", "main_category": "elektronik", "sub_category": "kulaklik"},
    "buds": {"brand": "samsung", "main_category": "elektronik", "sub_category": "kulaklik"},
    "stanley": {"brand": "stanley", "main_category": "diger", "sub_category": "matara_termos"},
    "jbl": {"brand": "jbl", "main_category": "elektronik", "sub_category": "kulaklik"},
    "xiaomi": {"brand": "xiaomi", "main_category": "elektronik", "sub_category": ""},
    "redmi": {"brand": "xiaomi", "main_category": "elektronik", "sub_category": ""},
}

_TURKISH_CHAR_MAP = str.maketrans(
    {
        "İ": "i",
        "I": "i",
        "ı": "i",
        "Ş": "s",
        "ş": "s",
        "Ğ": "g",
        "ğ": "g",
        "Ü": "u",
        "ü": "u",
        "Ö": "o",
        "ö": "o",
        "Ç": "c",
        "ç": "c",
    }
)


def normalize_turkish(text: str | None) -> str:
    """Normalize Turkish text to lowercase ASCII tokens for reliable matching."""
    if not text:
        return ""
    normalized = text.translate(_TURKISH_CHAR_MAP).lower()
    normalized = re.sub(r"[^a-z0-9\s_]", " ", normalized)
    return re.sub(r"\s+", " ", normalized).strip()


def normalize_code(value: str | None) -> str:
    """Normalize category/color keys (spaces/hyphens -> underscores)."""
    return normalize_turkish(value).replace(" ", "_")


def get_color_similarity(color_a: str | None, color_b: str | None) -> float | None:
    """Return similarity score in [0, 1], or None if either color is missing."""
    norm_a = normalize_code(color_a)
    norm_b = normalize_code(color_b)
    if not norm_a or not norm_b:
        return None
    if norm_a == norm_b:
        return 1.0
    return SIMILAR_COLOR_PAIRS.get((norm_a, norm_b), 0.0)


def infer_synonyms(text: str) -> tuple[set[str], set[str]]:
    """Extract inferred brand names and subcategories from normalized text."""
    norm = normalize_turkish(text)
    inferred_brands: set[str] = set()
    inferred_subcategories: set[str] = set()
    for keyword, meta in BRAND_SYNONYMS.items():
        if re.search(rf"\b{re.escape(keyword)}\b", norm):
            if meta.get("brand"):
                inferred_brands.add(meta["brand"])
            if meta.get("sub_category"):
                inferred_subcategories.add(meta["sub_category"])
    return inferred_brands, inferred_subcategories


def get_taxonomy_payload() -> dict[str, Any]:
    """Return taxonomy dictionary for mobile clients."""
    return {
        "categories": CATEGORY_TAXONOMY,
        "colors": COLORS,
    }
