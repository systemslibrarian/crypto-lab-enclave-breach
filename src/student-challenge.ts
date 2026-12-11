import { mountStudentWorkspace, type StudentExercise } from 'crypto-lab-hidden-bit/experiments';
import 'crypto-lab-hidden-bit/experiments/style.css';
import { createTraceChallenge, type TraceMode } from './attack/trace-challenge';
import { withReading } from './reading';

/** Exponents 2 (binary 10) and 3 (binary 11): only 3 calls multiply. */
export const MULTIPLY_PAGE_ATTACK = `async function attack(oracle) {
  const view = await oracle.run({ e0: '2', e1: '3' });
  return view.faults.includes(0x412) ? 1 : 0;
}`;

export const PYTHON_MULTIPLY_PAGE_ATTACK = `def adversary(oracle) -> int:
    view = oracle.run({"e0": "2", "e1": "3"})
    return 1 if 0x412 in view["faults"] else 0
`;

export const FAULT_COUNT_ATTACK = `async function attack(oracle) {
  const view = await oracle.run({ e0: '2', e1: '3' });
  return view.faultCount > 5 ? 1 : 0;
}`;

export const PYTHON_FAULT_COUNT_ATTACK = `def adversary(oracle) -> int:
    view = oracle.run({"e0": "2", "e1": "3"})
    return 1 if view["faultCount"] > 5 else 0
`;

export const SAME_WEIGHT_COUNT_ATTACK = FAULT_COUNT_ATTACK
  .replace("run({ e0: '2', e1: '3' })", "run({ e0: '5', e1: '6' })")
  .replace('view.faultCount > 5', 'view.faultCount > 9');

export const PYTHON_SAME_WEIGHT_COUNT_ATTACK = `def adversary(oracle) -> int:
    view = oracle.run({"e0": "5", "e1": "6"})
    return 1 if view["faultCount"] > 9 else 0
`;

const starter = `async function attack(oracle) {
  const view = await oracle.run({ e0: '1', e1: '2' });
  void view;
  return 0;
}`;

export const PYTHON_STARTER = `def adversary(oracle) -> int:
    # Choose two decimal exponents below 2^64. The enclave runs one of them.
    view = oracle.run({"e0": "1", "e1": "2"})
    # TODO: inspect only the operating system view and return 0 for e0 or 1 for e1.
    _ = view
    return 0
`;

const apiHint = 'async function attack(oracle) returns 0 or 1. await oracle.run({ e0, e1 }) accepts two decimal strings below 2^64 and returns one OS view.';
const pythonApiHint = 'def adversary(oracle) -> int returns exactly 0 or 1. oracle.run({"e0": str, "e1": str}) may be called once and returns either {"program": str, "faults": list[int]} or {"program": "leaky", "faultCount": int}.';

type Extension = NonNullable<NonNullable<StudentExercise<0 | 1>['worked']>['extension']>;

function exercise(
  id: string,
  mode: TraceMode,
  label: string,
  description: string,
  inputHint: string,
  prediction: string,
  explanation: string,
  workedSource: string,
  pythonSource: string,
  extension?: Extension,
): StudentExercise<0 | 1> {
  return {
    id,
    label,
    description,
    inputHint,
    apiHint,
    metric: {
      kind: 'distinguishing',
      explanation: 'Each trial draws a fresh fair hidden bit, modulus and base. Success is the fraction of correct guesses; advantage is twice that rate minus one, retaining negative finite-sample estimates. The interval is Wilson’s interval for success transformed to the advantage scale.',
    },
    card: withReading('challenge', {
      construction: label,
      game: 'Choose two exponents, receive only the selected program’s operating-system view, and return which exponent ran.',
      budget: 'Exactly one awaited run call is available per trial. The hidden bit, base, modulus and arithmetic result remain private.',
      predict: prediction,
    }),
    starter,
    python: { starter: PYTHON_STARTER, apiHint: pythonApiHint },
    worked: {
      source: workedSource,
      pythonSource,
      title: mode === 'count-leaky' ? 'Choose exponents with different fault counts' : 'Test whether the multiply page appears',
      prediction,
      explanation,
      ...(extension ? { extension } : {}),
    },
    createGame: () => createTraceChallenge(mode),
  };
}

