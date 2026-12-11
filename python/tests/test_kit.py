import json
import random
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from labkit.game import GameError, TraceGame, fixture_result, os_view  # noqa: E402
from solutions.fault_count import adversary as fault_count  # noqa: E402
from solutions.multiply_page import adversary as multiply_page  # noqa: E402
from solutions.same_weight_count import adversary as same_weight_count  # noqa: E402


class SeededBytes:
    def __init__(self, seed):
        self.random = random.Random(seed)

    def __call__(self, length):
        return bytes(self.random.randrange(256) for _ in range(length))


def play(mode, program, seed):
    game = TraceGame(mode, SeededBytes(seed))
    return game.finish(program(game))


class KitTests(unittest.TestCase):
    def test_shared_browser_python_fixtures(self):
        cases = json.loads((ROOT / "fixtures" / "vectors.json").read_text(encoding="utf-8"))
        for case in cases:
            self.assertEqual(fixture_result(case), case["view"], case["name"])

    def test_trace_definition_and_oblivious_schedule(self):
        self.assertEqual(os_view("trace-leaky", 2)["faults"], [0x40F, 0x500, 0x410, 0x411, 0x40F])
        self.assertEqual(os_view("trace-leaky", 3)["faults"], [0x40F, 0x500, 0x410, 0x411, 0x410, 0x412, 0x40F])
        reference = os_view("trace-oblivious", 0)
        self.assertEqual(len(reference["faults"]), 259)
        for exponent in (1, 2, 3, 0xC0FFEE1234ABCDEF, (1 << 64) - 1):
            self.assertEqual(os_view("trace-oblivious", exponent), reference)

    def test_one_call_types_range_and_sticky_failure(self):
        game = TraceGame("trace-leaky", SeededBytes("limit"))
        game.run({"e0": "1", "e1": "2"})
        with self.assertRaisesRegex(GameError, "once"):
            game.run({"e0": "1", "e1": "2"})
        with self.assertRaisesRegex(GameError, "once"):
            game.finish(0)

        for pair, message in (
            ({"e0": 1, "e1": "2"}, "decimal string"),
            ({"e0": "01", "e1": "2"}, "decimal string"),
            ({"e0": "1", "e1": str(1 << 64)}, "below"),
            ({"e0": "1"}, "expects"),
        ):
            invalid = TraceGame("trace-leaky", SeededBytes(repr(pair)))
            with self.assertRaisesRegex(GameError, message):
                invalid.run(pair)
            with self.assertRaisesRegex(GameError, message):
                invalid.finish(0)

        for answer in (True, False, -1, 2, "0", None):
            invalid = TraceGame("trace-leaky", SeededBytes(repr(answer)))
            with self.assertRaisesRegex(GameError, "exactly 0"):
                invalid.finish(answer)

    def test_every_trial_has_fresh_state(self):
        states = set()
        for trial in range(50):
            game = TraceGame("trace-leaky", SeededBytes(f"fresh/{trial}"))
            states.add((game.bit, game.base, game.modulus))
        self.assertEqual(len(states), 50)
        self.assertEqual({bit for bit, _, _ in states}, {0, 1})

    def test_worked_programs_match_exact_and_chance_predictions(self):
        for trial in range(100):
            self.assertTrue(play("trace-leaky", multiply_page, f"full/{trial}"))
            self.assertTrue(play("count-leaky", fault_count, f"count/{trial}"))
        for mode, program, label in (
            ("count-leaky", same_weight_count, "same"),
            ("trace-oblivious", multiply_page, "oblivious"),
        ):
            wins = sum(play(mode, program, f"{label}/{trial}") for trial in range(500))
            self.assertGreater(wins, 200)
            self.assertLess(wins, 300)


if __name__ == "__main__":
    unittest.main()
