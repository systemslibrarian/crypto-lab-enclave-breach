# Enclave Breach Challenge kit

This dependency-free Python 3.11+ kit mirrors the browser’s full-trace,
fault-count and width-64 oblivious distinguishing games.

```bash
python run_game.py solutions/multiply_page.py --mode trace-leaky --trials 100
python run_game.py solutions/fault_count.py --mode count-leaky --trials 100
python run_game.py solutions/same_weight_count.py --mode count-leaky --trials 100
python run_game.py solutions/multiply_page.py --mode trace-oblivious --trials 100
python -m unittest discover -s tests
```

Write `def adversary(oracle) -> int:`. Call `oracle.run({"e0": str,
"e1": str})` exactly once with two decimal exponents below 2^64. Return `0`
if you think `e0` ran or `1` for `e1`. Depending on the selected game, the
response contains either the full page-fault list or only its count.

Every trial draws a fresh fair bit, odd 64-bit modulus and base. The full trace
and unequal-count worked programs have exact success 1. The 5-versus-6 count
control and every oblivious-trace program have success 1/2 in the game; a
finite run fluctuates around that value.

The helpers `hex`, `bytes`, `xor`, `blocks`, `concat`, `equal`, and
`complement` are in scope (`bytes` is Python’s built-in constructor). The kit
never writes hidden bits, arithmetic inputs, randomness or secret-bearing
results to links or persistent storage.
