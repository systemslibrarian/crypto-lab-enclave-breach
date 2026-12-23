import collections
import io
import json
import random
import re
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import run_game  # noqa: E402
from labkit import game as game_module  # noqa: E402
from labkit.game import (  # noqa: E402
    CLOSED_MESSAGE,
    GUESS_MESSAGE,
    ONCE_MESSAGE,
    PAIR_MESSAGE,
    GameError,
    TraceGame,
    fixture_result,
    os_view,
)
from solutions.fault_count import adversary as fault_count  # noqa: E402
from solutions.multiply_page import adversary as multiply_page  # noqa: E402
from solutions.same_weight_count import adversary as same_weight_count  # noqa: E402


class SeededBytes:
    def __init__(self, seed):
        self.random = random.Random(seed)

    def __call__(self, length):
        return bytes(self.random.randrange(256) for _ in range(length))


def scripted(bit_byte):
    """A random source whose first byte decides the hidden bit."""
    calls = []

    def source(length):
        calls.append(length)
        return bytes([bit_byte]) if len(calls) == 1 else bytes([0x5A]) * length

    return source


def play(mode, program, seed):
    """Play one game through the oracle that run_game.py gives a program."""
    won, _bit, _guess = run_game.play(program, mode, TraceGame(mode, SeededBytes(seed)))
    return won


def program(source):
    namespace = {}
    exec(source, namespace)
    return namespace["adversary"]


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
            states.add((game._bit, game._base, game._modulus))
        self.assertEqual(len(states), 50)
        self.assertEqual({bit for bit, _, _ in states}, {0, 1})

    def test_secrets_come_from_the_secrets_module(self):
        with mock.patch.object(game_module.secrets, "token_bytes", side_effect=lambda n: b"\x01" * n) as source:
            game = TraceGame("trace-leaky")
        self.assertEqual([call.args[0] for call in source.call_args_list], [1, 8, 8])
        self.assertEqual(game._bit, 1)

    def test_worked_programs_match_exact_and_chance_predictions(self):
        for trial in range(100):
            self.assertTrue(play("trace-leaky", multiply_page, f"full/{trial}"))
            self.assertTrue(play("count-leaky", fault_count, f"count/{trial}"))
        for mode, adversary, label in (
            ("count-leaky", same_weight_count, "same"),
            ("trace-oblivious", multiply_page, "oblivious"),
        ):
            wins = sum(play(mode, adversary, f"{label}/{trial}") for trial in range(500))
            self.assertGreater(wins, 200)
            self.assertLess(wins, 300)

    def test_win_rule_is_guess_equals_hidden_bit_and_view_of_e_bit(self):
        for bit in (0, 1):
            for guess in (0, 1):
                game = TraceGame("trace-leaky", scripted(0x20 | bit))
                view = game.run({"e0": "2", "e1": "3"})
                self.assertEqual(view, os_view("trace-leaky", 3 if bit else 2))
                self.assertEqual(game.finish(guess), guess == bit)

    def test_count_and_oblivious_views(self):
        game = TraceGame("count-leaky", scripted(1))
        self.assertEqual(game.run({"e0": "2", "e1": "3"}), {"program": "leaky", "faultCount": 7})
        views = []
        for bit in (0, 1):
            game = TraceGame("trace-oblivious", scripted(bit))
            views.append(game.run({"e0": "0", "e1": str((1 << 64) - 1)}))
        self.assertEqual(views[0], views[1])
        self.assertEqual(views[0]["program"], "oblivious")

    def test_boundaries_of_the_exponent(self):
        for value in ("0", "1", str((1 << 64) - 1)):
            TraceGame("trace-leaky", SeededBytes(value)).run({"e0": value, "e1": "2"})
        for value, message in (("", "decimal"), ("-1", "decimal"), (" 1", "decimal"), ("1\n", "decimal"),
                               ("1" * 21, "decimal"), (str(1 << 64), "below 2\\^64"), ("99999999999999999999", "below")):
            with self.assertRaisesRegex(GameError, message):
                TraceGame("trace-leaky", SeededBytes(value)).run({"e0": "2", "e1": value})

    def test_both_worlds_give_the_same_errors(self):
        bad = [None, [], {"e0": "1"}, {"e0": "1", "e1": "2", "x": "3"}, {"e0": 1, "e1": "2"}, {"e0": "1", "e1": str(1 << 64)}]
        seen = {0: [], 1: []}
        for bit in (0, 1):
            for pair in bad:
                try:
                    TraceGame("trace-leaky", scripted(bit)).run(pair)
                    seen[bit].append("accepted")
                except GameError as error:
                    seen[bit].append(str(error))
        self.assertEqual(seen[0], seen[1])
        self.assertNotIn("accepted", seen[0])

    def test_a_game_is_scored_once(self):
        game = TraceGame("trace-leaky", scripted(0))
        self.assertTrue(game.finish(0))
        with self.assertRaisesRegex(GameError, CLOSED_MESSAGE):
            game.finish(0)
        with self.assertRaisesRegex(GameError, CLOSED_MESSAGE):
            game.run({"e0": "2", "e1": "3"})


