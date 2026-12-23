#!/usr/bin/env python3
"""Run your Python distinguisher against fresh Enclave Breach games and count the wins.

    python run_game.py starters/adversary.py --mode trace-leaky
    python run_game.py solutions/multiply_page.py --mode trace-oblivious --trials 200

As on the page, your program runs in a separate Python process. It receives an
oracle with the method run and nothing else: the hidden bit, the base and the
modulus stay in this process. Each game may take at most 4 seconds, and the
first broken rule ends the whole run, even when your program catches the error.
"""

import argparse
import inspect
import json
import math
import os
import queue
import subprocess
import sys
import threading
import time
import traceback
from pathlib import Path

from labkit.game import MODES, GameError

HERE = Path(__file__).resolve().parent
TIME_LIMIT = 4.0          # seconds per game, as on the page
START_LIMIT = 60.0        # seconds for the separate Python process to start
MAX_TRIALS = 10_000
SAFE_INT = 2**53 - 1
BYTES_TAG = "__bytes__"
ENTRY_POINTS = ("adversary", "forge", "recover", "predict", "build_input", "attack")
PENDING_MESSAGE = "Await every oracle.run call before returning your result."
BIT_MESSAGE = "adversary(oracle) must return the number 0 or 1."
NOTHING_MESSAGE = "adversary(oracle) finished without returning anything. End it with return 0 or return 1."
EXIT_MESSAGE = "Your program called exit(). Return 0 or 1 instead."
ENDED_MESSAGE = "Your program ended its Python process. Return 0 or 1 instead."
INVALID_MESSAGE = "The Python runner sent an invalid oracle request."


# ─── the separate process that runs your program ────────────────────────────

class StudentError(Exception):
    """An error whose message is already written for the student."""


def as_sent(value, depth=0):
    """Copy a value the way the page sends it: plain Python types only, bytes as hex."""
    if depth > 8:
        raise StudentError("Your value is nested too deeply (more than 8 levels).")
    if value is None or isinstance(value, bool):
        return value
    if isinstance(value, str):
        return str.__str__(value)
    if isinstance(value, int):
        number = int.__int__(value)
        if abs(number) > SAFE_INT:
            raise StudentError(f"The number {number} is too large to send. Write the exponent as decimal text, such as \"13\".")
        return number
    if isinstance(value, float):
        number = float.__float__(value)
        if not math.isfinite(number):
            raise StudentError("Numbers sent to the lab must be finite.")
        return number
    if isinstance(value, (bytes, bytearray, memoryview)):
        return {BYTES_TAG: bytes(memoryview(bytes(value))).hex()}
    if isinstance(value, (list, tuple)):
        return [as_sent(item, depth + 1) for item in list.__iter__(list(value))]
    if isinstance(value, dict):
        out = {}
        for key, item in dict.items(value):
            if not isinstance(key, str) or key == BYTES_TAG:
                raise StudentError("Dictionary keys must be plain strings, such as 'e0' and 'e1'.")
            out[str.__str__(key)] = as_sent(item, depth + 1)
        return out
    if inspect.iscoroutine(value):
        value.close()
        raise StudentError("You passed or returned a coroutine. In an async program, write await before every oracle call.")
    raise StudentError(f"The lab cannot send a value of type {type(value).__name__}. Use a dict of str.")


def from_wire(value):
    """Turn a JSON value back into Python values; {"__bytes__": hex} becomes bytes."""
    if isinstance(value, list):
        return [from_wire(item) for item in value]
    if isinstance(value, dict):
        if set(value) == {BYTES_TAG} and isinstance(value[BYTES_TAG], str):
            return bytes.fromhex(value[BYTES_TAG])
        return {key: from_wire(item) for key, item in value.items()}
    return value


