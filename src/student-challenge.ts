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
    # Exponent 2 is binary 10 and exponent 3 is binary 11.
    # After the leading 1 bit, the enclave squares for every bit and
    # also multiplies for every 1 bit. multiply() is on page 0x412.
    view = oracle.run({"e0": "2", "e1": "3"})
    # Only exponent 3 makes a fault on the multiply page.
    return 1 if 0x412 in view["faults"] else 0
`;

export const FAULT_COUNT_ATTACK = `async function attack(oracle) {
  const view = await oracle.run({ e0: '2', e1: '3' });
  return view.faultCount > 5 ? 1 : 0;
}`;

export const PYTHON_FAULT_COUNT_ATTACK = `def adversary(oracle) -> int:
    # Exponent 2 (binary 10) gives 5 faults. Exponent 3 (binary 11) gives 7:
    # its extra 1 bit adds one move to the loop page and one to the multiply page.
    view = oracle.run({"e0": "2", "e1": "3"})
    return 1 if view["faultCount"] > 5 else 0
`;

export const SAME_WEIGHT_COUNT_ATTACK = FAULT_COUNT_ATTACK
  .replace("run({ e0: '2', e1: '3' })", "run({ e0: '5', e1: '6' })")
  .replace('view.faultCount > 5', 'view.faultCount > 9');

export const PYTHON_SAME_WEIGHT_COUNT_ATTACK = `def adversary(oracle) -> int:
    # 5 is binary 101 and 6 is binary 110: the same length and two 1 bits each.
    # Both give 9 faults, so this test can only guess.
    view = oracle.run({"e0": "5", "e1": "6"})
    return 1 if view["faultCount"] > 9 else 0
`;

const starter = `async function attack(oracle) {
  const view = await oracle.run({ e0: '1', e1: '2' });
  void view;
  return 0;
}`;

export const PYTHON_STARTER = `def adversary(oracle) -> int:
    # Two exponents as decimal text, below 2^64.
    view = oracle.run({"e0": "1", "e1": "2"})
    # The enclave ran e0 (hidden bit 0) or e1 (bit 1).
    # view holds what the operating system saw:
    # view["faults"]: the fault page numbers, or
    # view["faultCount"]: their number (count game).
    # TODO: return 0 if you think e0 ran, 1 if e1 ran.
    return 0
