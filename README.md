# Enclave Breach

**Controlled-channel attack · page-fault traces · data-oblivious code**

Browser-based enclave side channels — a modelled enclave running secret-dependent code, the page-fault trace an untrusted operating system sees, and the secret rebuilt from that trace alone side by side with a data-oblivious rewrite that leaves the same trace for every secret.

## What It Is

Xu, Cui and Peinado ("Controlled-Channel Attacks: Deterministic Side Channels for Untrusted Operating Systems", IEEE S&P 2015) showed that a shielded application whose memory the operating system cannot read still leaks through **which pages** it touches: the OS controls the page tables, unmaps pages, and learns the page number of every fault — not the offset within the page (§II-A, §III).

This lab models that setting. An enclave program computes **modular exponentiation with a secret exponent** by left-to-right square-and-multiply, with `square()` and `multiply()` on different code pages. The **OS module** receives only the fault page numbers and public metadata (which program is running, and its width if it has one). The **attack module** rebuilds the exponent from that alone. A **data-oblivious rewrite** — fixed width 64, always square, always multiply, select the result by arithmetic mask — leaves the same 128-step trace for every exponent. A second exhibit re-expresses the paper's own login-counting example (§III-A, Figure 2).

The **Challenge** asks students to write that operating-system distinguisher in Python, measure the full trace and fault-count channels, and compare both with the width-64 oblivious control. The browser executes Python in a dedicated worker; the downloadable kit mirrors the same game locally.

What is real: BigInt modular exponentiation, checked against a reference by a different algorithm, and every trace on the page. What is modelled: the enclave, its pages and the OS — **this is not Intel SGX**. **Not production software — a teaching demo.**

### Exact model

- Public page layout: caller 0x40f, loop 0x410, square 0x411, multiply 0x412, data 0x500.
- The OS keeps only the most recently faulting page mapped, so every change of page is a fault; the observation is the list of fault page numbers.
- Leaky schedule: skip the leading 1 bit; for every remaining bit, square, then multiply if the bit is 1. Exponents 0 and 1 run no square or multiply.
- Oblivious schedule (w = 64): for each of the 64 positions from the top, square, multiply, then `acc = t·b + acc·(1 − b)`. Exponents of 2^64 and above are refused.

## Exhibits

1. **What an enclave hides — and what it doesn't.**
2. **The enclave program** — the code and its pages; run it on any exponent; result checked against a reference.
3. **The OS view** — the fault trace as page tokens, and the square/multiply row the OS reads off from the public layout.
4. **Recover the exponent** — the rebuilt bits beside the true bits; a truncated trace; the fixture.
5. **Oblivious rewrite** — 128 identical steps for every exponent; recovery returns "no information".
6. **Xu et al.'s own example** — counting logins by gender from data-page faults, with the counters on separate pages or on one.
7. **Scope & sources.**
8. **Challenge** — write `def adversary(oracle) -> int:` in Python and measure full-trace, count-only and oblivious games.
9. **Further reading** — the four saved-library sources behind the exhibits, with verified identifiers and per-exhibit reading notes.

## When to Use It

- To see why encrypting and isolating memory is not enough when access patterns depend on secrets.
- To see what a data-oblivious rewrite guarantees — and what it does not.
- **Do NOT** read the rewrite as constant-time code: it is page-oblivious in this model only.
- **Do NOT** draw conclusions about real SGX hardware or any product from this model.

## Live Demo

https://systemslibrarian.github.io/crypto-lab-enclave-breach/

Run modular exponentiation inside a modelled enclave, read its exponent off the page-fault trace, and rewrite it so every exponent leaves the same trace.

## What Can Go Wrong

A trusted enclave hides memory contents from the operating system, but not which pages it touches. When code takes secret-dependent branches or lookups, the OS can read the secret from the order of page faults — no bug in the encryption needed.

## Real-World Usage

