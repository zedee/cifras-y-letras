"""Tests for backend.engine.verbs (de-conjugation) and its integration with letters.py.

Runs under pytest, or standalone:  python tests/test_verbs.py

Unit sections use a throwaway SQLite dictionary (deterministic, no real data
needed). The integration section uses the project's data/game_dictionary.db
and is skipped when that file is not present.
"""
import os
import sqlite3
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import pytest

from backend.engine.verbs import (
    VerbResolver,
    candidate_infinitives,
    IRREGULAR_FORMS,
)

# ---------------------------------------------------------------------------
# Unit tests against a throwaway dictionary
# ---------------------------------------------------------------------------

LEMMA_SET = [
    "amar", "cantar", "comer", "partir", "dormir", "morir", "jugar",
    "poder", "hacer", "decir", "estar", "saber", "tener", "venir",
    "salir", "ser", "ver", "querer", "pensar", "sentir", "cerrar",
]


@pytest.fixture(scope="module")
def resolver():
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE words (id INTEGER PRIMARY KEY AUTOINCREMENT,"
                " word TEXT UNIQUE, gender_variant TEXT)")
    con.executemany("INSERT INTO words(word) VALUES (?)", [(w,) for w in LEMMA_SET])
    con.commit()
    con.close()
    yield VerbResolver.from_db(path)


def test_candidates_include_infinitives(resolver):
    assert "amar" in candidate_infinitives("amabas")
    assert "cantar" in candidate_infinitives("cantamos")
    assert "comer" in candidate_infinitives("comiendo")
    assert "partir" in candidate_infinitives("partimos")


@pytest.mark.parametrize("form,expected", [
    ("amabas", "amar"),
    ("cantamos", "cantar"),
    ("come", "comer"),
    ("partimos", "partir"),
    ("duermo", "dormir"),
    ("juegas", "jugar"),
    ("puede", "poder"),
    ("hicimos", "hacer"),
    ("dijeron", "decir"),
    ("veras", "ver"),            # bare-stem rule for stem+\"r\" infinitives
    ("pienso", "pensar"),
    ("sientes", "sentir"),
    ("amáis", "amar"),           # accented vosotros form
    ("canté", "cantar"),         # accent-aware 1st-person preterite
    ("durmiendo", "dormir"),     # gerund with absorbed stem vowel
    ("muriendo", "morir"),
])
def test_resolve_regular_and_irregular(resolver, form, expected):
    assert resolver.resolve(form) == expected


@pytest.mark.parametrize("form", [
    "zafacabra", "xyzwq", "qwertyuiop", "teremo",
])
def test_rejects_nonwords(resolver, form):
    assert resolver.resolve(form) is None


def test_short_words_ignored(resolver):
    # 'vas'/'veo' are below the game minimum; ensure no crash and None.
    assert resolver.resolve("vas") is None
    assert resolver.resolve("") is None
    assert resolver.resolve(None) is None


@pytest.mark.parametrize("form,expected", [
    # Regression: regular 3rd-person present plurals ('-an'/'-en') and their
    # subjunctive twins used to produce no de-conjugation candidates at all.
    ("cantan", "cantar"),
    ("comen", "comer"),
    ("parten", "partir"),
    ("canten", "cantar"),
    ("cantemos", "cantar"),
])
def test_resolve_present_plural_and_subjunctive(resolver, form, expected):
    assert resolver.resolve(form) == expected


def test_irregular_table_keys_are_normalized():
    # Keys are accent-stripped at build time (e.g. 'querría' -> 'querria').
    assert IRREGULAR_FORMS.get("hicimos") == "hacer"
    assert IRREGULAR_FORMS.get("duermo") == "dormir"
    assert "querria" in IRREGULAR_FORMS
    assert all(v is not None for v in IRREGULAR_FORMS.values())


# ---------------------------------------------------------------------------
# Integration tests against the real dictionary (skipped if unavailable)
# ---------------------------------------------------------------------------

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REAL_DB = os.path.join(REPO_ROOT, "data", "game_dictionary.db")

requires_real_db = pytest.mark.skipif(
    not os.path.exists(REAL_DB), reason="data/game_dictionary.db not found"
)


