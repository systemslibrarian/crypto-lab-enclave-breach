/**
 * Student Challenge: every mutation below breaks the CHALLENGER or the
 * CHECKER (never the display), and each must be caught by a named owning
 * assertion in an executed test. Syntax, import and unrelated runtime failures
 * do not count. Adapted from crypto-lab-nonce-collision's runner of the same
 * name; the restored source must pass the same tests it passed before.
 *
 * Writes test-results/student-challenge-mutations.json as evidence.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temporary = mkdtempSync(join(tmpdir(), 'enclave-breach-challenge-mutations-'));
const CHALLENGE = "src/attack/trace-challenge.ts";
const TESTS = ["src/attack/trace-challenge.test.ts"];
const digest = (text) => createHash('sha256').update(text).digest('hex');
const productionBundle = () => {
  const entries = readdirSync(join(temporary, 'dist/assets')).filter((name) => /^index-[^.]+\.js$/.test(name));
  if (entries.length !== 1) throw new Error(`Expected one index-<hash>.js production entry, found ${entries.join(', ') || 'none'}.`);
  const file = entries[0];
  return { file, sha256: digest(readFileSync(join(temporary, 'dist/assets', file))) };
};
const originals = Object.fromEntries([CHALLENGE].map((file) => [file, readFileSync(join(root, file), 'utf8')]));
const lockedRunner = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages['node_modules/crypto-lab-hidden-bit'];

/** Each mutation names the test title that must fail with an assertion. */
const owners = {
  "inverted scorer": "returns the OS view of e_b for the bit drawn from one random byte",
  "reversed worlds": "returns the OS view of e_b for the bit drawn from one random byte",
  "fixed challenge bit": "returns the OS view of e_b for the bit drawn from one random byte",
  "oblivious exercise runs the leaky program": "oblivious trace: the multiply-page test falls to 1/2",
  "count channel leaks the full trace": "count mode reveals only the number of faults",
  "exponents of 2^64 and above accepted": "refuses exponents of 2^64 and above, and the failure is fatal",
  "second run permitted": "runs the enclave once per game",
  "forgotten sticky failure": "refuses exponents of 2^64 and above, and the failure is fatal",
  "scored with pending run": "rejects a result while a run is outstanding",
  "world-dependent error message": "both worlds give identical representations and identical exact errors",
  "any answer accepted": "accepts only the answers 0 and 1, and a refused answer ends the game",
  "2^64 - 1 refused": "accepts exponents 0 through 2^64 - 1 written in canonical decimal, and nothing else",
  "leading zeros accepted": "accepts exponents 0 through 2^64 - 1 written in canonical decimal, and nothing else",
  "game scored twice": "scores a game once and closes it",
  "secrets not from crypto randomness": "draws the hidden bit, modulus and base with crypto.getRandomValues",
  "record leaks the modulus": "records the exponents and the public view only, and explains the result",
};