`;

const apiHint = 'async function attack(oracle) returns 0 or 1. await oracle.run({ e0, e1 }) accepts two decimal strings below 2^64 and returns one OS view.';
const pythonApiHint = 'def adversary(oracle) -> int: return 0 (e0 ran) or 1 (e1 ran). Call oracle.run({"e0": "2", "e1": "3"}) at most once; each exponent is decimal text below 2^64. It returns {"program": ..., "faults": [page numbers]} or, in the count game, {"program": "leaky", "faultCount": n}.';

/** The shared quick reference names other games' oracles; these lines describe this one. */
const QUICK_REFERENCE: readonly [string, string][] = [
  ['Follow the starter', 'Your function is <code>def adversary(oracle) -&gt; int</code>. It returns <code>1</code> if you think e1 ran, or <code>0</code> if you think e0 ran. <code>True</code> and <code>False</code> count as 1 and 0.'],
  ['Synchronous functions', 'Call the oracle without <code>await</code>: <code>view = oracle.run({"e0": "2", "e1": "3"})</code>. Then <code>view["faults"]</code> is the list of fault page numbers, or <code>view["faultCount"]</code> is their number in the count game. A program that starts with <code>async def</code> must write <code>await oracle.run(...)</code>.'],
  ['Return shapes', 'Page numbers are ordinary integers: <code>0x412</code> and <code>1042</code> are the same number. To show one in hexadecimal, write <code>f"{page:#x}"</code>; here the name <code>hex</code> is a byte helper.'],
  ['Bytes:', ''],
  ['Helpers:', ''],
  ['Compare bytes', ''],
];

function adaptQuickReference(panel: HTMLElement): void {
  for (const item of panel.querySelectorAll<HTMLLIElement>('#student-python-reference li')) {
    const text = item.textContent ?? '';
    const match = QUICK_REFERENCE.find(([start]) => text.startsWith(start));
    if (!match) continue;
    if (match[1]) {
      item.innerHTML = match[1];
      item.dataset.labReference = 'enclave-breach';
    } else item.remove();
  }
}

type Extension = NonNullable<NonNullable<StudentExercise<0 | 1>['worked']>['extension']>;

function exercise(
  id: string,
  mode: TraceMode,
  label: string,
  description: string,
  inputHint: string,
  question: string,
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
      explanation: 'Each game draws a new hidden bit, modulus and base. Success rate = correct guesses ÷ games. Advantage = 2 × success rate − 1: 0 means guessing, 1 means always right, and in a small batch it can be below 0. The 95% interval is the Wilson interval for the success rate, converted to advantage in the same way.',
    },
    card: withReading('challenge', {
      construction: label,
      game: 'You choose e0 and e1. The enclave runs one of them. You get only what the operating system sees, and you return 0 or 1.',
      budget: 'One call of oracle.run in each game. Your program never sees the hidden bit, the base, the modulus or the result of the computation.',
      predict: question,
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
    'The operating system sees the page number of every fault while the enclave runs one of your two exponents.',
    'oracle.run returns {"program": "leaky", "faults": [...]}: the page numbers of all faults, in order. The pages are caller 0x40f, loop 0x410, square 0x411, multiply 0x412 and data 0x500.',
    'Which two exponents give different fault lists? What success rate can your program reach with them?',
    'Success exactly 1, advantage 1: exponent 2 never touches the multiply page, while exponent 3 always does.',
    'multiply() has its own page, 0x412. The leaky program calls it only for a 1 bit after the leading one, so exponent 3 (binary 11) makes a fault on page 0x412 and exponent 2 (binary 10) never does. The operating system never reads enclave memory: the page numbers alone give the answer. The oblivious rewrite calls multiply() at every bit position, so this test stops working there.',
    MULTIPLY_PAGE_ATTACK,
    PYTHON_MULTIPLY_PAGE_ATTACK,
  ),
  exercise(
    'count-leaky',
    'count-leaky',
    'Leaky square-and-multiply: fault count only',
    'Here the operating system learns only how many faults happened, not which pages or in which order.',
    'oracle.run returns {"program": "leaky", "faultCount": n}. The rules are the same as in the full-trace game.',
    'Which pairs of exponents give different fault counts? Which success rate do you expect for such a pair, and for a pair with equal counts?',
    'Success exactly 1, advantage 1: exponent 2 gives 5 faults and exponent 3 gives 7.',
    'The count depends on the number of bits and on the number of 1 bits (the Hamming weight). Exponent 2 gives 5 faults and exponent 3 gives 7, so the count tells them apart. It cannot tell apart two exponents with the same length and the same number of 1 bits.',
    FAULT_COUNT_ATTACK,
    PYTHON_FAULT_COUNT_ATTACK,
    {
      source: SAME_WEIGHT_COUNT_ATTACK,
      pythonSource: PYTHON_SAME_WEIGHT_COUNT_ATTACK,
      title: 'Control: same length and Hamming weight',
      prediction: 'Success probability exactly 1/2, advantage 0: exponents 5 and 6 both give 9 faults. A batch gives a rate near 50%, not exactly 50%.',
      explanation: '5 is binary 101 and 6 is binary 110. Their full traces put square and multiply in a different order, but both have 9 faults, so the count alone cannot tell them apart.',
    },
  ),
  exercise(
    'trace-oblivious',
    'trace-oblivious',
    'Data-oblivious rewrite: full width-64 trace',
    'The rewritten program squares and multiplies at all 64 bit positions, then keeps the right value with arithmetic instead of a branch.',
    'oracle.run returns {"program": "oblivious", "faults": [...]}: the page numbers of all faults, in order.',
    'Does the fault list of the oblivious program change with the exponent? What success rate can any program reach?',
    'Success probability exactly 1/2, advantage 0: every exponent below 2^64 gives the same page faults in this model. A batch gives a rate near 50%, not exactly 50%.',
    'Every exponent below 2^64 gives the same 259 faults, so page 0x412 is always in the list and this test always answers 1. That is right only when the hidden bit is 1, in half of the games.',
    MULTIPLY_PAGE_ATTACK,
    PYTHON_MULTIPLY_PAGE_ATTACK,
  ),
];

export function mountTraceChallenge(panel: HTMLElement): void {
  mountStudentWorkspace(panel, {
    exercises: traceExercises,
    kind: 'Distinguish',
    level: 'Intermediate',
    goal: 'Play the operating system: write a Python program that tells which of two exponents the enclave ran, using only its page faults.',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    intro: 'You play the untrusted operating system. You choose two exponents. The enclave secretly picks one of them and runs it, and you see only the pages it touched. Three versions show how much a full trace, a fault count and the oblivious rewrite give away.',
    rules: 'In each game the page draws a new hidden bit (0 or 1, each with chance 1/2), a new odd 64-bit modulus and a new base. Your program may call oracle.run once, with two exponents written as decimal text below 2^64. The enclave runs e0 if the bit is 0, or e1 if it is 1. Return 0 if you think e0 ran, or 1 if you think e1 ran. A refused call, a second call, a wrong return value, an error or a timeout stops the whole batch.',
    worlds: [
      { label: 'b = 0', title: 'e0 runs', description: 'The view you get comes from the first exponent, e0.' },
      { label: 'b = 1', title: 'e1 runs', description: 'The view you get comes from the second exponent, e1.' },
    ],
    runtimeHint: 'Each game runs your program again from the start, with a new hidden bit, base and modulus. Python runs in a separate worker. A game that takes longer than 4 seconds stops the worker; the next Run starts a new one.',
    traceHint: 'The record shows the exponents you sent and the start of the fault list the operating system saw (the first 12 pages). It never shows the base, the modulus or the result of the computation.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Before you load the worked program, write down by hand the fault lists for exponents 2 and 3, using the page layout in the tab “The OS view”.',
        'With the fault count only, find one pair of exponents that the count tells apart and one pair that it cannot tell apart.',
        'Run the same multiply-page program against the oblivious rewrite. Does the 95% interval for the advantage contain 0?',
        'Explain why the oblivious result holds only for this model, where the operating system sees page numbers and nothing else.',
      ],
      handIn: 'Hand in your Python programs, your predictions, the measured success rates with their 95% intervals, and one paragraph on the difference between hiding memory contents and hiding which pages are used.',
      link: { href: 'https://github.com/systemslibrarian/crypto-lab-enclave-breach/blob/main/docs/attack-challenge.md', label: 'Instructor and student worksheet' },
    },
    defaultTrials: 100,
    maxTrials: 1000,
    pythonKit: { href: 'enclave-breach-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'enclave-breach-page-trace-experiment.json',
    onMount: adaptQuickReference,
  });
}
