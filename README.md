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
9. **Further reading** — the research papers behind the lab, with verified identifiers; the four the exhibits cite keep their per-exhibit reading notes.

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

## Build & Verify

- **Unit tests (Vitest): 40 tests in 4 files**, including:
  - A. Trace KAT: exponent 0b10110101 → `SSMSMSSMSSM`, also derived in the test from the brief's rule; the full page sequence for 0b101.
  - B. 500 random 64-bit exponents: every bit rebuilt from the trace, and every result equal to a right-to-left reference.
  - C. The oblivious rewrite (w = 64): identical traces across 500 seeded exponents and 0, 1 and 2^64 − 1; 128 steps; results correct; recovery returns "no information".
  - E. Fail-closed: exponents 0 and 1 (no square or multiply; the loop page tells them apart; the oblivious run still 128 steps), a truncated trace (unknown tail; zero known bits if cut before the loop page), an exponent wider than 64 bits refused, the OS's direct read of every enclave page refused.
  - Invariant 1: the observation has exactly `program`, `width` and `faults`, and no exponent, result or branch label anywhere in it.
  - Xu et al.'s Figure 2: separate counter pages reveal both counts; a shared page reveals only the total.
- **Native Python kit: 22 tests** — the independent trace model, shared browser/Python fixtures, exact positive programs, chance controls, freshness and the `secrets` source, one-call limits, range/type checks, sticky failures, scoring once, an oracle that offers `run` and nothing else, a program process that holds no game object (searched with `gc`, the call stack and closures), caught misuse, answers and arguments converted as on the page, async programs, the 4-second limit and the `run_game.py` command.
- **Claims suite (Playwright): 26 tests** — the 11 trace/recovery/login claims; the initially visible eight-entry reading section; real Python execution and prediction checks; this game's quick reference, `True`/`False` answers and caught misuse; standard identity/order/deep links; result retirement and fresh reruns; timeout recovery; runtime-load, exception, wrong-type and oversize-share failures; source-only share import; and four Challenge accessibility states across both palettes and widths.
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

