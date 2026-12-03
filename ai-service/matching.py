"""Record linkage rules (SRS §10.1, phase 1) — the same rules as the Laravel fallback
(app/Services/DuplicateService.php), so both paths give the same scores.

normalize → per-field similarity → weighted score (fields missing on either side are
dropped and the remaining weights re-normalized) → reasons.
"""
from __future__ import annotations

import re
from typing import Optional

try:  # RapidFuzz is the SRS choice (§9.1); a pure-Python fallback keeps the service runnable without it.
    from rapidfuzz.distance import JaroWinkler as _JW

    def jaro_winkler(a: str, b: str) -> float:
        return float(_JW.similarity(a, b))
except ImportError:  # pragma: no cover
    def jaro_winkler(a: str, b: str) -> float:
        if not a or not b:
            return 0.0
        if a == b:
            return 1.0
        window = max(0, max(len(a), len(b)) // 2 - 1)
        m1, m2 = [False] * len(a), [False] * len(b)
        matches = 0
        for i, ch in enumerate(a):
            for j in range(max(0, i - window), min(len(b), i + window + 1)):
                if not m2[j] and b[j] == ch:
                    m1[i] = m2[j] = True
                    matches += 1
                    break
        if not matches:
            return 0.0
        t, k = 0, 0
        for i, ch in enumerate(a):
            if m1[i]:
                while not m2[k]:
                    k += 1
                if ch != b[k]:
                    t += 1
                k += 1
        jaro = (matches / len(a) + matches / len(b) + (matches - t / 2) / matches) / 3
        prefix = 0
        for x, y in zip(a[:4], b[:4]):
            if x != y:
                break
            prefix += 1
        return jaro + prefix * 0.1 * (1 - jaro)

WEIGHTS = {"nationalId": 0.35, "name": 0.25, "phone": 0.15, "birthDate": 0.10, "members": 0.10, "address": 0.05}

_TASHKEEL = re.compile("[ً-ٰٟـ]")
_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


def normalize(text: Optional[str]) -> str:
    """Same rules as App\\Support\\ArabicNormalizer (FR-08)."""
    if not text:
        return ""
    t = _TASHKEEL.sub("", text.lower())
    t = re.sub("[أإآٱ]", "ا", t)
    t = t.replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي").translate(_DIGITS)
    t = re.sub(r"\bعبد\s+ال", "عبدال", t)
    return re.sub(r"\s+", " ", t).strip()


def digits(text: Optional[str]) -> str:
    return re.sub(r"\D", "", normalize(text))


def normalize_phone(phone: Optional[str]) -> str:
    d = digits(phone)
    for cc in ("00970", "00972", "970", "972"):
        if d.startswith(cc) and len(d) > 9:
            return "0" + d[len(cc):]
    return d


def dice(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    ga = {a[i:i + 2] for i in range(len(a) - 1)}
    gb = {b[i:i + 2] for i in range(len(b) - 1)}
    if not ga or not gb:
        return 0.0
    return 2 * len(ga & gb) / (len(ga) + len(gb))


def name_similarity(a: str, b: str) -> float:
    return max(jaro_winkler(a, b), dice(a, b))


def id_similarity(a: str, b: str) -> float:
    """1 exact; 0.8 for one or two wrong digits (covers a swapped pair); else 0."""
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    if len(a) != len(b):
        return 0.0
    return 0.8 if sum(x != y for x, y in zip(a, b)) <= 2 else 0.0


def _reason(field: str, s: float) -> str:
    return {
        "nationalId": "رقم الهوية متطابق" if s >= 1 else "هوية بفارق رقم أو رقمين",
        "name": f"اسم متشابه {round(s * 100)}%",
        "phone": "نفس رقم الهاتف" if s >= 1 else "آخر 6 أرقام من الهاتف متطابقة",
        "birthDate": "نفس تاريخ الميلاد",
        "members": "عدد أفراد الأسرة متطابق" if s >= 1 else "عدد أفراد الأسرة متقارب",
        "address": "عنوان متشابه",
    }[field]


def compare(a: dict, b: dict) -> dict:
    sims: dict[str, float] = {}
    ia, ib = digits(a.get("national_id")), digits(b.get("national_id"))
    if ia and ib:
        sims["nationalId"] = id_similarity(ia, ib)
    sims["name"] = name_similarity(normalize(a.get("head_name")), normalize(b.get("head_name")))
    pa, pb = normalize_phone(a.get("phone")), normalize_phone(b.get("phone"))
    if pa and pb:
        sims["phone"] = 1.0 if pa == pb else (0.6 if pa[-6:] == pb[-6:] else 0.0)
    if a.get("birth_date") and b.get("birth_date"):
        sims["birthDate"] = 1.0 if str(a["birth_date"])[:10] == str(b["birth_date"])[:10] else 0.0
    if a.get("members_count") and b.get("members_count") is not None:
        diff = abs(int(a["members_count"]) - int(b["members_count"]))
        sims["members"] = 1.0 if diff == 0 else (0.5 if diff == 1 else 0.0)
    if a.get("address") and b.get("address"):
        sims["address"] = dice(normalize(a["address"]), normalize(b["address"]))

    total = sum(WEIGHTS[k] for k in sims)
    score, reasons = 0.0, []
    for field, s in sims.items():
        points = WEIGHTS[field] / total * s * 100
        score += points
        if s >= 0.5 and points >= 1:
            reasons.append({"label": _reason(field, s), "weight": round(points)})
    reasons.sort(key=lambda r: -r["weight"])
    return {"score": round(score), "reasons": reasons}
