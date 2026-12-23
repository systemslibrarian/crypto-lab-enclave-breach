/**
 * Side-channel distinguishing challenger. Expected outcomes come from the
 * published schedule (square for every bit after the leading 1, multiply for
 * every 1 bit) and from the lab's own recovery attack, not from the challenger.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createTraceChallenge, osView, type TraceMode, type TracePlatform } from './trace-challenge';
import { recover } from './recover';
import { seededBytes } from '../testing/seeded';
import {
  FAULT_COUNT_ATTACK,
  MULTIPLY_PAGE_ATTACK,
  PYTHON_FAULT_COUNT_ATTACK,
  PYTHON_MULTIPLY_PAGE_ATTACK,
  PYTHON_SAME_WEIGHT_COUNT_ATTACK,
  PYTHON_STARTER,
  SAME_WEIGHT_COUNT_ATTACK,
  traceExercises,
} from '../student-challenge';

type Program = (oracle: { run: (x: unknown) => Promise<unknown> }) => Promise<0 | 1>;
const compile = (source: string): Program => new Function(`return (${source});`)() as Program;

function scripted(bitByte: number): TracePlatform {
  let call = 0;
  return { randomBytes: (n) => (call++ === 0 ? new Uint8Array([bitByte]) : new Uint8Array(n).fill(0x5a)) };
}
async function rate(mode: TraceMode, source: string, games: number, seed: number): Promise<number> {
  const program = compile(source);
  let wins = 0;
  for (let g = 0; g < games; g++) {
    const game = await createTraceChallenge(mode, { randomBytes: seededBytes(seed + g) });
    wins += Number((await game.finish(game.parseResult(await program(game.oracles as never)))).won);
  }
  return wins / games;
}

describe('side-channel game mechanics', () => {
  it('reproduces the shared browser/Python OS-view fixtures', () => {
    const fixtures = JSON.parse(readFileSync('python/fixtures/vectors.json', 'utf8')) as {
      name: string;
      mode: TraceMode;
      exponent: string;
      view: unknown;
    }[];
    for (const fixture of fixtures) {
      expect(osView(fixture.mode, BigInt(fixture.exponent), 7n, 101n), fixture.name).toEqual(fixture.view);
    }
  });

  it('returns the OS view of e_b for the bit drawn from one random byte', async () => {
    for (const [bitByte, bit] of [[0x20, 0], [0x21, 1]] as const) {
      const game = await createTraceChallenge('trace-leaky', scripted(bitByte));
      const view = (await game.oracles.run({ e0: '13', e1: '22' })) as { program: 'leaky'; faults: number[] };
      const rec = recover({ program: 'leaky', width: null, faults: view.faults });
      expect(rec.kind).toBe('recovered');
      if (rec.kind === 'recovered') expect(rec.exponent).toBe(bit === 0 ? 13n : 22n);
      expect((await game.finish(bit)).won).toBe(true);
    }
  });

  it('count mode reveals only the number of faults', async () => {
    const game = await createTraceChallenge('count-leaky', scripted(1));
    const view = (await game.oracles.run({ e0: '2', e1: '3' })) as Record<string, unknown>;
    expect(Object.keys(view).sort()).toEqual(['faultCount', 'program']);
    expect(view.faultCount).toBe(7);
    expect(osView('count-leaky', 2n, 7n, 101n)).toEqual({ program: 'leaky', faultCount: 5 });
    expect(osView('count-leaky', 5n, 7n, 101n)).toEqual(osView('count-leaky', 6n, 7n, 101n));
  });

  it('the oblivious trace is the same for every exponent below 2^64', () => {
    const ref = osView('trace-oblivious', 0n, 3n, 1000003n);
    for (const e of [1n, 2n, 3n, 12345n, (1n << 63n) + 7n, (1n << 64n) - 1n]) expect(osView('trace-oblivious', e, 5n, 99991n)).toEqual(ref);
    expect('faults' in ref && ref.program === 'oblivious').toBe(true);
  });

  it('refuses exponents of 2^64 and above, and the failure is fatal', async () => {
    const game = await createTraceChallenge('trace-oblivious');
    await expect(game.oracles.run({ e0: '1', e1: '18446744073709551616' })).rejects.toThrow('e1 must be below 2^64.');
    expect(() => game.parseResult(0)).toThrow('e1 must be below 2^64.');
  });

  it('runs the enclave once per game', async () => {
    const game = await createTraceChallenge('trace-leaky');
    await game.oracles.run({ e0: '1', e1: '2' });
    await expect(game.oracles.run({ e0: '1', e1: '2' })).rejects.toThrow('This game runs the enclave once.');
  });

  it('rejects a result while a run is outstanding', async () => {
    const game = await createTraceChallenge('trace-leaky');
    const call = game.oracles.run({ e0: '1', e1: '2' });
    expect(() => game.finish(0)).toThrow('Await every oracle query before returning an answer.');
    await call.catch(() => undefined);
  });

  it('both worlds give identical representations and identical exact errors', async () => {
    const bads: unknown[] = [null, { e0: 1, e1: 2 }, { e0: '01', e1: '2' }, { e0: '1' }, { e0: '1', e1: '2', x: '3' }, { e0: '-1', e1: '2' }];
    const seen: string[][] = [[], []];
    for (const bit of [0, 1] as const) {
      for (const mode of ['trace-leaky', 'count-leaky'] as const) {
        const ok = await createTraceChallenge(mode, scripted(bit));
        const v = (await ok.oracles.run({ e0: '5', e1: '6' })) as Record<string, unknown>;
        seen[bit].push(JSON.stringify(Object.keys(v).sort()), Object.prototype.toString.call(v.faults ?? v.faultCount));
      }
      for (const bad of bads) {
        const game = await createTraceChallenge('trace-leaky', scripted(bit));
        seen[bit].push(await game.oracles.run(bad).then(() => 'accepted', (e: Error) => `${e.name}: ${e.message}`));
      }
    }
    expect(seen[0]).toEqual(seen[1]);
  });
});

describe('worked programs meet the predictions', () => {
  it('full leaky trace: the multiply-page test wins every game', async () => {
    expect(await rate('trace-leaky', MULTIPLY_PAGE_ATTACK, 200, 1)).toBe(1);
  });
  it('fault count: exponents 2 and 3 are always told apart', async () => {
    expect(await rate('count-leaky', FAULT_COUNT_ATTACK, 200, 1000)).toBe(1);
  });
  it('fault count: exponents 5 and 6 fall to 1/2', async () => {
    const s = await rate('count-leaky', SAME_WEIGHT_COUNT_ATTACK, 1000, 5000);
    expect(s).toBeGreaterThan(0.43);
    expect(s).toBeLessThan(0.57);
  });
  it('oblivious trace: the multiply-page test falls to 1/2', async () => {
    const s = await rate('trace-oblivious', MULTIPLY_PAGE_ATTACK, 1000, 9000);
    expect(s).toBeGreaterThan(0.43);
    expect(s).toBeLessThan(0.57);
  });
});

describe('win rule parts, limits and the post-game record', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('accepts only the answers 0 and 1, and a refused answer ends the game', async () => {
    for (const bad of [2, -1, '1', true, null, 1.5, [1]]) {
      const game = await createTraceChallenge('trace-leaky', scripted(1));
      expect(() => game.parseResult(bad), String(bad)).toThrow('Return exactly 0 (e0 ran) or 1 (e1 ran).');
      await expect(game.oracles.run({ e0: '2', e1: '3' })).rejects.toThrow('Return exactly 0 (e0 ran) or 1 (e1 ran).');
    }
    const game = await createTraceChallenge('trace-leaky', scripted(1));
    expect(game.parseResult(1)).toBe(1);
    expect(game.parseResult(0)).toBe(0);
  });

  it('accepts exponents 0 through 2^64 - 1 written in canonical decimal, and nothing else', async () => {
    for (const value of ['0', '1', '18446744073709551615']) {
      const game = await createTraceChallenge('trace-leaky', scripted(1));
      const view = await game.oracles.run({ e0: '2', e1: value }).catch((error: Error) => error.message);
      expect(view, value).toEqual(osView('trace-leaky', BigInt(value), 7n, 101n));
    }
    for (const [value, message] of [
      ['01', 'e1 must be a decimal string'], ['', 'e1 must be a decimal string'], [' 1', 'e1 must be a decimal string'],
      ['1\n', 'e1 must be a decimal string'], ['1'.repeat(21), 'e1 must be a decimal string'], ['0x10', 'e1 must be a decimal string'],
      ['18446744073709551616', 'e1 must be below 2^64.'], ['99999999999999999999', 'e1 must be below 2^64.'],
    ] as const) {
      const game = await createTraceChallenge('trace-leaky', scripted(1));
      await expect(game.oracles.run({ e0: '2', e1: value }), JSON.stringify(value)).rejects.toThrow(message);
    }
  });

  it('scores a game once and closes it', async () => {
    const game = await createTraceChallenge('trace-leaky', scripted(0));
    expect((await game.finish(0)).won).toBe(true);
    expect(() => game.finish(0)).toThrow('This game is already closed.');
    await expect(game.oracles.run({ e0: '2', e1: '3' })).rejects.toThrow('This game is already closed.');
  });

  it('draws the hidden bit, modulus and base with crypto.getRandomValues', async () => {
    const spy = vi.spyOn(globalThis.crypto, 'getRandomValues');
    await createTraceChallenge('trace-leaky');
    expect(spy.mock.calls.map(([array]) => (array as Uint8Array).length)).toEqual([1, 8, 8]);
  });

  it('records the exponents and the public view only, and explains the result', async () => {
    for (const [bitByte, guess, title, detail] of [
      [1, 1, 'Correct guess', 'Your guess was 1; the enclave ran e1.'],
      [0, 1, 'Incorrect guess', 'Your guess was 1; the enclave ran e0.'],
    ] as const) {
      const game = await createTraceChallenge('trace-leaky', scripted(bitByte));
      await game.oracles.run({ e0: '2', e1: '3' });
      const outcome = await game.finish(guess);
      expect(outcome).toMatchObject({ won: guess === (bitByte & 1), title, detail, record: { construction: 'trace-leaky' } });
      const expected = bitByte & 1 ? '7 faults: 0x40f 0x500 0x410 0x411 0x410 0x412 0x40f' : '5 faults: 0x40f 0x500 0x410 0x411 0x40f';
      expect(outcome.queries).toEqual([{ method: 'run', input: 'e0=2 e1=3', output: expected }]);
    }
    const oblivious = await createTraceChallenge('trace-oblivious', scripted(1));
    await oblivious.oracles.run({ e0: '5', e1: '6' });
    const [entry] = (await oblivious.finish(1)).queries;
    expect(entry!.output).toBe('259 faults: 0x40f 0x500 0x410 0x411 0x410 0x412 0x410 0x411 0x410 0x412 0x410 0x411 …');
    const count = await createTraceChallenge('count-leaky', scripted(1));
    await count.oracles.run({ e0: '5', e1: '6' });
    expect((await count.finish(1)).queries[0]!.output).toBe('9 faults');
    // The scripted modulus and base (from bytes 0x5a) never appear in the record.
    const mod = 0x5a5a5a5a5a5a5a5an | 1n | (1n << 63n);
    const base = 2n + (0x5a5a5a5a5a5a5a5an % (mod - 3n));
    const game = await createTraceChallenge('trace-leaky', scripted(1));
    await game.oracles.run({ e0: '2', e1: '3' });
    const record = JSON.stringify(await game.finish(1));
    for (const secret of [mod, base]) for (const radix of [10, 16]) expect(record).not.toContain(secret.toString(radix));
  });

  it('the Python kit carries the page\'s own starter and worked programs', () => {
    expect(readFileSync('python/starters/adversary.py', 'utf8')).toBe(PYTHON_STARTER);
    expect(readFileSync('python/solutions/multiply_page.py', 'utf8')).toBe(PYTHON_MULTIPLY_PAGE_ATTACK);
    expect(readFileSync('python/solutions/fault_count.py', 'utf8')).toBe(PYTHON_FAULT_COUNT_ATTACK);
    expect(readFileSync('python/solutions/same_weight_count.py', 'utf8')).toBe(PYTHON_SAME_WEIGHT_COUNT_ATTACK);
    for (const exercise of traceExercises) {
      expect(exercise.python?.starter).toBe(PYTHON_STARTER);
      expect(exercise.card?.predict, exercise.id).toMatch(/\?$/);
    }
  });
});
