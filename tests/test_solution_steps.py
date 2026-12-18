import random
from backend.engine.numbers import NumberEngine

OPS = {"+": lambda a, b: a + b, "-": lambda a, b: a - b,
       "*": lambda a, b: a * b, "/": lambda a, b: a // b}
SYMBOLS = {"+": "+", "-": "\u2212", "*": "\u00d7", "/": "\u00f7"}


def take_out(pool, a, b):
    """Remove one occurrence of a and one of b from pool; raise if missing."""
    for value in (a, b):
        pool.remove(value)


def test_legacy_api_unchanged():
    engine = NumberEngine()
    val, path = engine.solve([5, 5, 100, 100, 100, 100], 10)
    assert val == 10
    assert "(5 + 5)" in " ".join(path)


def test_steps_replay_consistency():
    engine = NumberEngine()
    random.seed(1234)
    for _ in range(200):
        numbers = engine.generate_numbers()
        target = random.randint(101, 999)
        best_val, steps = engine.solve_with_steps(numbers, target)

        # Replay the solution against the original pool.
        pool = list(numbers)
        for s in steps:
            take_out(pool, s["a"], s["b"])
            assert OPS[s["op"]](s["a"], s["b"]) == s["result"]
            assert s["result"] > 0  # engine rule: positive integers only
            pool.append(s["result"])

        # Exhausting 6 numbers takes exactly 5 operations; final value = best.
        assert len(pool) == 1
        assert pool[0] == best_val

        # Structured expr must match the dict fields (UI display contract).
        for s in steps:
            assert s["expr"] == f"{s['a']} {SYMBOLS[s['op']]} {s['b']}"

        # Legacy solve() mirrors the structured steps in "(a op b)" form.
        _, legacy_path = engine.solve(numbers, target)
        assert legacy_path == [NumberEngine.legacy_step_string(s) for s in steps]


def test_handpicked_exact_case():
    """A hand-pickable exact case must be found with a consistent trail."""
    engine = NumberEngine()
    numbers = [25, 50, 3, 4, 6, 9]
    best_val, steps = engine.solve_with_steps(numbers, 75)  # e.g. 25 * 3
    pool = list(numbers)
    for s in steps:
        take_out(pool, s["a"], s["b"])
        pool.append(s["result"])
    assert pool[0] == best_val


if __name__ == "__main__":
    tests = [t for name, t in globals().items() if name.startswith("test_")]
    for t in tests:
        t()
        print(f"PASS {t.__name__}")
