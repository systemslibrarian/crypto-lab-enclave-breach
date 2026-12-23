import {
  readingEntries,
  withReadingNotes,
  type ReadingData,
  type ReadingPaper,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments';
import readingList from './reading.json';

/** One record of src/reading.json, the page's Further reading list. That list is written into
 * index.html and README.md by scripts/reading-sync.mjs (npm run reading:write). */
export interface ReadingRecord {
  readonly label: string;
  readonly citation: string;
  readonly doi: string | null;
  readonly catalogId: string | null;
  readonly checkedUtc: string;
  readonly officialSource?: string;
  readonly linkLabel?: string;
  readonly noDoiReason?: string;
  readonly note: string;
}

export const READING_LIST: readonly ReadingRecord[] = readingList;

/** The Scope & sources panel and the Challenge card also point at papers from inside their own
 * panels. They name each paper by its DOI (or official source) in the Further reading list, with
 * the short name the card's links show. */
const CONTROLLED_CHANNEL = '10.1109/sp.2015.45';
const SGX_EXPLAINED = 'https://eprint.iacr.org/2016/086';
const T_SGX = '10.14722/ndss.2017.23193';
const ZERO_TRACE = '10.14722/ndss.2018.23239';
const SHORT_NAMES: Readonly<Record<string, string>> = {
  [CONTROLLED_CHANNEL]: 'Xu, Cui and Peinado (IEEE S&P 2015)',
  [SGX_EXPLAINED]: 'Costan and Devadas (ePrint 2016/086)',
  [T_SGX]: 'Shih et al. (NDSS 2017)',
  [ZERO_TRACE]: 'Sasy, Gorbunov and Fletcher (NDSS 2018)',
};

const keyOf = (record: ReadingRecord): string => record.doi ?? record.officialSource ?? '';

function paperFromList(key: string): ReadingPaper {
  const record = READING_LIST.find((entry) => keyOf(entry) === key);
  const short = SHORT_NAMES[key];
  if (!record || !short) throw new Error(`An exhibit cites ${key}, which is not in src/reading.json.`);
  return {
    ...(record.doi ? { doi: record.doi } : { url: record.officialSource }),
    cite: record.citation.replace(/\.$/, ''),
    short,
    library: record.catalogId ?? key,
    checkedUtc: record.checkedUtc,
  };
}

/** Exhibit id (an element id on the page) to the Further reading entries its panel cites, with the
 * panel's own sentence. The same sentences, each after its exhibit label, make up those entries'
 * notes in src/reading.json. */
export const EXHIBIT_NOTES = {
  'panel-intro': [
    { paper: CONTROLLED_CHANNEL, why: 'Sections II-A and III separate memory isolation from access-pattern privacy in the controlled-channel threat model.' },
    { paper: SGX_EXPLAINED, why: 'Sections 6.6.4 and 6.6.7 supply architectural context while showing why this browser page model is not SGX hardware.' },
  ],
  'panel-program': [
    { paper: CONTROLLED_CHANNEL, why: 'Section III assumes the operating system knows the binary layout; the square-and-multiply layout here is the lab’s teaching construction, not one of the paper’s evaluated applications.' },
  ],
  'panel-os': [
    { paper: CONTROLLED_CHANNEL, why: 'The observer learns page numbers rather than within-page offsets or memory contents.' },
    { paper: SGX_EXPLAINED, why: 'The memory-mapping discussion shows that a real processor’s retained instruction and data pages differ from this model’s one-last-page policy.' },
  ],
  'panel-recover': [
    { paper: CONTROLLED_CHANNEL, why: 'Section III-A shows how page sequences reveal private control flow; retaining only the derived square/multiply projection can discard information from the complete trace.' },
  ],
  'panel-oblivious': [
    { paper: CONTROLLED_CHANNEL, why: 'Section VII motivates application-level access-pattern changes while warning that the guarantee belongs to the stated observer.' },
    { paper: ZERO_TRACE, why: 'Sections II-B, III-A and IV-D2 use a separately engineered oblivious-memory design, illustrating why page-oblivious BigInt code is not a general constant-time claim.' },
  ],
  'panel-login': [
    { paper: CONTROLLED_CHANNEL, why: 'Section III-A and Figure 2 motivate the login counters; the surrounding page sequence in a real program can reveal more than this isolated counter layout.' },
  ],
  'panel-scope': [
    { paper: SGX_EXPLAINED, why: 'Use the report for SGX architecture, memory mapping and side-channel scope, not as evidence that this browser supplies an enclave.' },
    { paper: T_SGX, why: 'Sections III, IV and VII describe a compiler and transaction-based mitigation for a stated page-fault attacker, not a universal no-side-channel theorem.' },
    { paper: ZERO_TRACE, why: 'The threat model excludes denial of service and hardware power or electromagnetic attacks; ZeroTrace is a reading extension, not code used by this lab.' },
  ],
  challenge: [
    { paper: CONTROLLED_CHANNEL, why: 'Section III-A, Figure 1: when two branches call functions on different code pages, the page fault shows which branch ran. Section VII: one defence is to rewrite the program so that its memory access pattern does not depend on sensitive data.' },
    { paper: ZERO_TRACE, why: 'A library of oblivious memory primitives for Intel SGX, built from oblivious RAM. The oblivious rewrite here is much smaller: it hides only which pages are used, in this model.' },
  ],
} as const;

/** The exhibit names that head each note in the Scope & sources panel. */
export const EXHIBIT_LABELS: Readonly<Record<keyof typeof EXHIBIT_NOTES, string>> = {
  'panel-intro': 'What an enclave hides',
  'panel-program': 'The enclave program',
  'panel-os': 'The OS view',
  'panel-recover': 'Recover the exponent',
  'panel-oblivious': 'Oblivious rewrite',
  'panel-login': 'Xu et al.’s example',
  'panel-scope': 'Scope and sources',
  challenge: 'Challenge',
};

const EXHIBIT_READING: ReadingData = {
  papers: Object.fromEntries(Object.keys(SHORT_NAMES).map((key) => [key, paperFromList(key)])),
  exhibits: EXHIBIT_NOTES,
  labels: EXHIBIT_LABELS,
};

export function withReading(id: keyof typeof EXHIBIT_NOTES, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(EXHIBIT_READING, id, card);
}

/** The Scope & sources panel's list: the papers the exhibits cite, each with its exhibit notes. */
export function readingSources() {
  return readingEntries(EXHIBIT_READING);
}
