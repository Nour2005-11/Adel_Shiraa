"""ADL internal AI service (SRS §7, §10.5) — FastAPI.

Never exposed to the internet: Laravel calls it on 127.0.0.1 with the shared key
(header X-ADL-Key = ADL_AI_KEY). If the service is down, Laravel falls back to the
same rules in PHP, so registration never stops.

Endpoints
  GET  /health
  POST /match          new record + candidates → scored pairs with reasons   (phase 1, in use)
  POST /classify-need  household → need category + confidence + explanation  (phase 2, advisory)
  POST /ocr            image → extracted fields                               (phase 2, feasibility test)
"""
from __future__ import annotations

import os
import secrets
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from matching import compare

VERSION = "1.0.0"
API_KEY = os.environ.get("ADL_AI_KEY", "")

app = FastAPI(title="ADL AI service", version=VERSION, docs_url="/docs", redoc_url=None)


def require_key(x_adl_key: Optional[str] = Header(default=None)) -> None:
    if API_KEY and not (x_adl_key and secrets.compare_digest(x_adl_key, API_KEY)):
        raise HTTPException(status_code=401, detail="invalid service key")


class Person(BaseModel):
    head_name: str = ""
    national_id: Optional[str] = None
    phone: Optional[str] = None
    birth_date: Optional[str] = None
    members_count: Optional[int] = None
    address: Optional[str] = None
    region_id: Optional[str] = None


class Candidate(Person):
    id: str


class MatchRequest(BaseModel):
    record: Person
    candidates: list[Candidate] = Field(default_factory=list, max_length=5000)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "version": VERSION, "model": "rules-v1 (SRS §10.1 phase 1)", "keyRequired": bool(API_KEY)}


@app.post("/match", dependencies=[Depends(require_key)])
def match(req: MatchRequest) -> dict:
    record = req.record.model_dump()
    pairs = [{"id": c.id, **compare(record, c.model_dump())} for c in req.candidates]
    pairs.sort(key=lambda p: -p["score"])
    return {"model": "rules-v1", "pairs": pairs}


class NeedRequest(BaseModel):
    household: dict


@app.post("/classify-need", dependencies=[Depends(require_key)])
def classify_need(req: NeedRequest) -> dict:
    """Phase 2 baseline: a transparent linear rule set until enough human field assessments exist
    to train a model (SRS §10.2). It never uses gender or region as inputs, and the result is advisory."""
    h = req.household
    members = max(1, int(h.get("members_count") or 1))
    signals = {
        "food": 0.4 * (1 if (h.get("income") or 0) <= 0 else 0) + 0.3 * min(members / 10, 1) + 0.3 * min((h.get("children") or 0) / 3, 1),
        "health": 0.6 * min(((h.get("chronic") or 0) + (h.get("disabled") or 0)) / 2, 1) + 0.4 * min((h.get("elderly") or 0) / 2, 1),
        "shelter": {"tent": 1.0, "displaced_host": 0.6, "rented_damaged": 0.5}.get(h.get("housing"), 0.0),
        "cash": 1.0 if (h.get("income") or 0) <= 0 else max(0.0, 1 - (h.get("income") or 0) / 2000),
    }
    category = max(signals, key=signals.get)
    total = sum(signals.values()) or 1
    return {
        "model": "rules-baseline-v1",
        "category": category,
        "confidence": round(signals[category] / total, 2),
        "explanation": {k: round(v, 2) for k, v in sorted(signals.items(), key=lambda kv: -kv[1])},
        "advisory": True,
    }


@app.post("/ocr", dependencies=[Depends(require_key)])
def ocr() -> dict:
    # SRS §3 / §10.3: OCR is not part of the MVP (feasibility test only, phase 2).
    raise HTTPException(status_code=501, detail="OCR is planned for phase 2 (SRS §10.3).")
