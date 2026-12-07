import { mountStudentWorkspace, type StudentExercise } from 'crypto-lab-hidden-bit/experiments';
import 'crypto-lab-hidden-bit/experiments/style.css';
import { createTraceChallenge, type TraceMode } from './attack/trace-challenge';

/** Exponents 2 (binary 10) and 3 (binary 11): only 3 calls multiply. */
export const MULTIPLY_PAGE_ATTACK = `async function attack(oracle) {
  const view = await oracle.run({ e0: '2', e1: '3' });   // binary 10 and 11
  // Public layout: square is on page 0x411, multiply on page 0x412.
  // Square-and-multiply skips the leading 1, then squares for every bit and
  // multiplies for every 1 bit, so only exponent 3 ever touches page 0x412.
  return view.faults.includes(0x412) ? 1 : 0;
}`;

export const FAULT_COUNT_ATTACK = `async function attack(oracle) {
  // Only the NUMBER of faults is visible now. Choose exponents whose
  // schedules have different lengths: 2 runs one square, 3 a square and a multiply.
  const view = await oracle.run({ e0: '2', e1: '3' });
  // In this model 2 gives 5 faults and 3 gives 7: each extra call adds two page changes.
  return view.faultCount > 5 ? 1 : 0;
}`;

export const SAME_WEIGHT_COUNT_ATTACK = FAULT_COUNT_ATTACK
  .replace("run({ e0: '2', e1: '3' })", "run({ e0: '5', e1: '6' })")
  .replace('view.faultCount > 5', 'view.faultCount > 9');

const starter = `async function attack(oracle) {
  // await oracle.run({ e0, e1 }): two exponents as decimal strings below 2^64.
  // The enclave runs ONE of them; you get what the operating system sees:
  // { program, faults: [page numbers in order] } or { program, faultCount }.
  // Return 0 if you think e0 ran, 1 for e1.
  const view = await oracle.run({ e0: '1', e1: '2' });
  return 0;   // replace with your own test
}`;

const apiHint = 'async function attack(oracle) → 0 or 1. await oracle.run({ e0, e1 }) → the OS view of one run: { program, faults } or { program, faultCount }.';

function exercise(id: string, mode: TraceMode, label: string, description: string, worked: StudentExercise<0 | 1>['worked']): StudentExercise<0 | 1> {
  return {
    id, label, description, apiHint, starter, worked,
    inputHint: 'One run per game. You choose both exponents (decimal strings, below 2^64); the enclave picks one with a fair hidden bit, using a fresh random base and modulus. Public page layout: caller 0x40f, loop 0x410, square 0x411, multiply 0x412, data 0x500.',
    metric: { kind: 'distinguishing' },
    createGame: () => createTraceChallenge(mode),
  };
}

export const traceExercises: readonly StudentExercise<0 | 1>[] = [
  exercise('trace-leaky', 'trace-leaky', 'Leaky square-and-multiply: the full page-fault trace',
    'The modelled OS sees the page number of every fault while the enclave computes base^e mod n with square-and-multiply, exactly as in the panels above.',
    {
      source: MULTIPLY_PAGE_ATTACK,
      title: 'Look for the multiply page',
      prediction: 'Success exactly 1, advantage 1: exponent 2 never touches page 0x412, exponent 3 always does, whatever the base and modulus.',
      explanation: 'The OS learns which code page runs, and the code page is chosen by a secret bit. That is the controlled channel of Xu, Cui and Peinado (IEEE S&P 2015): no data is read, yet the branch is visible.',
    }),
  exercise('count-leaky', 'count-leaky', 'The same program, but only the number of faults is visible',
    'A coarser channel: the OS learns how many page faults the run caused, not which pages. Think of it as a total-time measurement.',
    {
      source: FAULT_COUNT_ATTACK,
      title: 'Pick exponents whose schedules have different lengths',
      prediction: 'Success exactly 1: exponent 2 produces 5 faults and exponent 3 produces 7.',
      explanation: 'Counting still leaks, but only what changes the count: the number of squares (the bit length) and multiplies (the number of 1 bits).',
      extension: {
        source: SAME_WEIGHT_COUNT_ATTACK,
        title: 'Same length, same number of 1 bits: 5 (101) versus 6 (110)',
        prediction: 'Success exactly 1/2, advantage 0: both run square, square, multiply in a different order, and both cause 9 faults.',
        explanation: 'The count cannot tell these apart, but the full trace can (S S M versus S M S). Try the same pair in the first exercise.',
      },
    }),
  exercise('trace-oblivious', 'trace-oblivious', 'Data-oblivious rewrite: the full trace, width 64',
    'The rewrite from the panels above: for each of 64 positions it always squares, always multiplies, and selects the result arithmetically. Exponents of 2^64 and above are refused.',
    {
      source: MULTIPLY_PAGE_ATTACK,
      title: 'The multiply-page test against the oblivious program',
      prediction: 'Success exactly 1/2, advantage 0, for this program and every other: the trace is the same 128-step schedule for every exponent below 2^64.',
      explanation: 'When the sequence of pages does not depend on the secret, the controlled channel carries nothing. This is the same defence the lab’s oblivious panel shows, now tested by your own program.',
    }),
];

export function mountTraceChallenge(parent: HTMLElement): void {
  const panel = document.createElement('section');
  panel.id = 'attack-challenge';
  panel.setAttribute('aria-label', 'Student Attack Challenge');
  parent.append(panel);
  mountStudentWorkspace(panel, {
    exercises: traceExercises,
    heading: 'Attack Challenge: which exponent did the enclave use?',
    kicker: 'WRITE, PREDICT, TEST',
    intro: 'Write a JavaScript program that plays the operating system. Pick two exponents, watch the page faults of one run, and guess which exponent the enclave used. Predict your success first, then try a coarser channel and the oblivious rewrite.',
    rules: 'Each game draws a fair bit b. Your program sends { e0, e1 }; the modelled enclave runs e_b with a fresh random base and modulus and returns only what the OS observes. Return your guess for b. An invalid exponent, a second run, a missing answer, an exception or a timeout aborts the batch.',
    worlds: [
      { label: 'b = 0', title: 'e0 runs', description: 'The OS view of base^e0 mod n.' },
      { label: 'b = 1', title: 'e1 runs', description: 'The OS view of base^e1 mod n.' },
    ],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Read the page trace in the OS-view panel above and write down which pages a 1 bit adds.',
        'Write the multiply-page test, predict its success, and run it.',
        'Switch to the fault-count channel: find a pair of exponents the count separates and a pair it cannot.',
        'Run your best program on the oblivious rewrite and explain why every program now scores 1/2.',
      ],
      handIn: 'Submit your programs, predictions, exported JSON and batch history, and a paragraph on what the modelled OS can and cannot see.',
      link: { href: 'https://github.com/systemslibrarian/crypto-lab-enclave-breach/blob/main/docs/attack-challenge.md', label: 'Instructor and student worksheet' },
    },
    defaultTrials: 100,
    maxTrials: 1000,
    exportFilename: 'enclave-breach-trace-experiment.json',
  });
}
