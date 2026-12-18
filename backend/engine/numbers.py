import random
from typing import List, Tuple, Optional, Union

class NumberEngine:
    def __init__(self):
        # Weights: 1-10 are common, 25-100 are increasingly rare
        self.pool = [
            (i, 10) for i in range(1, 11)
        ] + [
            (25, 5), (50, 3), (75, 2), (100, 1)
        ]
        self._memo = {}

    def generate_numbers(self) -> List[int]:
        """Generates 6 numbers based on the weighted distribution, 
        ensuring landmarks (25, 50, 75, 100) appear at most once."""
        numbers = []
        population = []
        for val, weight in self.pool:
            population.extend([val] * weight)
        
        landmarks = {25, 50, 75, 100}
        picked_landmarks = set()
        
        # Continue until we have exactly 6 numbers
        while len(numbers) < 6:
            num = random.choice(population)
            
            if num in landmarks:
                # If it's a landmark, only add it if it hasn't been picked yet this round
                if num not in picked_landmarks:
                    numbers.append(num)
                    picked_landmarks.add(num)
                else:
                    # It's a duplicate landmark, skip this choice and try again
                    continue
            else:
                # Non-landmarks (1-10, etc.) can appear multiple times
                numbers.append(num)
                
        return numbers

    # Human-readable operator symbols used only in structured steps (UI)
    _OP_SYMBOLS = {"+": "+", "-": "\u2212", "*": "\u00d7", "/": "\u00f7"}

    def solve(self, numbers: List[int], target: int) -> Tuple[int, List[str]]:
        """
        Finds the best calculation to reach the target with memoization.
        Returns: (best_value, list_of_step_strings like "(a + b)").
        Legacy API kept intact for existing tests/hints; use
        :meth:`solve_with_steps` when each intermediate result is needed.
        """
        best_val, steps = self._search(numbers, target)
        return best_val, [self.legacy_step_string(s) for s in steps]

    @staticmethod
    def legacy_step_string(step: dict) -> str:
        """Rebuild the legacy "(a op b)" string (ASCII operators, parentheses
        included) so existing tests and hints stay compatible."""
        return f"({step['a']} {step['op']} {step['b']})"

    def solve_with_steps(self, numbers: List[int], target: int) -> Tuple[int, List[dict]]:
        """
        Same search as :meth:`solve`, but returns each step as a dict so the
        frontend can render lines like "25 \u00d7 3 = 75":
            {"a": 25, "op": "*", "b": 3, "result": 75, "expr": "25 \u00d7 3"}
        An empty step list means the target was already one of the original
        numbers (zero operations needed).
        """
        return self._search(numbers, target)

    def _search(self, numbers: List[int], target: int):
        """Core exhaustive search; memoized on the multiset of remaining numbers."""
        self._memo = {} # Clear memo for each new solve
        best_val = -1
        best_steps: List[dict] = []

        def backtrack(current_numbers: List[int], steps: List[dict]):
            nonlocal best_val, best_steps

            # Sort numbers to create a consistent key for memoization
            state_key = tuple(sorted(current_numbers))
            if state_key in self._memo:
                return self._memo[state_key]

            # Base case: if only one number left, check against target
            if len(current_numbers) == 1:
                val = current_numbers[0]
                if abs(target - val) < abs(target - best_val) if best_val != -1 else True:
                    best_val = val
                    best_steps = list(steps)
                return

            # Try every pair of numbers
            for i in range(len(current_numbers)):
                for j in range(len(current_numbers)):
                    if i == j: continue

                    a = current_numbers[i]
                    b = current_numbers[j]

                    # Remaining numbers for the next step
                    remaining = [current_numbers[k] for k in range(len(current_numbers))
                                 if k != i and k != j]

                    # Try all 4 operations
                    self._try_op(a + b, a, "+", b, remaining, steps, backtrack)
                    if a - b > 0:
                        self._try_op(a - b, a, "-", b, remaining, steps, backtrack)
                    self._try_op(a * b, a, "*", b, remaining, steps, backtrack)
                    if b != 0 and a % b == 0:
                        self._try_op(a // b, a, "/", b, remaining, steps, backtrack)

            self._memo[state_key] = (best_val, best_steps)
            return best_val, best_steps

        backtrack(numbers, [])
        return best_val, best_steps

    def _try_op(self, result: int, a: int, op: str, b: int,
                remaining: List[int], steps: List[dict], backtrack_func):
        # Only proceed if the result is a positive integer
        if result > 0:
            new_numbers = remaining + [result]
            step = {
                "a": a,
                "op": op,
                "b": b,
                "result": result,
                "expr": f"{a} {self._OP_SYMBOLS[op]} {b}",
            }
            backtrack_func(new_numbers, steps + [step])