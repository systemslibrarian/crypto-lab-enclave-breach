# Challenge: which exponent did the enclave use?

This worksheet accompanies the live **Challenge** tab. Students write Python
against the same modelled page-fault oracle used by the exhibits and the
downloadable home-practice kit.

## Game contract

1. A trial samples a fair bit `b`, a fresh odd 64-bit modulus and a fresh base.
2. `def adversary(oracle) -> int:` calls `oracle.run({"e0": str, "e1": str})`
   at most once. Both strings must be canonical decimal exponents below 2^64.
3. The challenger runs the selected exponent. It returns a dictionary with the
   public program label and either the full ordered fault list or its count.
4. The adversary returns the Python integer `0` or `1` (`True` and `False`
   count as `1` and `0`). Success means that value equals `b`. Malformed
   calls, a second call (also when the program catches the error), any other
   return value, exceptions and timeouts end the batch without being scored
   as guesses.

The full-trace and count games use the lab’s existing leaky
square-and-multiply schedule. The oblivious game always squares and multiplies
at all 64 positions. No arithmetic result, exponent, hidden bit, base, modulus
or random state is returned or written into a share link.

Success rate is correct guesses divided by completed independent trials. The
chance baseline is 1/2. The displayed distinguishing advantage is `2p - 1`,
including negative finite-sample estimates. The 95% interval is Wilson’s
success interval transformed by the same formula.

## Predictions derived before implementation

| Program | View | Predicted success | Predicted advantage |
|---|---|---:|---:|
| choose 2 and 3; answer 1 exactly when page 0x412 appears | full leaky trace | 1 | 1 |
| choose 2 and 3; answer 1 when the count exceeds 5 | fault count | 1 | 1 |
| choose 5 and 6; use only the count | fault count | 1/2 | 0 |
| any program | width-64 oblivious trace | 1/2 | 0 |

After the leading one, exponent 2 has one square and no multiply, while 3 has
one of each. Their model fault counts are therefore 5 and 7. Exponents 5 and 6
both have three bits and two one-bits, so both counts are 9 even though their
ordered operation traces differ. The oblivious schedule is identical for every
valid exponent, leaving the fair hidden bit independent of the response.

## Negative controls and interpretation

- Load the same-length, same-weight extension in the count exercise. A finite
  batch fluctuates around chance; it need not contain exactly half wins.
- Run the multiply-page program against the oblivious trace. It always guesses
  one world and therefore wins exactly when the fair bit selected that world.
- An invalid exponent, second query, wrong return type, Python exception or
  timeout aborts the run and is never counted as an ordinary wrong guess.
- These results concern this page-fault model. They do not establish constant-
  time JavaScript, a real SGX exploit or a general enclave guarantee.

## Further reading

- **What an enclave hides, the enclave program, the OS view, recovery, oblivious rewrite, Xu et al.’s example, Challenge.** Yuanzhong Xu, Weidong Cui and Marcus Peinado, “Controlled-Channel Attacks: Deterministic Side Channels for Untrusted Operating Systems,” 2015 IEEE Symposium on Security and Privacy, 2015, pp. 640–656. [doi:10.1109/sp.2015.45](https://doi.org/10.1109/sp.2015.45)
- **What an enclave hides, the OS view, scope and sources.** Victor Costan and Srinivas Devadas, “Intel SGX Explained,” Cryptology ePrint Archive, Report 2016/086, 2016. [Official source (no DOI)](https://eprint.iacr.org/2016/086)
- **Scope and sources.** Ming-Wei Shih, Sangho Lee, Taesoo Kim and Marcus Peinado, “T-SGX: Eradicating Controlled-Channel Attacks Against Enclave Programs,” Proceedings 2017 Network and Distributed System Security Symposium, 2017. [doi:10.14722/ndss.2017.23193](https://doi.org/10.14722/ndss.2017.23193)
- **Oblivious rewrite, scope and sources, Challenge.** Sajin Sasy, Sergey Gorbunov and Christopher W. Fletcher, “ZeroTrace : Oblivious Memory Primitives from Intel SGX,” Proceedings 2018 Network and Distributed System Security Symposium, 2018. [doi:10.14722/ndss.2018.23239](https://doi.org/10.14722/ndss.2018.23239)
