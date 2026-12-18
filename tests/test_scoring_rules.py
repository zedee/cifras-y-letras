"""Tests for the number-round approximation bonus rule.

Rule (see backend/engine/scoring.py + main.py /submit-numbers):
- Exact hit: 10 points.
- No exact route existed AND |answer - target| <= APPROX_TOLERANCE (±100): 7 points.
"""
from backend.engine.scoring import ScoreManager, APPROX_TOLERANCE
from backend.main import game_state, submit_numbers


def _reset():
    """Start each test from a clean score."""
    game_state["score_manager"] = ScoreManager()
    return game_state["score_manager"]


def _submit(user_value, target, best_val):
    resp = submit_numbers({"user_value": user_value, "target": target, "best_val": best_val})
    assert set(resp) == {"main_score", "power_points"}
    return resp["main_score"]


def test_exact_hit_awards_ten():
    mgr = _reset()
    # Engine found an exact route (best == target) and the player hit it.
    assert _submit(410, 410, 410) == 10
    assert mgr.score == 10


def test_unsolvable_round_within_tolerance_awards_seven():
    mgr = _reset()
    # Best possible was 385 (no exact route); player answered 460 (+75 from target).
    assert _submit(460, 410, 385) == 7
    assert mgr.score == 7


def test_unsolvable_round_at_exactly_the_tolerance_boundary():
    _reset()
    # |510 - 410| == APPROX_TOLERANCE → still counts.
    assert _submit(510, 410, 385) == 7


def test_unsolvable_round_just_past_the_boundary_awards_nothing():
    mgr = _reset()
    # |511 - 410| == 101 > tolerance → no bonus.
    assert _submit(511, 410, 385) == 0
    assert mgr.score == 0


def test_unsolvable_round_below_target_still_counts():
    _reset()
    # Undershoot by exactly 100 (absolute distance).
    assert _submit(310, 410, 385) == 7


def test_exact_route_exists_but_missed_awards_nothing():
    mgr = _reset()
    # An exact route DID exist; a near miss must not earn the unsolvable-round bonus.
    assert _submit(450, 410, 410) == 0
    assert mgr.score == 0


def test_old_best_val_rule_no_longer_grants_far_bonuses():
    mgr = _reset()
    # Reaching best_val (385) is far (>100) from target 410+? here |385-500|=115 → nothing.
    assert _submit(385, 500, 385) == 0
    # Sanity: tolerance constant is the documented one.
    assert APPROX_TOLERANCE == 100
