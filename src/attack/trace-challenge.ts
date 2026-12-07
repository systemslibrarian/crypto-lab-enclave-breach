/**
 * Side-channel distinguishing game for the student Attack Challenge.
 *
 * The program picks two exponents e0 and e1. The challenger draws a fair bit b,
 * runs the modelled enclave on e_b with a fresh random base and modulus, and
 * hands the program what the untrusted OS observes. The program guesses b.
 * This is the indistinguishability game with a trace in place of a ciphertext.
 *
 *   trace-leaky     the full page-fault trace of square-and-multiply
 *   count-leaky     only the NUMBER of faults (a coarser channel)
 *   trace-oblivious the full trace of the data-oblivious rewrite (width 64):
 *                   identical for every exponent below 2^64, so any program
 *                   wins exactly half the time
 */
import type { StudentGame, StudentQuery, WireValue } from 'crypto-lab-hidden-bit/experiments';
import { runEnclave } from '../enclave/run';
import { DEFAULT_WIDTH } from '../enclave/modexp-oblivious';

export type TraceMode = 'trace-leaky' | 'count-leaky' | 'trace-oblivious';
export const TRACE_MODES: readonly TraceMode[] = ['trace-leaky', 'count-leaky', 'trace-oblivious'];
const LIMIT = 1n << 64n;

export interface TracePlatform {
  randomBytes(length: number): Uint8Array;
}
const webPlatform: TracePlatform = { randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)) };

function exponent(raw: unknown, name: string): bigint {
  if (typeof raw !== 'string' || !/^(0|[1-9][0-9]{0,19})$/.test(raw)) throw new TypeError(`${name} must be a decimal string such as "13".`);
  const value = BigInt(raw);
  if (value >= LIMIT) throw new RangeError(`${name} must be below 2^64.`);
  return value;
}

function parsePair(raw: unknown): { e0: bigint; e1: bigint } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw instanceof Uint8Array) {
    throw new TypeError('run expects { e0, e1 }: two exponents as decimal strings.');
  }
  const record = raw as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== 2 || !keys.includes('e0') || !keys.includes('e1')) throw new TypeError('run expects { e0, e1 }: two exponents as decimal strings.');
  return { e0: exponent(record.e0, 'e0'), e1: exponent(record.e1, 'e1') };
}

const bigFrom = (bytes: Uint8Array): bigint => bytes.reduce((acc, b) => (acc << 8n) | BigInt(b), 0n);

export type TraceView = { program: 'leaky' | 'oblivious'; faults: number[] } | { program: 'leaky'; faultCount: number };

/** What the OS reports for one run, in the form the program receives. */
export function osView(mode: TraceMode, e: bigint, base: bigint, mod: bigint): TraceView {
  const { observation } = runEnclave(mode === 'trace-oblivious' ? 'oblivious' : 'leaky', base, e, mod, DEFAULT_WIDTH);
  if (mode === 'count-leaky') return { program: 'leaky', faultCount: observation.faults.length };
  return { program: observation.program, faults: [...observation.faults] };
}

export async function createTraceChallenge(mode: TraceMode, platform: TracePlatform = webPlatform): Promise<StudentGame<0 | 1>> {
  if (!TRACE_MODES.includes(mode)) throw new TypeError('Unknown construction.');
  const fresh = (n: number): Uint8Array => {
    const b = platform.randomBytes(n);
    if (!(b instanceof Uint8Array) || b.length !== n) throw new Error('Random source returned an invalid byte string.');
    return b.slice();
  };
  const bit = (fresh(1)[0] & 1) as 0 | 1;
  // A fresh odd 64-bit modulus and a base below it; the trace never depends on them.
  const mod = bigFrom(fresh(8)) | 1n | (1n << 63n);
  const base = 2n + (bigFrom(fresh(8)) % (mod - 3n));
  const transcript: StudentQuery[] = [];
  let used = 0;
  let pending = 0;
  let closed = false;
  let failure: Error | undefined;
  const fail = (cause: unknown): never => {
    failure ??= cause instanceof Error ? cause : new Error('The oracle failed.');
    throw failure;
  };
  const checkOpen = (): void => {
    if (failure) throw failure;
    if (closed) throw new Error('This game is already closed.');
  };
  const parseResult = (raw: unknown): 0 | 1 => {
    checkOpen();
    if (raw !== 0 && raw !== 1) return fail(new TypeError('Return exactly 0 (e0 ran) or 1 (e1 ran).'));
    return raw;
  };
  return {
    oracles: Object.freeze({
      run: async (raw: unknown) => {
        checkOpen();
        let pair: { e0: bigint; e1: bigint };
        try {
          pair = parsePair(raw);
          if (used >= 1) throw new RangeError('This game runs the enclave once.');
          used += 1;
        } catch (error) {
          return fail(error);
        }
        pending += 1;
        try {
          await Promise.resolve();
          checkOpen();
          // Run both exponents in both worlds; only which view is returned depends on b.
          const v0 = osView(mode, pair.e0, base, mod);
          const v1 = osView(mode, pair.e1, base, mod);
          const view = bit === 1 ? v1 : v0;
          transcript.push({ method: 'run', input: `e0=${pair.e0} e1=${pair.e1}`, output: 'faults' in view ? `${view.faults.length} faults: ${view.faults.slice(0, 12).map((p) => p.toString(16)).join(' ')}${view.faults.length > 12 ? ' …' : ''}` : `${view.faultCount} faults` });
          const response: WireValue = 'faults' in view ? { program: view.program, faults: [...view.faults] } : { program: view.program, faultCount: view.faultCount };
          return response;
        } catch (error) {
          return fail(error);
        } finally {
          pending -= 1;
        }
      },
    }),
    parseResult,
    finish: (answer: 0 | 1) => {
      const guess = parseResult(answer);
      if (pending !== 0) return fail(new Error('Await every oracle query before returning an answer.'));
      closed = true;
      return {
        won: guess === bit,
        title: guess === bit ? 'Correct guess' : 'Incorrect guess',
        detail: `Your guess was ${guess}; the enclave ran e${bit}.`,
        queries: transcript.map((q) => ({ ...q })),
        distinguishing: { bit, guess },
        record: { construction: mode },
      };
    },
    dispose: () => { closed = true; },
  };
}
