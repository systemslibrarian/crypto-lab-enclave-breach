# Enclave Breach Challenge kit

This kit runs the page's Challenge games on your own computer. It needs
Python 3.10 or newer and nothing else.

## Start here

Unzip the kit, open a terminal in the folder `enclave-breach-python-kit`, and
run:

```bash
python run_game.py starters/adversary.py --mode trace-leaky
python run_game.py solutions/multiply_page.py --mode trace-leaky
python run_game.py solutions/fault_count.py --mode count-leaky
python run_game.py solutions/same_weight_count.py --mode count-leaky
python run_game.py solutions/multiply_page.py --mode trace-oblivious
python -m unittest discover -s tests
```

Write your program in a copy of `starters/adversary.py`. The programs in
`solutions/` are the worked programs from the page; try your own idea first.

## The game

You play the untrusted operating system. A modelled enclave computes
`base^e mod m` with left-to-right square-and-multiply. The operating system
cannot read the enclave's memory, but it sees the page number of every page
fault. The page layout is public:

| Page | Code or data |
|---|---|
| `0x40f` | caller |
| `0x410` | loop |
| `0x411` | `square()` |
| `0x412` | `multiply()` |
| `0x500` | data (the exponent) |

In each game:

1. The kit draws a new hidden bit (0 or 1, each with chance 1/2), a new odd
   64-bit modulus and a new base.
2. Your program calls `oracle.run({"e0": "2", "e1": "3"})` with two exponents of
   its own choice.
3. The enclave runs `e0` if the bit is 0, or `e1` if the bit is 1, and you get
   what the operating system saw.
4. Your program returns `0` if it thinks `e0` ran, or `1` if it thinks `e1`
   ran. You win the game when your answer equals the hidden bit.

Choose the game with `--mode`:

- `trace-leaky`: the leaky program. `run` returns
  `{"program": "leaky", "faults": [...]}`, the page numbers of all faults in
  order.
- `count-leaky`: the same program, but `run` returns only how many faults
  happened: `{"program": "leaky", "faultCount": n}`.
- `trace-oblivious`: the data-oblivious rewrite, which squares and multiplies at
  all 64 bit positions. `run` returns `{"program": "oblivious", "faults": [...]}`.

## Your program

Write `def adversary(oracle) -> int:`.

- Call `oracle.run` at most once in a game. Give it a dict with exactly the
  keys `"e0"` and `"e1"`. Each value is a decimal string below 2^64, with no
  leading zeros: `"0"`, `"13"` and `"18446744073709551615"` are allowed;
  `13`, `"013"` and `"18446744073709551616"` are refused.
- Return `0` or `1`. `True` and `False` count as `1` and `0`.
- The oracle has the method `run` and nothing else. Your program never
  receives the hidden bit, the base, the modulus or the result.
- A refused call, a second call, a wrong answer type or an error in your
  program ends the whole run, even if your program catches the error. This is
  the same rule as on the page, where it ends the batch.
- A program that starts with `async def adversary(oracle)` must write
  `view = await oracle.run(...)`, as on the page.
- Python prints page numbers in decimal: `0x412` and `1042` are the same
  number. The byte helpers `hex`, `xor`, `blocks`, `concat`, `equal` and
  `complement` are in scope as on the page, so `hex` here turns hexadecimal
  text into bytes; write `f"{page:#x}"` to show a page number in hexadecimal.

The page also stops a game after 4 seconds; the kit has no time limit.

## Results

`run_game.py` prints the number of correct guesses, the success rate, the
advantage `2 × success − 1` and their 95% Wilson intervals. With 20 games or
fewer it also prints each game. Predictions for the worked programs:

- `multiply_page.py` against `trace-leaky` and `fault_count.py` against
  `count-leaky`: success exactly 1.
- `same_weight_count.py` against `count-leaky`, and every program against
  `trace-oblivious`: success probability 1/2. A run gives a rate near 50%, not
  exactly 50%.

## What is in the kit

- `run_game.py`: plays fresh games and counts the wins.
- `labkit/game.py`: the game itself, with the same rules and messages as the
  page.
- `oracle.py`: makes a fresh game.
- `starters/adversary.py`: the page's starter program.
- `solutions/`: the page's worked programs.
- `fixtures/vectors.json`: fault lists that the page's tests and the kit's
  tests both check.
- `tests/test_kit.py`: tests of the game, the oracle and `run_game.py`.

The kit runs your program in the same Python process, so it cannot stop a
program from reading the kit's own memory (for example through the call
stack). Measure your attack on the page. The kit never writes hidden bits,
bases, moduli or results to a file, a link or persistent storage.
