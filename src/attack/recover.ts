import { modexpOblivious } from '../enclave/modexp-oblivious';
import { LAYOUT, PagedMachine } from '../enclave/model';
import { isComplete, tokens, type Observation } from '../os/observer';

/**
 * Rebuild the exponent from the OS's observation alone. The attacker knows the program
 * (it is public) but not the exponent. For the leaky program: read the S/M tokens left
 * to right — S followed by M is a 1, S alone is a 0 — and put back the leading 1 that
 * the algorithm skips. That leading 1 is known only if the loop page appears: exponent 0
 * returns before the loop is entered, so a trace without the loop page proves nothing
 * about the leading bit. The loop page also separates exponents 0 and 1, which run no
 * square or multiply at all.
 */
export type Recovery =
  | { kind: 'recovered'; bits: string; exponent: bigint; note?: string }
  | { kind: 'partial'; bits: string; note: string }
  | { kind: 'no-information'; note: string };

export function recover(obs: Observation): Recovery {
  if (obs.program === 'oblivious') {
    // The attacker can run the public program on any exponent of its choosing. If the
    // trace it saw is the same as the trace for exponent 0, the trace carries nothing.
    const m = new PagedMachine();
    modexpOblivious(m, 2n, 0n, 3n, obs.width ?? 64);
    const ref = m.faultTrace();
    const same = ref.length === obs.faults.length && ref.every((p, i) => p === obs.faults[i]);
    return same
      ? { kind: 'no-information', note: 'The trace is identical to the trace for exponent 0 — and for every other exponent below 2^w. It carries no information about the exponent.' }
      : { kind: 'partial', bits: '', note: 'This trace differs from the oblivious schedule: the program did not run as published.' };
  }
  const t = tokens(obs);
  const complete = isComplete(obs);
  const enteredLoop = obs.faults.includes(LAYOUT.loop);
  if (!enteredLoop) {
    if (complete) return { kind: 'recovered', bits: '0', exponent: 0n, note: 'No square or multiply ran, and the loop page never appears: the program returned before its loop, which happens only for exponent 0.' };
    return { kind: 'partial', bits: '', note: 'The trace was cut short before the loop page: no bit of the exponent is known, not even whether it is 0.' };
  }
  if (t.length === 0 && complete) return { kind: 'recovered', bits: '1', exponent: 1n, note: 'No square or multiply ran, but the loop page appears: the loop was entered with nothing after the leading bit, which happens only for exponent 1.' };
  let bits = '';
  let i = 0;
  while (i < t.length) {
    if (t[i] !== 'S') throw new Error(`malformed trace: a multiply at token ${i} without a square before it`);
    if (t[i + 1] === 'M') {
      bits += '1';
      i += 2;
    } else if (i + 1 < t.length || complete) {
      bits += '0';
      i += 1;
    } else {
      break; // a final S with the trace cut off: was a multiply coming? unknown
    }
  }
  if (!complete) return { kind: 'partial', bits: `1${bits}`, note: 'The trace was cut short: these leading bits are certain; the rest of the exponent, including its length, is unknown.' };
  const all = `1${bits}`;
  return { kind: 'recovered', bits: all, exponent: BigInt(`0b${all}`) };
}