def child_main():
    """Run the program once per game and reach the game only through JSON lines."""
    import asyncio
    import io

    from labkit import helpers

    # The protocol uses copies of the original stdin and stdout. Your print()
    # goes to the terminal (stderr), and input() reads nothing.
    link_in = os.fdopen(os.dup(0), "r", encoding="utf-8")
    link_out = os.fdopen(os.dup(1), "w", encoding="utf-8")
    os.dup2(2, 1)
    null = os.open(os.devnull, os.O_RDONLY)
    os.dup2(null, 0)
    sys.stdin = io.TextIOWrapper(io.BytesIO(), encoding="utf-8")
    sys.stdout = sys.stderr

    def send(message):
        link_out.write(json.dumps(message) + "\n")
        link_out.flush()

    def receive():
        line = link_in.readline()
        if not line:
            raise SystemExit(0)
        return json.loads(line)

    compiled = {}

    def play_one(source, filename):
        failures = []
        pending = set()

        def call(*arguments):
            # The first broken rule ends the game, even when your program catches the error.
            if failures:
                raise failures[0]
            try:
                argument = arguments[0] if len(arguments) == 1 else list(arguments)
                send({"type": "query", "argument": as_sent(argument)})
                reply = receive()
                if not reply.get("ok"):
                    raise StudentError(str(reply.get("message", "The oracle failed.")))
                return from_wire(reply["value"])
            except BaseException as error:
                failures.append(error)
                raise

        def call_later(*arguments):
            async def complete():
                try:
                    return call(*arguments)
                finally:
                    pending.discard(awaitable)

            awaitable = complete()
            pending.add(awaitable)
            return awaitable

        class Oracle:
            """Your view of the game: the method run and nothing else."""

            __slots__ = ()

            def run(self, *arguments):
                """run({"e0": "2", "e1": "3"}) -> dict: what the operating system saw. Once per game."""
                return call(*arguments)

            def __getattr__(self, name):
                raise AttributeError(f"The oracle has no method {name!r}. This game offers: run.")

            def __setattr__(self, name, value):
                raise AttributeError("The oracle is read-only.")

            def __dir__(self):
                return ["run"]

            def __repr__(self):
                return "<oracle: run>"

        class AsyncOracle(Oracle):
            __slots__ = ()

            def run(self, *arguments):
                """In an async program: view = await oracle.run({"e0": "2", "e1": "3"})."""
                return call_later(*arguments)

        try:
            if source not in compiled:
                compiled[source] = compile(source, filename, "exec")
            namespace = {"__name__": "__student__"}
            namespace.update({name: getattr(helpers, name) for name in helpers.__all__})
            exec(compiled[source], namespace)
            entry = next((name for name in ENTRY_POINTS if callable(namespace.get(name))), None)
            if entry is None:
                raise StudentError("Define def adversary(oracle) -> int: at the top level of your program.")
            program = namespace[entry]
            asynchronous = inspect.iscoroutinefunction(program)
            oracle = AsyncOracle() if asynchronous else Oracle()
            namespace["oracle"] = oracle
            answer = program() if entry == "build_input" and not inspect.signature(program).parameters else program(oracle)
            if inspect.iscoroutine(answer):  # a program that starts with "async def"
                answer = asyncio.run(answer)
            if failures:
                raise failures[0]
            if pending:
                raise StudentError(PENDING_MESSAGE)
            if answer is None:
                raise StudentError(NOTHING_MESSAGE)
            if answer is True or answer is False:  # as on the page
                answer = int(answer)
            if not isinstance(answer, int) or answer not in (0, 1):
                raise StudentError(BIT_MESSAGE)
            return {"type": "done", "ok": True, "result": int.__int__(answer)}
        except SystemExit:
            return {"type": "done", "ok": False, "message": EXIT_MESSAGE}
        except BaseException as error:  # KeyboardInterrupt ends the game too
            if not isinstance(error, StudentError):
                traceback.print_exception(type(error), error, error.__traceback__)
            return {"type": "done", "ok": False, "message": str(error)[:500] or type(error).__name__}
        finally:
            for awaitable in tuple(pending):
                if inspect.getcoroutinestate(awaitable) == inspect.CORO_CREATED:
                    awaitable.close()

    send({"type": "ready"})
    while True:
        message = receive()
        if message.get("type") != "run":
            return
        send(play_one(message["source"], message.get("filename", "<your program>")))


# ─── this process: it holds every game ──────────────────────────────────────