- Xu, Cui and Peinado (IEEE S&P 2015) demonstrated controlled-channel attacks on FreeType, Hunspell and libjpeg running under shielding systems (§IV), and note that Intel SGX already withholds the low 12 bits of fault addresses from the OS.
- T-SGX (Shih, Lee, Kim, Peinado, NDSS 2017) runs protected code inside Intel TSX transactions so a synchronous page fault aborts the transaction before the operating system receives its faulting address; the paper's stronger analysis retains explicit access and detection assumptions.
- ZeroTrace (Sasy, Gorbunov, Fletcher, NDSS 2018) builds oblivious memory primitives on Intel SGX.

## How to Run Locally

```bash
npm ci
npm run dev          # http://localhost:5173/crypto-lab-enclave-breach/
npm test             # unit tests and KATs (Vitest)
npm run test:e2e:all # accessibility gate + claims suite (Playwright, builds first)
npm run test:python  # native Python kit and shared fixtures
npm run test:mutations
```

## Related Demos

- [Attestation Gate](https://systemslibrarian.github.io/crypto-lab-attestation-gate/) — proving what runs in an enclave.
- [ORAM Vault](https://systemslibrarian.github.io/crypto-lab-oram-vault/) — oblivious memory for secret-dependent data access.
- [Timing Oracle](https://systemslibrarian.github.io/crypto-lab-timing-oracle/), [Power Trace](https://systemslibrarian.github.io/crypto-lab-power-trace/), [Cold Boot](https://systemslibrarian.github.io/crypto-lab-cold-boot/) — other side channels.

## Build & Verify

- **Unit tests (Vitest): 40 tests in 4 files**, including:
  - A. Trace KAT: exponent 0b10110101 → `SSMSMSSMSSM`, also derived in the test from the brief's rule; the full page sequence for 0b101.
  - B. 500 random 64-bit exponents: every bit rebuilt from the trace, and every result equal to a right-to-left reference.
  - C. The oblivious rewrite (w = 64): identical traces across 500 seeded exponents and 0, 1 and 2^64 − 1; 128 steps; results correct; recovery returns "no information".
  - E. Fail-closed: exponents 0 and 1 (no square or multiply; the loop page tells them apart; the oblivious run still 128 steps), a truncated trace (unknown tail; zero known bits if cut before the loop page), an exponent wider than 64 bits refused, the OS's direct read of every enclave page refused.
  - Invariant 1: the observation has exactly `program`, `width` and `faults`, and no exponent, result or branch label anywhere in it.
  - Xu et al.'s Figure 2: separate counter pages reveal both counts; a shared page reveals only the total.
- **Native Python kit: 22 tests** — the independent trace model, shared browser/Python fixtures, exact positive programs, chance controls, freshness and the `secrets` source, one-call limits, range/type checks, sticky failures, scoring once, an oracle that offers `run` and nothing else, a program process that holds no game object (searched with `gc`, the call stack and closures), caught misuse, answers and arguments converted as on the page, async programs, the 4-second limit and the `run_game.py` command.
- **Claims suite (Playwright): 26 tests** — the 11 trace/recovery/login claims; the initially visible four-paper reading section; real Python execution and prediction checks; this game's quick reference, `True`/`False` answers and caught misuse; standard identity/order/deep links; result retirement and fresh reruns; timeout recovery; runtime-load, exception, wrong-type and oversize-share failures; source-only share import; and four Challenge accessibility states across both palettes and widths.
- **Maintenance controls: 12 tests** on the workflow, pinning and provenance, run before every build.
- **Mutation ledgers: 27 of 27 killed.** The original 11 cover the brief's four, both §4.1d bites, truncation, exponent 0, width, page granularity and accessibility. Sixteen Challenge mutations cover scoring, world selection, randomness and its crypto source, the oblivious and count adapters, the exponent limit and canonical form, one-call/sticky/pending rules, world-independent errors, the answer parser, scoring once and the game record. Every Challenge mutation changes the production entry hash, fails its named owning assertion, and restores the original hash. Evidence is in `mutations/observed.json` and `docs/evidence/student-challenge-mutations.json`.
- **Accessibility gate: 4 full-drive tests**, plus the Challenge state tests — axe-core WCAG 2.1 A/AA, arithmetic and non-text contrast, reflow at 380px, scroll-region and focus oracles over every driven state in dark and light audit palettes. Zero violations.

## Claim-to-evidence table

The full table is in [claims.md](claims.md).

## Negative claim

> The enclave's memory was never read, and its arithmetic is correct. The exponent leaked anyway, through which pages it used — and the fix is page-oblivious in this model, not constant-time.

Evidence fixture (Recover the exponent tab): memory isolation check passes, the result is correct, the exponent rebuilt from page numbers equals the secret — **MEMORY SEALED — AND THE KEY READ FROM ITS FOOTSTEPS**.

## Notes on the brief

- **Mutation D2** ("oblivious select uses a branch") is built as a branch around the multiply, which changes the page trace and is caught. A branch confined to the select itself, on one page, would *survive* in this model — the page observer cannot see it. That is the model's limit, stated on the page, not a gap in the tests.
- **Exhibit 6** reproduces Xu et al.'s own example from §III-A (Figure 2), re-expressed as a model; their FreeType, Hunspell and libjpeg attacks (§IV) are named, not rebuilt.

## Performance

Every run is a few hundred BigInt operations; everything runs on the main thread in milliseconds.

## Non-goals

Real SGX; cache attacks and transient execution (named, not built; a cache-line model is an extension point); constant-time code; attestation (see Attestation Gate); T-SGX and ZeroTrace (described, not modelled).

## Primary Sources

- **What an enclave hides, the enclave program, the OS view, recovery, oblivious rewrite, Xu et al.'s example, Challenge.** Yuanzhong Xu, Weidong Cui and Marcus Peinado, “Controlled-Channel Attacks: Deterministic Side Channels for Untrusted Operating Systems,” 2015 IEEE Symposium on Security and Privacy, 2015, pp. 640–656. [doi:10.1109/sp.2015.45](https://doi.org/10.1109/sp.2015.45) — Catalog `CL18476`; Crossref checked 2026-12-11.
- **What an enclave hides, the OS view, scope and sources.** Victor Costan and Srinivas Devadas, “Intel SGX Explained,” Cryptology ePrint Archive, Report 2016/086, 2016. [Official source (no DOI)](https://eprint.iacr.org/2016/086) — Catalog `EP2016-0086`; stable ePrint identifier checked 2026-12-11.
- **Scope and sources.** Ming-Wei Shih, Sangho Lee, Taesoo Kim and Marcus Peinado, “T-SGX: Eradicating Controlled-Channel Attacks Against Enclave Programs,” Proceedings 2017 Network and Distributed System Security Symposium, 2017. [doi:10.14722/ndss.2017.23193](https://doi.org/10.14722/ndss.2017.23193) — Catalog `CL14013`; Crossref checked 2026-12-11.
- **Oblivious rewrite, scope and sources, Challenge.** Sajin Sasy, Sergey Gorbunov and Christopher W. Fletcher, “ZeroTrace : Oblivious Memory Primitives from Intel SGX,” Proceedings 2018 Network and Distributed System Security Symposium, 2018. [doi:10.14722/ndss.2018.23239](https://doi.org/10.14722/ndss.2018.23239) — Catalog `CL4518`; Crossref checked 2026-12-11.

---

*One of the browser demos in the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*

## Challenge and Python kit

The final tab uses the shared immutable Challenge component and self-hosted
Pyodide. Students choose two exponents, receive only the modelled operating
system's full fault trace or fault count, and return a Python integer guess.

- **Full leaky trace:** the multiply-page test wins every game.
- **Fault count only:** exponents 2 and 3 have counts 5 and 7, while 5 and 6
  both have count 9 and leave a count-only program at chance.
- **Oblivious rewrite:** every valid exponent has the same page schedule, so
  every program has exact success 1/2 in the fair-bit game.

Download `enclave-breach-python-kit.zip` from the panel for `oracle.py`,
`run_game.py`, starters, worked solutions, shared fixtures and native tests.
As on the page, `run_game.py` runs the program in a separate Python process
with an oracle that offers `run` and nothing else, stops a game after 4
seconds, and ends the run at the first broken rule.
The contract, derivations and reading list are in
[docs/attack-challenge.md](docs/attack-challenge.md).