## Further Reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Origin of the controlled-channel attack.** Yuanzhong Xu, Weidong Cui and Marcus Peinado, “Controlled-Channel Attacks: Deterministic Side Channels for Untrusted Operating Systems,” 2015 IEEE Symposium on Security and Privacy, 2015, pp. 640–656. [doi:10.1109/sp.2015.45](https://doi.org/10.1109/sp.2015.45). What an enclave hides: Sections II-A and III separate memory isolation from access-pattern privacy in the controlled-channel threat model. The enclave program: Section III assumes the operating system knows the binary layout; the square-and-multiply layout here is the lab’s teaching construction, not one of the paper’s evaluated applications. The OS view: The observer learns page numbers rather than within-page offsets or memory contents. Recover the exponent: Section III-A shows how page sequences reveal private control flow; retaining only the derived square/multiply projection can discard information from the complete trace. Oblivious rewrite: Section VII motivates application-level access-pattern changes while warning that the guarantee belongs to the stated observer. Xu et al.’s example: Section III-A and Figure 2 motivate the login counters; the surrounding page sequence in a real program can reveal more than this isolated counter layout. Challenge: Section III-A, Figure 1: when two branches call functions on different code pages, the page fault shows which branch ran. Section VII: one defence is to rewrite the program so that its memory access pattern does not depend on sensitive data.
- **Intel SGX architecture.** Victor Costan and Srinivas Devadas, “Intel SGX Explained,” Cryptology ePrint Archive, Report 2016/086, 2016. [IACR ePrint 2016/086](https://eprint.iacr.org/2016/086). What an enclave hides: Sections 6.6.4 and 6.6.7 supply architectural context while showing why this browser page model is not SGX hardware. The OS view: The memory-mapping discussion shows that a real processor’s retained instruction and data pages differ from this model’s one-last-page policy. Scope and sources: Use the report for SGX architecture, memory mapping and side-channel scope, not as evidence that this browser supplies an enclave.
- **Timing attacks on modular exponentiation.** Paul C. Kocher, “Timing Attacks on Implementations of Diffie-Hellman, RSA, DSS, and Other Systems,” Advances in Cryptology — CRYPTO ’96, 1996, pp. 104–113. [doi:10.1007/3-540-68697-5_9](https://doi.org/10.1007/3-540-68697-5_9). Timing attacks on implementations of Diffie-Hellman, RSA and DSS, whose secret-key operations are modular exponentiations like the one this lab’s enclave runs; here the secret exponent is read from page faults instead of running time, and the Challenge’s count-only game, which sees only how many faults occurred, is the closest thing on this page to a timing measurement.
- **Memory side channels beyond page faults.** Wenhao Wang, Guoxing Chen, Xiaorui Pan, Yinqian Zhang, XiaoFeng Wang, Vincent Bindschaedler, Haixu Tang and Carl A. Gunter, “Leaky Cauldron on the Dark Land: Understanding Memory Side-Channel Hazards in SGX,” Proceedings of the 2017 ACM SIGSAC Conference on Computer and Communications Security (CCS 2017), 2017, pp. 2421–2434. [doi:10.1145/3133956.3134038](https://doi.org/10.1145/3133956.3134038). A systematic analysis of SGX memory side channels that identifies eight potential attack vectors from the TLB to the DRAM modules, recovers an EdDSA secret key through a new page channel that avoids frequent enclave exits, and monitors enclave code at 64-byte granularity by combining cache and DRAM channels, so the page-fault trace in The OS view is only one of the ways an untrusted system can watch an enclave’s memory use.
- **Controlled-channel attack on RSA key generation.** Samuel Weiser, Raphael Spreitzer and Lukas Bodner, “Single Trace Attack Against RSA Key Generation in Intel SGX SSL,” Proceedings of the 2018 ACM Asia Conference on Computer and Communications Security (ASIA CCS 2018), 2018, pp. 575–586. [doi:10.1145/3196494.3196524](https://doi.org/10.1145/3196494.3196524). An untrusted operating system watches the page access pattern of the binary Euclidean algorithm that checks RSA key parameters inside an Intel SGX SSL enclave and recovers the full private key from a single execution: the attack of Recover the exponent, secret-dependent branches read from the pages they touch, against real cryptographic library code.
- **Origin of oblivious execution.** Oded Goldreich and Rafail Ostrovsky, “Software Protection and Simulation on Oblivious RAMs,” Journal of the ACM 43(3), 1996, pp. 431–473. [doi:10.1145/233551.233553](https://doi.org/10.1145/233551.233553). Defines a machine as oblivious when the sequence of memory locations it accesses is equivalent for any two inputs with the same running time, and shows that any RAM program can be simulated obliviously with polylogarithmic slowdown; the Oblivious rewrite meets that definition at page level for its one program, while ZeroTrace builds general oblivious memory on SGX.
- **Controlled-channel defence with transactions.** Ming-Wei Shih, Sangho Lee, Taesoo Kim and Marcus Peinado, “T-SGX: Eradicating Controlled-Channel Attacks Against Enclave Programs,” Proceedings 2017 Network and Distributed System Security Symposium, 2017. [doi:10.14722/ndss.2017.23193](https://doi.org/10.14722/ndss.2017.23193). Scope and sources: Sections III, IV and VII describe a compiler and transaction-based mitigation for a stated page-fault attacker, not a universal no-side-channel theorem.
- **Oblivious memory on SGX.** Sajin Sasy, Sergey Gorbunov and Christopher W. Fletcher, “ZeroTrace : Oblivious Memory Primitives from Intel SGX,” Proceedings 2018 Network and Distributed System Security Symposium, 2018. [doi:10.14722/ndss.2018.23239](https://doi.org/10.14722/ndss.2018.23239). Oblivious rewrite: Sections II-B, III-A and IV-D2 use a separately engineered oblivious-memory design, illustrating why page-oblivious BigInt code is not a general constant-time claim. Scope and sources: The threat model excludes denial of service and hardware power or electromagnetic attacks; ZeroTrace is a reading extension, not code used by this lab. Challenge: A library of oblivious memory primitives for Intel SGX, built from oblivious RAM. The oblivious rewrite here is much smaller: it hides only which pages are used, in this model.

<!-- END GENERATED FURTHER READING -->

## Related Demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Attestation Gate](https://systemslibrarian.github.io/crypto-lab-attestation-gate/)
- [ORAM Vault](https://systemslibrarian.github.io/crypto-lab-oram-vault/)
- [Timing Oracle](https://systemslibrarian.github.io/crypto-lab-timing-oracle/)
- [Power Trace](https://systemslibrarian.github.io/crypto-lab-power-trace/)
- [Cold Boot](https://systemslibrarian.github.io/crypto-lab-cold-boot/)

<!-- END GENERATED RELATED DEMOS -->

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