/** [name, [[file, before, after], ...]] — each anchor must occur exactly once. */
const mutations = [
  ["inverted scorer", [[CHALLENGE, "won: guess === bit,", "won: guess !== bit,"]]],
  ["reversed worlds", [[CHALLENGE, "const view = bit === 1 ? v1 : v0;", "const view = bit === 0 ? v1 : v0;"]]],
  ["fixed challenge bit", [[CHALLENGE, "const bit = (fresh(1)[0] & 1) as 0 | 1;", "const bit = ((fresh(1)[0] & 0) + 1) as 0 | 1;"]]],
  ["oblivious exercise runs the leaky program", [[CHALLENGE, "runEnclave(mode === 'trace-oblivious' ? 'oblivious' : 'leaky', base, e, mod, DEFAULT_WIDTH)", "runEnclave('leaky', base, e, mod, DEFAULT_WIDTH)"]]],
  ["count channel leaks the full trace", [[CHALLENGE, "  if (mode === 'count-leaky') return { program: 'leaky', faultCount: observation.faults.length };\n", ""]]],
  ["exponents of 2^64 and above accepted", [[CHALLENGE, "if (value >= LIMIT) throw new RangeError(`${name} must be below 2^64.`);", "if (value > LIMIT * LIMIT) throw new RangeError(`${name} must be below 2^64.`);"]]],
  ["second run permitted", [[CHALLENGE, "if (used >= 1) throw", "if (used >= 2) throw"]]],
  ["forgotten sticky failure", [[CHALLENGE, "if (failure) throw failure;", "if (false) throw failure;"]]],
  ["scored with pending run", [[CHALLENGE, "if (pending !== 0) return fail(", "if (false) return fail("]]],
  ["world-dependent error message", [[CHALLENGE, "failure ??= cause instanceof Error ? cause : new Error('The oracle failed.');", "failure ??= cause instanceof Error ? Object.assign(cause, { message: cause.message + (bit === 1 ? ' ' : '') }) : new Error('The oracle failed.');"]]],
  ["any answer accepted", [[CHALLENGE, "    if (raw !== 0 && raw !== 1) return fail(new TypeError('Return exactly 0 (e0 ran) or 1 (e1 ran).'));\n    return raw;", "    return raw as 0 | 1;"]]],
  ["2^64 - 1 refused", [[CHALLENGE, "if (value >= LIMIT) throw new RangeError", "if (value >= LIMIT - 1n) throw new RangeError"]]],
  ["leading zeros accepted", [[CHALLENGE, "!/^(0|[1-9][0-9]{0,19})$/.test(raw)", "!/^([0-9]{1,20})$/.test(raw)"]]],
  ["game scored twice", [[CHALLENGE, "      closed = true;\n      return {", "      return {"]]],
  ["secrets not from crypto randomness", [[CHALLENGE, "randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n))", "randomBytes: (n) => new Uint8Array(n).map(() => Math.floor(Math.random() * 256))"]]],
  ["record leaks the modulus", [[CHALLENGE, "input: `e0=${pair.e0} e1=${pair.e1}`", "input: `e0=${pair.e0} e1=${pair.e1} m=${mod}`"]]],
];

const evidence = {
  recordedAt: new Date().toISOString(),
  baselinePassed: 0,
  baselineBuildPassed: false,
  baselineBundle: null,
  validationCommand: 'npm run build',
  sources: Object.fromEntries(Object.entries(originals).map(([file, text]) => [file, digest(text)])),
  testsSha256: Object.fromEntries(TESTS.map((file) => [file, digest(readFileSync(join(root, file), 'utf8'))])),
  runnerSha256: digest(readFileSync(fileURLToPath(import.meta.url), 'utf8')),
  sharedRunner: { resolved: lockedRunner.resolved, integrity: lockedRunner.integrity },
  mutations: [],
  restoredPassed: 0,
  restoredBundle: null,
  restored: false,
  allKilled: false,
};

