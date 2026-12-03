"""pytest: the Python rules must agree with the PHP rules (same inputs → same scores)."""
from fastapi.testclient import TestClient

from main import app
from matching import compare, id_similarity, normalize

client = TestClient(app)


def test_normalize_matches_php_rules():
    assert normalize("أحمد") == normalize("احمد")
    assert normalize("فاطمة") == normalize("فاطمه")
    assert normalize("عبد الله") == normalize("عبدالله")
    assert normalize("مُحَمَّد") == "محمد"
    assert normalize("٠٥٩٩") == "0599"


def test_id_similarity():
    assert id_similarity("412345678", "412345678") == 1.0
    assert id_similarity("412345678", "412354678") == 0.8   # swapped pair
    assert id_similarity("412345678", "498765432") == 0.0


def test_spelling_variant_with_same_phone_is_a_duplicate():
    a = {"head_name": "أحمد محمد النجار", "phone": "0599112340", "members_count": 6, "address": "شارع الوحدة — غزة"}
    b = {"head_name": "احمد محمد النجار", "phone": "+970 599 112 340", "members_count": 6, "address": "شارع الوحدة — غزة"}
    r = compare(a, b)
    assert r["score"] >= 90
    assert any("هاتف" in x["label"] for x in r["reasons"])


def test_different_people_score_low():
    a = {"head_name": "أحمد محمد النجار", "national_id": "412345678"}
    b = {"head_name": "ليان خليل الشوا", "national_id": "498765432"}
    assert compare(a, b)["score"] < 55


def test_match_endpoint_sorts_pairs():
    body = {
        "record": {"head_name": "سمية عادل الاغا", "phone": "0581136444"},
        "candidates": [
            {"id": "H-1", "head_name": "ليان خليل الشوا", "phone": "0590000000"},
            {"id": "H-2", "head_name": "سمية عادل الأغا", "phone": "0581136444"},
        ],
    }
    r = client.post("/match", json=body).json()
    assert [p["id"] for p in r["pairs"]] == ["H-2", "H-1"]
    assert r["pairs"][0]["score"] >= 90


def test_ocr_is_phase_two():
    assert client.post("/ocr").status_code == 501