export const traceExercises: readonly StudentExercise<0 | 1>[] = [
  exercise(
    'trace-leaky',
    'trace-leaky',
    'Leaky square-and-multiply: full page-fault trace',
    'The modelled operating system sees every page number while the enclave runs one chosen exponent.',
    'Choose two decimal exponents below 2^64. A fresh fair bit selects one, and the response contains only the public program label and its ordered page-fault numbers.',
    'Success exactly 1, advantage 1: exponent 2 never touches the multiply page, while exponent 3 always does.',
    'The code pages disclose the secret-dependent branch even though the operating system never reads enclave memory.',
    MULTIPLY_PAGE_ATTACK,
    PYTHON_MULTIPLY_PAGE_ATTACK,
  ),
  exercise(
    'count-leaky',
    'count-leaky',
    'Leaky square-and-multiply: fault count only',
    'This coarser channel returns how many faults occurred but withholds their page numbers and order.',
    'The fresh experiment and one-call budget are unchanged. The response contains only the public program label and total model fault count.',
    'Success exactly 1, advantage 1: exponent 2 gives 5 faults and exponent 3 gives 7.',
    'A total count still reveals bit length and Hamming weight, but it cannot reveal the order of equal-cost schedules.',
    FAULT_COUNT_ATTACK,
    PYTHON_FAULT_COUNT_ATTACK,
    {
      source: SAME_WEIGHT_COUNT_ATTACK,
      pythonSource: PYTHON_SAME_WEIGHT_COUNT_ATTACK,
      title: 'Control: same length and Hamming weight',
      prediction: 'Success exactly 1/2, advantage 0: exponents 5 and 6 both give 9 faults.',
      explanation: 'Their full traces order square and multiply differently, but the count projection discards that order.',
    },
  ),
  exercise(
    'trace-oblivious',
    'trace-oblivious',
    'Data-oblivious rewrite: full width-64 trace',
    'The rewritten program always squares and multiplies at all sixty-four positions, then selects arithmetically.',
    'Choose any two decimal exponents below 2^64. The response contains the full trace, but that trace is the same for both possible inputs.',
    'Success exactly 1/2, advantage 0: every valid exponent produces the same page schedule in this model.',
    'The multiply-page test always guesses one world. Because the challenge bit is fair and the view is identical, finite batches fluctuate around chance.',
    MULTIPLY_PAGE_ATTACK,
    PYTHON_MULTIPLY_PAGE_ATTACK,
  ),
];

export function mountTraceChallenge(panel: HTMLElement): void {
  mountStudentWorkspace(panel, {
    exercises: traceExercises,
    kind: 'Distinguish',
    level: 'Intermediate',
    goal: 'Write the operating system’s Python distinguisher and measure what the page-fault channel reveals.',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    intro: 'Play the untrusted operating system against the enclave model. You choose two secret exponents, observe one run, and guess which exponent the enclave used. Comparing a full trace, a fault count, and the oblivious rewrite shows exactly which information each observer retains.',
    rules: 'Each independent trial samples a fair hidden bit, a fresh odd 64-bit modulus and a fresh base. Your program may call run once with exactly two decimal exponent strings below 2^64, then must return the bit 0 or 1. A malformed call, second call, wrong return type, exception or timeout aborts the batch.',
    worlds: [
      { label: 'b = 0', title: 'e0 runs', description: 'The returned operating-system view comes from the first exponent.' },
      { label: 'b = 1', title: 'e1 runs', description: 'The returned operating-system view comes from the second exponent.' },
    ],
    runtimeHint: 'Every game gets a fresh Python namespace, challenge bit, base and modulus. Python runs in a dedicated worker with an external deadline; a timeout terminates that worker, and a later Run starts clean.',
    traceHint: 'The transcript records the submitted exponent pair and a bounded summary of the public OS response. It never exports the hidden bit before scoring, arithmetic result, base, modulus or random state.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Derive the full-trace result for exponents 2 and 3 before loading the worked program.',
        'Use the count-only channel to find one pair it separates and one equal-cost pair it cannot separate.',
        'Run the same full-trace test against the oblivious rewrite and compare the measured interval with chance.',
        'Explain why this page-oblivious result belongs only to the stated model and observer.',
      ],
      handIn: 'Submit your Python programs, predictions, batch history and Wilson intervals, plus a paragraph distinguishing memory isolation from access-pattern privacy.',
      link: { href: 'https://github.com/systemslibrarian/crypto-lab-enclave-breach/blob/main/docs/attack-challenge.md', label: 'Instructor and student worksheet' },
    },
    defaultTrials: 100,
    maxTrials: 1000,
    pythonKit: { href: 'enclave-breach-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'enclave-breach-page-trace-experiment.json',
  });
}
