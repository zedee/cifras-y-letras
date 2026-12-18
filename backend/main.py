import json
import os

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel
from typing import List
import random
import sqlite3
from datetime import datetime, timezone

# Import our engines
from backend.engine.numbers import NumberEngine
from backend.engine.letters import LetterEngine
from backend.engine.scoring import ScoreManager, APPROX_TOLERANCE

app = FastAPI(title="Cifras y Letras API")

# Where the browser should reach the API. Configurable via the API_BASE env
# var (see .env.example); defaults to local dev. Served to the frontend as a
# tiny JS file so deploys never require editing source.
API_BASE = (os.getenv("API_BASE") or "http://localhost:8000").strip()

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize engines
num_engine = NumberEngine()
let_engine = LetterEngine()
game_state = {
    "score_manager": ScoreManager(),
    "current_round": 0,
    "active_data": {}
}

# --- API ENDPOINTS ---

@app.get("/api-config.js", include_in_schema=False)
def api_config_js():
    """Serves the API base URL as JS (classic script, runs before ES modules)."""
    return Response(
        content=f"window.CYL_API_BASE = {json.dumps(API_BASE)};",
        media_type="application/javascript",
    )


@app.get("/")
def read_root():
    # This serves the index.html file
    return FileResponse("frontend/index.html")

@app.get("/score")
def get_score():
    return game_state["score_manager"].get_current_scores()

@app.get("/start-numbers")
def start_numbers():
    numbers = num_engine.generate_numbers()
    target = random.randint(101, 999)
    # Structured steps (expr + intermediate result) power the end-of-round
    # "how to reach the target" overlay; best_path kept for legacy clients.
    best_val, steps = num_engine.solve_with_steps(numbers, target)
    return {
        "numbers": numbers,
        "target": target,
        "best_val": best_val,
        "best_path": [num_engine.legacy_step_string(s) for s in steps],
        "steps": steps,
        "solvable_exact": best_val == target
    }

@app.get("/start-letters")
def start_letters(vowel_count: int = 3):
    letters = let_engine.generate_letters(vowel_count)
    return {
        "letters": letters
    }

# --- FREE MODE ("Modo Libre") -------------------------------------------------
# User-chosen numbers/target and consonants instead of random generation.
# Same response shape as the random endpoints, flagged with "custom": true.

FREE_NUMBER_POOL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 25, 50, 75, 100]
FREE_VOWEL_OPTIONS = ["A", "E", "I", "O", "U"]


def _is_int(value) -> bool:
    """True for real ints only (bools are rejected: isinstance(True, int))."""
    return isinstance(value, int) and not isinstance(value, bool)


@app.post("/free-start-numbers")
def free_start_numbers(data: dict):
    numbers = data.get("numbers")
    target = data.get("target")

    if not isinstance(numbers, list) or len(numbers) != 6:
        raise HTTPException(status_code=422, detail="Selecciona exactamente 6 números.")
    for n in numbers:
        if not _is_int(n) or n not in FREE_NUMBER_POOL:
            raise HTTPException(
                status_code=422,
                detail=f"Número no permitido: {n}. Usa solo los de la paleta del Modo Libre."
            )
    if not _is_int(target) or not (1 <= target <= 999):
        raise HTTPException(status_code=422, detail="El objetivo debe ser un entero entre 1 y 999.")

    best_val, steps = num_engine.solve_with_steps(numbers, target)
    return {
        "numbers": numbers,
        "target": target,
        "best_val": best_val,
        "best_path": [num_engine.legacy_step_string(s) for s in steps],
        "steps": steps,
        "solvable_exact": best_val == target,
        "custom": True
    }