@requires_real_db
def test_real_db_matrix():
    r = VerbResolver.from_db(REAL_DB)
    for form, expected in [
        ("amabas", "amar"),
        ("veras", "ver"),
        ("hicimos", "hacer"),
        ("durmiendo", "dormir"),
        ("canté", "cantar"),
        # user-reported regression on the live game
        ("cantan", "cantar"),
        ("comen", "comer"),
        ("batean", "batear"),
    ]:
        assert r.resolve(form) == expected, form
    for junk in ["zafacabra", "xyzwq"]:
        assert r.resolve(junk) is None, junk


def test_pool_ignores_accents():
    """Tiles are never shown accented; typed diacritics must not break matching.

    ñ deliberately keeps its own identity: the engine emits an Ñ tile, so an
    Ñ tile serves "año" but a plain N tile does not.
    """
    from backend.engine.letters import LetterEngine
    eng = LetterEngine(db_path="unused.db")  # pool check touches no DB
    assert eng._check_letter_pool("legión", ["L", "E", "G", "I", "O", "N"]) is True
    assert eng._check_letter_pool("maíz", ["M", "A", "I", "Z"]) is True
    assert eng._check_letter_pool("camión", ["C", "A", "M", "I", "O", "N"]) is True
    assert eng._check_letter_pool("año", ["A", "Ñ", "O"]) is True
    assert eng._check_letter_pool("año", ["A", "N", "O"]) is False


@requires_real_db
def test_accent_insensitive_word_validation():
    from backend.engine.letters import LetterEngine
    eng = LetterEngine(db_path=REAL_DB)
    tiles_legion = ["L", "E", "G", "I", "O", "N"]  # unaccented, as on the show
    assert eng.validate_word("Legión", tiles_legion) is True   # reported bug
    assert eng.validate_word("legión", tiles_legion) is True
    assert eng.validate_word("legion", tiles_legion) is True   # typed without tilde
    assert eng.validate_word("camión", ["C", "A", "M", "I", "O", "N"]) is True


@requires_real_db
def test_letters_engine_accepts_conjugated_forms():
    from backend.engine.letters import LetterEngine
    eng = LetterEngine(db_path=REAL_DB)
    for word in ["amabas", "hicimos", "canté", "durmiendo"]:
        assert eng.validate_word(word, list(word)) is True, word
    assert eng.validate_word("zafacabra", list("zafacabra")) is False
    assert eng.validate_word("casa", list("casa")) is False  # < 5 letters


# ---------------------------------------------------------------------------
# Standalone fallback (no pytest needed)
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE words (id INTEGER PRIMARY KEY AUTOINCREMENT,"
                " word TEXT UNIQUE, gender_variant TEXT)")
    con.executemany("INSERT INTO words(word) VALUES (?)", [(w,) for w in LEMMA_SET])
    con.commit()
    con.close()
    r = VerbResolver.from_db(path)

    cases = [
        ("amabas", "amar"), ("cantamos", "cantar"), ("come", "comer"),
        ("partimos", "partir"), ("duermo", "dormir"), ("juegas", "jugar"),
        ("puede", "poder"), ("hicimos", "hacer"), ("dijeron", "decir"),
        ("veras", "ver"), ("pienso", "pensar"), ("sientes", "sentir"),
        ("amáis", "amar"), ("canté", "cantar"), ("durmiendo", "dormir"),
        ("muriendo", "morir"),
        # 3rd-person plural present + matching subjunctive (regression: these
        # endings used to be missing from _PRESENT, so regular forms failed)
        ("cantan", "cantar"), ("comen", "comer"), ("parten", "partir"),
        ("cantemos", "cantar"),
    ]
    fails = 0
    for form, expected in cases:
        got = r.resolve(form)
        ok = got == expected
        fails += not ok
        print(f"{'OK ' if ok else 'FAIL'} {form:>12} -> {got}")
    for junk in ["zafacabra", "xyzwq"]:
        ok = r.resolve(junk) is None
        fails += not ok
        print(f"{'OK ' if ok else 'FAIL'} reject {junk}")
    print("failures:", fails)
    raise SystemExit(1 if fails else 0)