class OracleTests(unittest.TestCase):
    def test_oracle_offers_run_and_nothing_else(self):
        oracle, _errors, _pending = run_game.open_oracle(TraceGame("trace-leaky", scripted(1)))
        self.assertEqual(dir(oracle), ["run"])
        self.assertEqual(repr(oracle), "<oracle: run>")
        for name in ("bit", "_bit", "finish", "mode", "_mode", "_used", "_failure", "_random_bytes", "game", "__dict__"):
            with self.assertRaises(AttributeError, msg=name):
                getattr(oracle, name)
        with self.assertRaisesRegex(AttributeError, "read-only"):
            oracle.mode = "trace-leaky"

    def test_reading_or_changing_the_game_is_an_error_not_a_win(self):
        for source in (
            "def adversary(oracle):\n    return oracle.bit\n",
            "def adversary(oracle):\n    return oracle._bit\n",
            "def adversary(oracle):\n    oracle.mode = 'trace-leaky'\n    return 0\n",
            "def adversary(oracle):\n    oracle._used = False\n    return 0\n",
            "def adversary(oracle):\n    return oracle.finish(0)\n",
        ):
            with self.assertRaises(AttributeError, msg=source):
                run_game.play(program(source), "trace-oblivious", TraceGame("trace-oblivious", scripted(1)))

    def test_caught_misuse_still_ends_the_game(self):
        caught = "def adversary(oracle):\n{before}    try:\n        {call}\n    except Exception:\n        pass\n    return 1\n"
        first = '    oracle.run({"e0": "2", "e1": "3"})\n'
        cases = (
            ("", 'oracle.run("2", "3")', PAIR_MESSAGE),
            ("", "oracle.run()", PAIR_MESSAGE),
            ("", 'oracle.run({"e0": "2", "e1": "3", "e2": "4"})', PAIR_MESSAGE),
            ("", 'oracle.run({"e0": "2", "e1": "18446744073709551616"})', "below 2\\^64"),
            ("", 'oracle.run({"e0": 2, "e1": 3})', "decimal string"),
            ("", 'oracle.run({"e0": 2**60, "e1": "3"})', "too large"),
            (first, 'oracle.run({"e0": "2", "e1": "3"})', ONCE_MESSAGE),
        )
        for before, call, message in cases:
            source = caught.format(before=before, call=call)
            game = TraceGame("trace-leaky", scripted(1))
            with self.assertRaisesRegex(GameError, message, msg=source):
                run_game.play(program(source), "trace-leaky", game)
            if message != "too large":  # refused before the game sees it, as on the page
                with self.assertRaises(GameError):
                    game.finish(1)

    def test_arguments_and_answers_travel_as_on_the_page(self):
        class Text(str):
            pass

        class Weird(int):
            def __eq__(self, other):
                return True

            __hash__ = int.__hash__

        accepted = (
            ("view = oracle.run({'e0': '2', 'e1': '3'})", "True", True),
            ("view = oracle.run({'e0': '2', 'e1': '3'})", "False", False),
            ("view = oracle.run(collections.OrderedDict(e0='2', e1='3'))", "1", True),
            ("view = oracle.run({'e0': Text('2'), 'e1': Text('3')})", "1", True),
        )
        for call, answer, won in accepted:
            source = f"def adversary(oracle):\n    {call}\n    return {answer}\n"
            namespace = {"collections": collections, "Text": Text}
            exec(source, namespace)
            result = run_game.play(namespace["adversary"], "trace-leaky", TraceGame("trace-leaky", scripted(1)))
            self.assertEqual(result[0], won, source)
        result = run_game.play(lambda oracle: Weird(0), "trace-leaky", TraceGame("trace-leaky", scripted(1)))
        self.assertEqual(result, (False, 1, 0))
        for answer, message in ((2, run_game.BIT_MESSAGE), (-1, run_game.BIT_MESSAGE), (1.0, run_game.BIT_MESSAGE),
                                ("1", run_game.BIT_MESSAGE), (None, "without returning anything")):
            with self.assertRaisesRegex(GameError, re.escape(message)):
                run_game.play(lambda oracle, a=answer: a, "trace-leaky", TraceGame("trace-leaky", scripted(1)))
        self.assertEqual(GUESS_MESSAGE, "Return exactly 0 (e0 ran) or 1 (e1 ran).")

    def test_the_returned_view_is_a_copy(self):
        game = TraceGame("trace-leaky", scripted(1))
        oracle, _errors, _pending = run_game.open_oracle(game)
        view = oracle.run({"e0": "2", "e1": "3"})
        view["faults"].clear()
        self.assertTrue(game.finish(1))

    def test_async_programs_must_await(self):
        awaited = "async def adversary(oracle):\n    view = await oracle.run({'e0': '2', 'e1': '3'})\n    return 1 if 0x412 in view['faults'] else 0\n"
        forgotten = "async def adversary(oracle):\n    oracle.run({'e0': '2', 'e1': '3'})\n    return 1\n"
        self.assertTrue(run_game.play(program(awaited), "trace-leaky", TraceGame("trace-leaky", scripted(1)))[0])
        with self.assertRaisesRegex(GameError, "Await every oracle.run call"):
            run_game.play(program(forgotten), "trace-leaky", TraceGame("trace-leaky", scripted(1)))

    def test_exit_is_an_error(self):
        with self.assertRaisesRegex(GameError, "exit"):
            run_game.play(program("def adversary(oracle):\n    raise SystemExit(0)\n"), "trace-leaky", TraceGame("trace-leaky", scripted(1)))

    def test_the_starter_is_a_guess(self):
        start = run_game.load_program(ROOT / "starters" / "adversary.py")
        wins = sum(run_game.play(start(), "trace-leaky", TraceGame("trace-leaky", SeededBytes(f"starter/{n}")))[0] for n in range(400))
        self.assertGreater(wins, 150)
        self.assertLess(wins, 250)

    def test_run_game_command(self):
        def command(*arguments):
            return subprocess.run([sys.executable, "run_game.py", *arguments], cwd=ROOT, capture_output=True, text=True, timeout=60)

        done = command("solutions/multiply_page.py", "--mode", "trace-leaky", "--trials", "30")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("trace-leaky: 30/30 correct guesses", done.stdout)
        with tempfile.TemporaryDirectory() as folder:
            cheat = Path(folder) / "cheat.py"
            cheat.write_text("def adversary(oracle) -> int:\n    return oracle.bit\n", encoding="utf-8")
            refused = command(str(cheat), "--mode", "trace-oblivious", "--trials", "5")
        self.assertEqual(refused.returncode, 1)
        self.assertIn("game 1: error: The oracle has no method 'bit'", refused.stdout)
        self.assertIn("gives no success rate", refused.stdout)
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(run_game.main([str(ROOT / "starters" / "adversary.py"), "--trials", "3"]), 0)
        self.assertEqual(len([line for line in out.getvalue().splitlines() if line.startswith("game ")]), 3)


if __name__ == "__main__":
    unittest.main()
