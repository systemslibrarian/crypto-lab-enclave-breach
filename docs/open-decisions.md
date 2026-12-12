# Open decisions — Enclave Breach

**Status: resolved 2026-12-11 (option A).** The owner approved the
recommendation. This file keeps the record of the decision. Source of the blocker: `tools/challenge-manifest.json` in
the crypto-lab hub repo (`accuracy.blocker` for `enclave-breach`).

## 1. Exponent 0 vs 1, and a fully lost trace

The blocker covers two related recovery claims in the leaky program's panel.

**Behavior (a): exponents 0 and 1 are reported as indistinguishable.** The
recovery says "the exponent is 0 or 1 — the trace has nothing to tell them
apart". The full page traces do differ in this model: exponent 0 returns before
the loop page is touched, and exponent 1 touches it.

| Exponent | Fault trace (pages) |
|---|---|
| 0 | `[1039, 1280, 1039]` (caller, data, caller) |
| 1 | `[1039, 1280, 1040, 1039]` (caller, data, loop, caller) |

Recovery decodes only the square/multiply tokens and drops the loop page, so it
cannot see the difference. `claims.md` repeats the claim ("Exponents 0 and 1
give the same empty trace").

**Behavior (b): a fully lost trace still reports one known bit.** When the
selected loss removes every fault, recovery returns `partial` with bits `"1"`
and says "these leading bits are certain". The leading 1 is certain only if the
exponent is nonzero, which the empty observation cannot show. Reproduced for
exponents 0 and 1 by truncating their whole traces.

**Where.**
- `src/attack/recover.ts:31`: the "0 or 1" empty-trace claim.
- `src/attack/recover.ts:46`: `partial` always prepends `1`.
- `src/os/observer.ts:20–27`: `tokens` keeps only square/multiply pages.
- `src/enclave/modexp.ts:27–32`: exponent 0 returns before `LAYOUT.loop` is touched.
- `src/ui/recoverPanel.ts:18`: loss options (all, last 3, last 12). Short traces can lose everything.
- `claims.md:13`: the interpretation-limit cell.

**Options.**

A. **Use the full page trace (the blocker's proposal).** When the trace is
complete and has no S/M tokens, check whether the loop page appears: no loop
page means exponent 0, and a loop page means exponent 1. When the observation
holds no loop page (all faults lost, or cut before the loop), report zero known
bits instead of `"1"`. Update `claims.md`. Leave the schedules, the vectors and
the Challenge predictions unchanged.
*For students:* the recovery is exact for every complete leaky trace. It also
shows a real point from Xu et al.: pages other than square/multiply leak too.
The lost-trace case now says honestly that nothing is known.

B. **Keep token-only decoding, but correct the wording.** State that the
*square/multiply tokens* cannot separate 0 from 1 (though the page trace can),
and report zero known bits when no loop page survives.
*For students:* accurate, but it leaves a recoverable bit on the table. It
teaches the narrower "S/M decoding" view of the attack.

C. **Change only the lost-trace case.** Fix (b) and leave (a) as it is.
*For students:* removes the false "certain" bit. The 0-vs-1 claim stays false
in this model.

**Resolution.** Option A was implemented in `src/attack/recover.ts`. A complete leaky trace with no loop page recovers exponent 0, and one with the loop page but no square or multiply recovers exponent 1. A trace cut before the loop page returns zero known bits, shown as "(none)". The recovery panel shows the reason as a note. `claims.md` and the README were updated. New unit tests (`src/enclave/enclave.test.ts`) and claims tests (`e2e/claims.spec.ts`) cover exponents 0 and 1 and the lost-trace case. Schedules, vectors and the Challenge predictions are unchanged.

**Recommendation (as recorded).** A. It makes every recovery statement true for the model as
built, and it is the stronger lesson (any page, not just the arithmetic, can
leak). The Challenge is unaffected. Its worked programs use exponents 2/3 and
5/6, and its count modes already treat 0 and 1 as different (3 vs 4 faults).