@app.post("/free-start-letters")
def free_start_letters(data: dict):
    """Start a custom letter round.

    Two modes share this endpoint:
      * explicit `vowels` (string/list, e.g. "AEIO"): the user chose every
        vowel — validated for totals instead of counts;
      * legacy `vowel_count` (3–6): weighted random vowels fill the rest.
    """
    # --- Free-form path: one input string of 5–10 letters, any mix. ---
    letter_set = data.get("letters")
    if letter_set is not None:
        if isinstance(letter_set, str):
            lchars = [c.upper() for c in letter_set if not c.isspace()]
        elif isinstance(letter_set, list):
            lchars = [str(c).upper() for c in letter_set]
        else:
            raise HTTPException(status_code=422, detail="Las letras no son válidas.")
        bad_l = sorted({c for c in lchars if not (("A" <= c <= "Z") or c == "Ñ")})
        if bad_l:
            raise HTTPException(
                status_code=422,
                detail=f"Carácter no permitido: {' '.join(bad_l)}. Solo letras (A-Z y Ñ)."
            )
        n_vowels = sum(1 for c in lchars if c in "AEIOU")
        if not (3 <= n_vowels <= 6):
            raise HTTPException(status_code=422, detail=f"Usa entre 3 y 6 vocales (tienes {n_vowels}).")
        if not (5 <= len(lchars) <= 10):
            raise HTTPException(status_code=422, detail="Las letras deben ser entre 5 y 10.")
        random.shuffle(lchars)
        return {"letters": lchars, "custom": True}

    consonants = data.get("consonants", "")
    vowel_count = data.get("vowel_count")
    user_vowels = data.get("vowels")

    if isinstance(consonants, list):
        chars = [str(c) for c in consonants]
    elif isinstance(consonants, str):
        chars = [c.upper() for c in consonants if not c.isspace()]
    else:
        raise HTTPException(status_code=422, detail="Las consonantes no son válidas.")

    # Reject non-letters AND any vowel slipped into the consonant list.
    bad = sorted({c for c in chars
                  if not (("A" <= c <= "Z") or c == "Ñ") or c in FREE_VOWEL_OPTIONS})
    if bad:
        raise HTTPException(
            status_code=422,
            detail=f"Carácter no permitido: {' '.join(bad)}. Solo letras (A-Z y Ñ), sin vocales."
        )

    if user_vowels is not None:
        # --- User-chosen vowels path (total-based validation) ---
        if isinstance(user_vowels, str):
            vchars = [c.upper() for c in user_vowels if not c.isspace()]
        elif isinstance(user_vowels, list):
            vchars = [str(c).upper() for c in user_vowels]
        else:
            raise HTTPException(status_code=422, detail="Las vocales no son válidas.")
        bad_v = sorted({c for c in vchars if c not in FREE_VOWEL_OPTIONS})
        if bad_v:
            raise HTTPException(
                status_code=422,
                detail=f"Carácter no permitido en vocales: {' '.join(bad_v)}. Solo A, E, I, O, U."
            )
        total = len(chars) + len(vchars)
        if total > 10:
            raise HTTPException(status_code=422, detail=f"Máximo 10 letras en total (llevas {total}).")
        if len(chars) < 2 or len(vchars) < 1:
            raise HTTPException(status_code=422, detail="Necesitas al menos 2 consonantes y 1 vocal.")
        letters = chars + vchars
        random.shuffle(letters)
        return {"letters": letters, "custom": True}

    if vowel_count not in (3, 4, 5, 6):
        raise HTTPException(status_code=422, detail="Elige entre 3 y 6 vocales.")

    needed = 10 - vowel_count
    if len(chars) != needed:
        raise HTTPException(
            status_code=422,
            detail=f"Necesitas exactamente {needed} consonantes para {vowel_count} vocales (escribiste {len(chars)})."
        )

    selected_vowels = let_engine.pick_vowels(vowel_count)
    letters = chars + selected_vowels
    random.shuffle(letters)
    return {"letters": letters, "custom": True}

# --- Optional analytics: "Guardar secuencias" -------------------------------------
# Users opt in via the header toggle; every submitted answer is stored as JSON so it
# can be exported for later analysis. Kept in its own DB file, separate from the dictionary.
SEQUENCES_DB = os.path.join("data", "sequences.db")


def _sequences_conn():
    conn = sqlite3.connect(SEQUENCES_DB)
    # Single-statement schema creation keeps this helper dependency-free and safe to call per request.
    conn.execute("CREATE TABLE IF NOT EXISTS stored_sequences (id INTEGER PRIMARY KEY AUTOINCREMENT, "
                 "created_at TEXT NOT NULL, mode TEXT, round_type TEXT, payload_json TEXT NOT NULL)")
    return conn


