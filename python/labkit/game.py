"""Native mirror of the Enclave Breach page-fault distinguishing games.

For this classroom game only: the page-fault model below re-derives, in plain
Python, the schedule of the page's modelled enclave (src/enclave/). It is not a
model of real SGX hardware.
"""

import re
import secrets

CALLER = 0x40F
LOOP = 0x410
SQUARE = 0x411
MULTIPLY = 0x412
DATA = 0x500
LIMIT = 1 << 64
MODES = ("trace-leaky", "count-leaky", "trace-oblivious")

# The same refusal texts as the page (src/attack/trace-challenge.ts).
PAIR_MESSAGE = "run expects { e0, e1 }: two exponents as decimal strings."
ONCE_MESSAGE = "This game runs the enclave once."
GUESS_MESSAGE = "Return exactly 0 (e0 ran) or 1 (e1 ran)."
CLOSED_MESSAGE = "This game is already closed."


class GameError(Exception):
    """A fail-closed game contract violation."""


def _faults_for(exponent, oblivious=False):
    faults = []

    def touch(page):
        if not faults or faults[-1] != page:
            faults.append(page)

    touch(CALLER)
    touch(DATA)
    if oblivious:
        for _ in range(64):
            touch(LOOP)
            touch(SQUARE)
            touch(LOOP)
            touch(MULTIPLY)
        touch(CALLER)
        return faults
    if exponent == 0:
        touch(CALLER)
        return faults
    touch(LOOP)
    for bit in bin(exponent)[3:]:
        touch(LOOP)
        touch(SQUARE)
        if bit == "1":
            touch(LOOP)
            touch(MULTIPLY)
    touch(CALLER)
    return faults


def os_view(mode, exponent):
    """Return exactly the public OS response for one exponent."""
    if mode not in MODES:
        raise GameError("Unknown construction.")
    faults = _faults_for(exponent, mode == "trace-oblivious")
    if mode == "count-leaky":
        return {"program": "leaky", "faultCount": len(faults)}
    return {"program": "oblivious" if mode == "trace-oblivious" else "leaky", "faults": faults}


def _exponent(raw, name):
    if not isinstance(raw, str) or re.fullmatch(r"0|[1-9][0-9]{0,19}", raw) is None:
        raise GameError(f'{name} must be a decimal string such as "13".')
    value = int(raw)
    if value >= LIMIT:
        raise GameError(f"{name} must be below 2^64.")
    return value


class TraceGame:
    """One fair-bit game with a one-call, sticky-failure oracle.

    Your program never receives this object: run_game.py gives it an oracle
    with the method run and nothing else, as the page does.
    """

    def __init__(self, mode="trace-leaky", random_bytes=None):
        if mode not in MODES:
            raise GameError("Unknown construction.")
        self._mode = mode
        self._random_bytes = random_bytes or secrets.token_bytes
        self._bit = self._fresh(1)[0] & 1
        self._modulus = int.from_bytes(self._fresh(8), "big") | 1 | (1 << 63)
        self._base = 2 + int.from_bytes(self._fresh(8), "big") % (self._modulus - 3)
        self._used = False
        self._closed = False
        self._failure = None

    def _fresh(self, length):
        value = self._random_bytes(length)
        if not isinstance(value, (bytes, bytearray)) or len(value) != length:
            raise GameError("Random source returned an invalid byte string.")
        return bytes(value)

    def _fail(self, error):
        if self._failure is None:
            self._failure = error if isinstance(error, GameError) else GameError(str(error))
        raise self._failure

    def _check_open(self):
        if self._failure is not None:
            raise self._failure
        if self._closed:
            raise GameError(CLOSED_MESSAGE)

    def run(self, pair):
        """run({"e0": str, "e1": str}) -> dict: the OS view of e0 or e1, once per game."""
        self._check_open()
        try:
            if type(pair) is not dict or set(pair) != {"e0", "e1"}:
                raise GameError(PAIR_MESSAGE)
            e0 = _exponent(pair["e0"], "e0")
            e1 = _exponent(pair["e1"], "e1")
            if self._used:
                raise GameError(ONCE_MESSAGE)
            self._used = True
            # Both views are made in both worlds; only which one is returned depends on the bit.
            views = (os_view(self._mode, e0), os_view(self._mode, e1))
            return views[self._bit]
        except Exception as error:
            return self._fail(error)

    def finish(self, answer):
        """Score the answer once: True when it equals the hidden bit."""
        self._check_open()
        if type(answer) is not int or answer not in (0, 1):
            self._fail(GameError(GUESS_MESSAGE))
        self._closed = True
        return answer == self._bit


def fixture_result(case):
    """Run one shared deterministic OS-view fixture."""
    return os_view(case["mode"], int(case["exponent"]))
