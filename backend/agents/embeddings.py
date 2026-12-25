from __future__ import annotations

import hashlib
import math
import re

from backend.config import settings

TOKEN_RE = re.compile(r"[а-яёa-z0-9]+", re.IGNORECASE)


def compute_text_embedding(text: str, dim: int = settings.embedding_dim) -> list[float]:
    """Детерминированный легковесный 384-мерный семантический n-gram вектор для pgvector.

    Работает полностью оффлайн без тяжёлых весов, сохраняет косинусное сходство
    для русского и английского языков (слова + символьные триграммы).
    При подключении внешнего Embedding API легко заменяется в этой точке.
    """
    vec = [0.0] * dim
    normalized = text.lower().strip()
    if not normalized:
        return vec

    tokens = TOKEN_RE.findall(normalized)
    features: list[tuple[str, float]] = []

    for tok in tokens:
        features.append((f"w:{tok}", 1.5))
        if len(tok) >= 4:
            # Стем-префикс для устойчивости к русским падежам и окончаниям
            features.append((f"s:{tok[:4]}", 1.2))
            for i in range(len(tok) - 2):
                features.append((f"g:{tok[i : i + 3]}", 0.5))

    for i in range(len(tokens) - 1):
        features.append((f"b:{tokens[i]}_{tokens[i + 1]}", 1.0))

    for feat, weight in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        idx = int.from_bytes(digest[:4], "big") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign * weight

    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [round(v / norm, 6) for v in vec]
    return vec


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)
