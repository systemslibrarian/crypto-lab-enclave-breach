# Attack Challenge: which exponent did the enclave use?

Worksheet for instructors and students. The challenge is the **Attack Challenge**
tab of the live page. It runs in the shared Crypto Lab student runner
(`crypto-lab-hidden-bit`), pinned at a reviewed commit.

## The game

This is the indistinguishability game, with a side-channel trace where a
ciphertext would usually be.

1. Your program picks two exponents, e0 and e1, below 2^64.
2. The challenger draws a fair bit b. The modelled enclave computes
   base^(e_b) mod n, with a fresh random 64-bit odd modulus and base.
3. Your program receives only what the untrusted OS observes, and guesses b.

The model is this lab's own (Xu, Cui and Peinado, IEEE S&P 2015, as modelled
here). **It is not Intel SGX.**

| Exercise | What the OS sees |
|---|---|
| Leaky trace | every page-fault page number of square-and-multiply |
| Fault count | only the number of faults |
| Oblivious trace | every page number of the width-64 data-oblivious rewrite |

## Predictions, worked out before the code

All follow from the published schedule: after the leading 1, every bit costs a
square, and every 1 bit also costs a multiply.

| Program | Exercise | Predicted success |
|---|---|---|
| e0 = 2, e1 = 3; answer 1 if page 0x412 (multiply) appears | Leaky trace | exactly 1 |
| e0 = 2, e1 = 3; answer 1 if more than 5 faults | Fault count | exactly 1 (5 vs 7 faults) |
| e0 = 5 (101), e1 = 6 (110), fault count | Fault count | exactly 1/2 (both 9 faults) |
| any program | Oblivious trace | exactly 1/2 (one 128-step schedule for every e < 2^64) |

## How the checker is tested

`src/attack/trace-challenge.test.ts` checks the following:

- **The returned trace.** Feeding it to the lab's own `recover()` gives back e_b,
  and the bit is drawn from one random byte.
- **The count channel.** It returns nothing but the count.
- **The oblivious trace.** It is identical across exponents from 0 to 2^64 − 1.
- **The rules.** Exponents of 2^64 and above are refused. There is one run per game.
  Errors are fatal, and no answer is scored while a run is outstanding.
- **Both worlds.** They return identical representations and identical exact error
  strings.
- **The worked programs.** They meet the predictions on seeded games.

`npm run test:student-mutations` applies 10 mutations to the challenger. Each
breaks the success check, not the display, and each must be caught by its named
owning assertion. The evidence is in
`docs/evidence/student-challenge-mutations.json` and in each CI run's artifact.
