import {
  readingEntries,
  renderReadingSection,
  withReadingNotes,
  type ReadingData,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments';

/** Relevant saved-library sections were read before these notes were written.
 * DOI metadata was checked against Crossref on 11 December 2026. */
export const READING_DATA = {
  papers: {
    controlledChannel: {
      doi: '10.1109/sp.2015.45',
      cite: 'Yuanzhong Xu, Weidong Cui and Marcus Peinado, “Controlled-Channel Attacks: Deterministic Side Channels for Untrusted Operating Systems,” 2015 IEEE Symposium on Security and Privacy, 2015, pp. 640–656',
      short: 'Xu, Cui and Peinado (IEEE S&P 2015)',
      library: 'CL18476',
      checkedUtc: '2026-12-11T12:09:56Z',
    },
    sgxExplained: {
      url: 'https://eprint.iacr.org/2016/086',
      cite: 'Victor Costan and Srinivas Devadas, “Intel SGX Explained,” Cryptology ePrint Archive, Report 2016/086, 2016',
      short: 'Costan and Devadas (ePrint 2016/086)',
      library: 'EP2016-0086',
      checkedUtc: '2026-12-11T12:09:56Z',
    },
    tSgx: {
      doi: '10.14722/ndss.2017.23193',
      cite: 'Ming-Wei Shih, Sangho Lee, Taesoo Kim and Marcus Peinado, “T-SGX: Eradicating Controlled-Channel Attacks Against Enclave Programs,” Proceedings 2017 Network and Distributed System Security Symposium, 2017',
      short: 'Shih et al. (NDSS 2017)',
      library: 'CL14013',
      checkedUtc: '2026-12-11T12:09:56Z',
    },
    zeroTrace: {
      doi: '10.14722/ndss.2018.23239',
      cite: 'Sajin Sasy, Sergey Gorbunov and Christopher W. Fletcher, “ZeroTrace : Oblivious Memory Primitives from Intel SGX,” Proceedings 2018 Network and Distributed System Security Symposium, 2018',
      short: 'Sasy, Gorbunov and Fletcher (NDSS 2018)',
      library: 'CL4518',
      checkedUtc: '2026-12-11T12:09:56Z',
    },
  },
  exhibits: {
    'panel-intro': [
      { paper: 'controlledChannel', why: 'Sections II-A and III separate memory isolation from access-pattern privacy in the controlled-channel threat model.' },
      { paper: 'sgxExplained', why: 'Sections 6.6.4 and 6.6.7 supply architectural context while showing why this browser page model is not SGX hardware.' },
    ],
    'panel-program': [
      { paper: 'controlledChannel', why: 'Section III assumes the operating system knows the binary layout; the square-and-multiply layout here is the lab’s teaching construction, not one of the paper’s evaluated applications.' },
    ],
    'panel-os': [
      { paper: 'controlledChannel', why: 'The observer learns page numbers rather than within-page offsets or memory contents.' },
      { paper: 'sgxExplained', why: 'The memory-mapping discussion shows that a real processor’s retained instruction and data pages differ from this model’s one-last-page policy.' },
    ],
    'panel-recover': [
      { paper: 'controlledChannel', why: 'Section III-A shows how page sequences reveal private control flow; retaining only the derived square/multiply projection can discard information from the complete trace.' },
    ],
    'panel-oblivious': [
      { paper: 'controlledChannel', why: 'Section VII motivates application-level access-pattern changes while warning that the guarantee belongs to the stated observer.' },
      { paper: 'zeroTrace', why: 'Sections II-B, III-A and IV-D2 use a separately engineered oblivious-memory design, illustrating why page-oblivious BigInt code is not a general constant-time claim.' },
    ],
    'panel-login': [
      { paper: 'controlledChannel', why: 'Section III-A and Figure 2 motivate the login counters; the surrounding page sequence in a real program can reveal more than this isolated counter layout.' },
    ],
    'panel-scope': [
      { paper: 'sgxExplained', why: 'Use the report for SGX architecture, memory mapping and side-channel scope, not as evidence that this browser supplies an enclave.' },
      { paper: 'tSgx', why: 'Sections III, IV and VII describe a compiler and transaction-based mitigation for a stated page-fault attacker, not a universal no-side-channel theorem.' },
      { paper: 'zeroTrace', why: 'The threat model excludes denial of service and hardware power or electromagnetic attacks; ZeroTrace is a reading extension, not code used by this lab.' },
    ],
    challenge: [
      { paper: 'controlledChannel', why: 'Section III-A, Figure 1: when two branches call functions on different code pages, the page fault shows which branch ran. Section VII: one defence is to rewrite the program so that its memory access pattern does not depend on sensitive data.' },
      { paper: 'zeroTrace', why: 'A library of oblivious memory primitives for Intel SGX, built from oblivious RAM. The oblivious rewrite here is much smaller: it hides only which pages are used, in this model.' },
    ],
  },
  labels: {
    'panel-intro': 'What an enclave hides',
    'panel-program': 'The enclave program',
    'panel-os': 'The OS view',
    'panel-recover': 'Recover the exponent',
    'panel-oblivious': 'Oblivious rewrite',
    'panel-login': 'Xu et al.’s example',
    'panel-scope': 'Scope and sources',
    challenge: 'Challenge',
  },
} as const satisfies ReadingData;

export function withReading(id: string, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(READING_DATA, id, card);
}

export function readingSectionMarkup(): string {
  return renderReadingSection(READING_DATA);
}

/** Existing sources panel, rendered from the same records as the page list. */
export function readingSources() {
  return readingEntries(READING_DATA);
}