function requireBuild(label) {
  const result = spawnSync('npm', ['run', 'build'], { cwd: temporary, encoding: 'utf8', timeout: 300_000, maxBuffer: 16 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(`${label} did not typecheck and build: ${result.error ?? result.stdout + result.stderr}`);
}

function runTests() {
  const reportPath = join(temporary, 'mutation-test-report.json');
  rmSync(reportPath, { force: true });
  const result = spawnSync(process.execPath, [join(root, 'node_modules/vitest/vitest.mjs'), 'run', ...TESTS, '--reporter=json', `--outputFile=${reportPath}`, '--maxWorkers=2'], {
    cwd: temporary, encoding: 'utf8', timeout: 600_000, maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  let report;
  try { report = JSON.parse(readFileSync(reportPath, 'utf8')); }
  catch { throw new Error(`Vitest did not return a test report: ${result.stderr}\n${result.stdout.slice(-1500)}`); }
  const failedAssertions = report.testResults.flatMap((file) => file.assertionResults
    .filter((test) => test.status === 'failed')
    .map((test) => ({ name: test.fullName, messages: test.failureMessages })));
  return { code: result.status, report, failedAssertions };
}

const restoreAll = () => { for (const [file, text] of Object.entries(originals)) writeFileSync(join(temporary, file), text); };
const SKIP = new Set(['node_modules', '.git', 'dist', 'test-results', 'playwright-report']);

try {
  cpSync(root, temporary, { recursive: true, filter: (src) => !SKIP.has(src.slice(root.length + 1).split(/[\\/]/)[0]) });
  symlinkSync(join(root, 'node_modules'), join(temporary, 'node_modules'), 'dir');
  requireBuild('Baseline');
  evidence.baselineBuildPassed = true;
  evidence.baselineBundle = productionBundle();
  const baseline = runTests();
  if (baseline.code !== 0 || baseline.report.numPassedTests < 1) throw new Error('Baseline tests must pass before checking mutations.');
  evidence.baselinePassed = baseline.report.numPassedTests;
  console.log(`Baseline: ${baseline.report.numPassedTests} tests passed.`);
  for (const [name, edits] of mutations) {
    restoreAll();
    for (const [file, before, after] of edits) {
      const current = readFileSync(join(temporary, file), 'utf8');
      if (current.split(before).length !== 2) throw new Error(`Mutation anchor must occur exactly once: ${name}`);
      writeFileSync(join(temporary, file), current.replace(before, after));
    }
    requireBuild(`Mutation ${name}`);
    const mutatedBundle = productionBundle();
    if (mutatedBundle.sha256 === evidence.baselineBundle.sha256) throw new Error(`SURVIVED BUILD HASH: ${name}`);
    const result = runTests();
    if (result.code === 0) throw new Error(`SURVIVED: ${name}`);
    const owner = result.failedAssertions.find((test) => test.name.endsWith(owners[name]));
    if (!owner || !owner.messages.some((message) => /AssertionError|promise resolved .*instead of rejecting|expected .* to (throw|be|equal)/s.test(message))) {
      throw new Error(`Mutation ${name} did not fail its named owning assertion (${owners[name]}); failures were: ${result.failedAssertions.map((t) => t.name).join(' | ')}`);
    }
    evidence.mutations.push({
      name,
      owner: owner.name,
      failureMessages: owner.messages.map((m) => m.slice(0, 600)),
      otherFailures: result.failedAssertions.filter((t) => t !== owner).map((t) => t.name),
      typecheckPassed: true,
      buildPassed: true,
      productionBundle: mutatedBundle,
      productionBundleChanged: true,
      mutatedSha256: Object.fromEntries(edits.map(([file]) => [file, digest(readFileSync(join(temporary, file), 'utf8'))])),
      killed: true,
    });
    console.log(`KILLED: ${name} (${owner.name}).`);
  }
  restoreAll();
  requireBuild('Restoration');
  evidence.restoredBundle = productionBundle();
  const restored = runTests();
  evidence.restoredPassed = restored.report.numPassedTests;
  evidence.restored = restored.code === 0 && evidence.restoredPassed === evidence.baselinePassed
    && evidence.restoredBundle.sha256 === evidence.baselineBundle.sha256
    && Object.entries(originals).every(([file, text]) => digest(readFileSync(join(temporary, file), 'utf8')) === digest(text)
      && digest(readFileSync(join(root, file), 'utf8')) === digest(text));
  if (!evidence.restored) throw new Error('The restored tests or original source integrity check failed.');
  evidence.allKilled = evidence.mutations.length === mutations.length;
  console.log(`All ${mutations.length} challenger and checker mutations were detected by executed tests; restored source passes ${evidence.restoredPassed} tests.`);
} finally {
  const serializedEvidence = JSON.stringify(evidence, null, 2) + '\n';
  mkdirSync(join(root, 'test-results'), { recursive: true });
  mkdirSync(join(root, 'docs/evidence'), { recursive: true });
  writeFileSync(join(root, 'test-results/student-challenge-mutations.json'), serializedEvidence);
  writeFileSync(join(root, 'docs/evidence/student-challenge-mutations.json'), serializedEvidence);
  rmSync(temporary, { recursive: true, force: true });
}