class Runner:
    """One separate Python process for a batch, as the page keeps one Python worker."""

    def __init__(self, source, filename="<your program>", time_limit=TIME_LIMIT):
        self.source = source
        self.filename = str(filename)
        self.time_limit = time_limit
        self.process = subprocess.Popen(
            [sys.executable, str(HERE / "run_game.py"), "--child"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, cwd=str(HERE),
            text=True, encoding="utf-8", bufsize=1,
        )
        self.lines = queue.Queue()
        self.reader = threading.Thread(target=self._read, daemon=True)
        self.reader.start()
        if self._next(START_LIMIT, "Python did not start.").get("type") != "ready":
            self._stop("The separate Python process did not start correctly.")

    def _read(self):
        for line in self.process.stdout:
            self.lines.put(line)
        self.lines.put(None)

    def _stop(self, message):
        self.close()
        raise GameStopped(message)

    def _next(self, seconds, late):
        try:
            line = self.lines.get(timeout=max(0.0, seconds))
        except queue.Empty:
            self._stop(late)
        if line is None:
            self._stop(ENDED_MESSAGE)
        try:
            message = json.loads(line)
        except ValueError:
            self._stop(INVALID_MESSAGE)
        if not isinstance(message, dict):
            self._stop(INVALID_MESSAGE)
        return message

    def _send(self, message):
        try:
            self.process.stdin.write(json.dumps(message) + "\n")
            self.process.stdin.flush()
        except (BrokenPipeError, OSError, ValueError):
            self._stop(ENDED_MESSAGE)

    def play(self, game, source=None):
        """Run the program (or source) once against game. Returns (won, hidden bit, guess)."""
        deadline = time.monotonic() + self.time_limit
        late = f"Your program took longer than {self.time_limit:g} seconds in one game. The Python process was stopped."
        self._send({"type": "run", "source": self.source if source is None else source, "filename": self.filename})
        while True:
            message = self._next(deadline - time.monotonic(), late)
            if message.get("type") == "query":
                try:
                    view = game.run(from_wire(message.get("argument")))
                    reply = {"type": "reply", "ok": True, "value": as_sent(view)}
                except Exception as error:  # the game is over at the first broken rule
                    self._stop(str(error))
                self._send(reply)
            elif message.get("type") == "done":
                if not message.get("ok"):
                    self._stop(str(message.get("message", "Your program failed.")))
                guess = message.get("result")
                try:
                    won = game.finish(guess)
                except Exception as error:
                    self._stop(str(error))
                return won, game._bit, guess
            else:
                self._stop(INVALID_MESSAGE)

    def close(self):
        if self.process.poll() is None:
            self.process.kill()
        self.process.wait()
        self.reader.join(timeout=5)
        for stream in (self.process.stdin, self.process.stdout):
            try:
                stream.close()
            except OSError:
                pass

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()


class GameStopped(GameError):
    """A game ended as an error. The run stops, and the game is not counted as a loss."""


def play(source, mode="trace-leaky", game=None, time_limit=TIME_LIMIT):
    """Play one fresh game in its own process and return (won, hidden bit, guess)."""
    from oracle import create_game

    game = game if game is not None else create_game(mode)
    with Runner(source, time_limit=time_limit) as runner:
        return runner.play(game)


def wilson(successes, trials):
    z = 1.959963984540054
    rate = successes / trials
    scale = 1 + z * z / trials
    center = (rate + z * z / (2 * trials)) / scale
    radius = z * math.sqrt(rate * (1 - rate) / trials + z * z / (4 * trials * trials)) / scale
    return max(0.0, center - radius), min(1.0, center + radius)


def main(argv=None):
    from oracle import create_game

    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("program", help="Python file defining adversary(oracle)")
    parser.add_argument("--mode", choices=MODES, default="trace-leaky", help="which game to play (default trace-leaky)")
    parser.add_argument("--trials", type=int, default=100, help="how many fresh games to play (default 100)")
    args = parser.parse_args(argv)
    if not 1 <= args.trials <= MAX_TRIALS:
        raise SystemExit(f"--trials must be between 1 and {MAX_TRIALS}")
    path = Path(args.program)
    source = path.read_text(encoding="utf-8")
    wins = 0
    number = 1
    try:
        with Runner(source, filename=path) as runner:
            for number in range(1, args.trials + 1):
                won, bit, guess = runner.play(create_game(args.mode))
                wins += int(won)
                if args.trials <= 20:
                    print(f"game {number}: {'win ' if won else 'loss'} (you returned {guess}; the enclave ran e{bit})")
    except GameStopped as error:
        print(f"game {number}: error: {error}")
        print(f"The run stopped after {number - 1} completed games ({wins} wins).")
        print("As on the page, an error ends the whole run and gives no success rate. Fix the program and run again.")
        return 1
    low, high = wilson(wins, args.trials)
    rate = wins / args.trials
    print(f"{args.mode}: {wins}/{args.trials} correct guesses; success {rate:.4f}; advantage {2 * rate - 1:+.4f}")
    print(f"Wilson 95% interval: success {low:.4f} to {high:.4f}; advantage {2 * low - 1:+.4f} to {2 * high - 1:+.4f}")
    print("Each game drew a new hidden bit, modulus and base. A sample is not a proof: compare it with your prediction.")
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["--child"]:
        child_main()
    else:
        sys.exit(main())