@app.post("/store-sequence")
def store_sequence(payload: dict):
    """Store one submitted answer (opt-in). Payload is kept verbatim as JSON."""
    round_type = payload.get("round_type", "")
    if round_type not in ("numbers", "letters"):
        raise HTTPException(status_code=422, detail="round_type debe ser 'numbers' o 'letters'.")
    conn = _sequences_conn()
    try:
        cur = conn.execute(
            "INSERT INTO stored_sequences (created_at, mode, round_type, payload_json) VALUES (?, ?, ?, ?)",
            (datetime.now(timezone.utc).isoformat(),
             str(payload.get("mode", "")), round_type,
             json.dumps(payload, ensure_ascii=False)))
        row_id = cur.lastrowid
        conn.commit()
    finally:
        conn.close()
    return {"stored": True, "id": row_id}


@app.get("/store-sequences")
def list_stored_sequences(limit: int = 100):
    """Newest-first listing of stored sequences for data analysis."""
    limit = max(1, min(limit, 1000))
    conn = _sequences_conn()
    try:
        rows = conn.execute(
            "SELECT id, created_at, mode, round_type, payload_json FROM stored_sequences ORDER BY id DESC LIMIT ?",
            (limit,)).fetchall()
    finally:
        conn.close()
    return [{"id": r[0], "created_at": r[1], "mode": r[2], "round_type": r[3],
             "payload": json.loads(r[4])} for r in rows]

@app.post("/submit-numbers")
def submit_numbers(data: dict):
    user_value = data.get("user_value")
    target = data.get("target")
    best_val = data.get("best_val")  # echoed by the client from the round payload

    if not (_is_int(user_value) and _is_int(target)):
        raise HTTPException(status_code=422, detail="Respuesta no válida.")

    is_exact = (user_value == target)

    # Approximation bonus: ONLY when no exact route existed for this round
    # (best_val != target) and the answer landed within ±APPROX_TOLERANCE of
    # the real target. Reaching best_val alone is no longer enough if that
    # best was further than the tolerance away — it just isn't 'close'.
    no_exact_path = (not _is_int(best_val)) or best_val != target
    is_good_approx = (
        not is_exact
        and no_exact_path
        and abs(user_value - target) <= APPROX_TOLERANCE
    )

    game_state["score_manager"].add_number_round_score(is_exact, is_good_approx)
    return game_state["score_manager"].get_current_scores()

@app.post("/submit-letters")
def submit_letters(data: dict):
    word = data.get("word", "").lower()
    letters = data.get("letters", [])
    
    is_valid = let_engine.validate_word(word, letters)

    # Distinguish failure reasons so the client can show a precise message:
    # 'cannot-form' (dictionary route OK but tiles can't build it) vs a real
    # dictionary miss. Cheap: only recomputed when the word is invalid.
    word_status = "ok" if is_valid else let_engine.word_status(word, letters)
    
    # Always get suggestions regardless of whether the word is valid. When the
    # answer itself is legal, make sure it appears in the reveal (the engine
    # reports only the FIRST match per length, and the player's word may not
    # be that one).
    suggestions = let_engine.get_suggested_words(letters)
    if is_valid:
        plain = word.lower()
        suggestions = [w for w in suggestions if w.lower() != plain]
        suggestions.insert(0, plain)
    
    # Add score (1 point per letter if valid, otherwise 0)
    score_to_add = len(word) if is_valid else 0
    game_state["score_manager"].add_letter_round_score(score_to_add)
    
    scores = game_state["score_manager"].get_current_scores()
    return {
        **scores,
        "suggestions": suggestions,
        "word_status": word_status
    }

@app.get("/reset-score")
def reset_score():
    return game_state["score_manager"].reset_score()

# --- STATIC FILES ---
# We mount the frontend folder to the root path.
app.mount("/", StaticFiles(directory="frontend"), name="frontend")