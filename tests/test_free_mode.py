"""Unit tests for the Modo Libre (free mode) endpoints.

Called directly (no TestClient/httpx needed): these are plain FastAPI handler
functions, so HTTPException behaviour is fully observable here.
"""
import pytest
from fastapi import HTTPException

from backend.main import free_start_numbers, free_start_letters


class TestFreeNumbers:
    def test_valid_round(self):
        resp = free_start_numbers({"numbers": [1, 2, 3, 4, 5, 6], "target": 100})
        assert resp["custom"] is True
        assert resp["target"] == 100
        assert len(resp["numbers"]) == 6
        assert isinstance(resp["solvable_exact"], bool)
        if resp["steps"]:
            assert resp["steps"][-1]["result"] == resp["best_val"]

    def test_landmarks_and_repeats_allowed(self):
        # Repeated small numbers and landmarks are all legal picks.
        resp = free_start_numbers({"numbers": [7, 7, 7, 25, 100, 3], "target": 999})
        assert resp["custom"] is True

    @pytest.mark.parametrize("payload", [
        {"numbers": [1, 2, 3], "target": 10},                 # wrong count
        {"numbers": [1, 2, 3, 4, 5, 12], "target": 10},       # off-palette value
        {"numbers": [True] * 6, "target": 10},                # bools are not ints
        {"numbers": ["1", 2, 3, 4, 5, 6], "target": 10},      # strings rejected
        {"numbers": [1, 2, 3, 4, 5, 6], "target": 0},
        {"numbers": [1, 2, 3, 4, 5, 6], "target": 1000},
        {"numbers": [1, 2, 3, 4, 5, 6], "target": True},
        {"numbers": None, "target": 10},
    ])
    def test_invalid_payloads_rejected(self, payload):
        with pytest.raises(HTTPException) as ei:
            free_start_numbers(payload)
        assert ei.value.status_code == 422


class TestFreeLetters:
    def test_valid_round(self):
        resp = free_start_letters({"consonants": "BCDFGLM", "vowel_count": 3})
        letters = resp["letters"]
        assert len(letters) == 10
        assert set("BCDFGLM") <= set(letters)
        assert sum(c in "AEIOU" for c in letters) == 3
        assert resp["custom"] is True

    def test_lowercase_and_spaces_normalised(self):
        resp = free_start_letters({"consonants": "b c d f g l", "vowel_count": 4})
        letters = resp["letters"]
        assert len(letters) == 10
        assert sum(c in "AEIOU" for c in letters) == 4

    @pytest.mark.parametrize("payload", [
        {"consonants": "BCDFG", "vowel_count": 3},      # too few consonants
        {"consonants": "BCDFGLMNPRST", "vowel_count": 3},  # too many
        {"consonants": "BCDFA", "vowel_count": 5},      # vowel among consonants
        {"consonants": "B\u00c1R", "vowel_count": 3},       # accented char rejected
        {"consonants": "BCDFGLM", "vowel_count": 7},    # bad vowel count
        {"consonants": None, "vowel_count": 3},
    ])
    def test_invalid_payloads_rejected(self, payload):
        with pytest.raises(HTTPException) as ei:
            free_start_letters(payload)
        assert ei.value.status_code == 422
