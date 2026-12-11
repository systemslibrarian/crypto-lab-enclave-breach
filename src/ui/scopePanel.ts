import { h, panelIntro } from './dom';
import { readingSources } from '../reading';

const link = (href: string, text: string): HTMLElement => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);

export function renderScopePanel(root: HTMLElement): void {
  const sources = readingSources().map(({ paper, notes }) => h(
    'li',
    {},
    `${paper.cite}. `,
    link(paper.doi ? `https://doi.org/${paper.doi}` : paper.url!, paper.doi ? `doi:${paper.doi}` : 'Official source (no DOI)'),
    h('p', { class: 'help' }, notes.join(' ')),
  ));
  root.append(
    panelIntro('Scope & sources', 'What this lab does not do, and where each piece comes from.'),
    h('h3', {}, 'Not covered'),
    h(
      'ul',
      { class: 'plain-list' },
      h('li', {}, 'Real SGX: the enclave and the OS are a model. Intel SGX hides the low 12 bits of a fault address, as this model does (Xu et al. §III).'),
      h('li', {}, 'Cache attacks and transient-execution (speculative) attacks: named, not built. A cache-line model is an extension point.'),
      h('li', {}, 'Constant-time code: the rewrite is page-oblivious only.'),
      h('li', {}, 'Remote attestation — see Attestation Gate.'),
      h('li', {}, 'Defences at the platform level: T-SGX (Shih, Lee, Kim, Peinado, NDSS 2017) uses TSX transactions so a synchronous page fault aborts before the OS receives its faulting address, under the paper’s stated access and detection assumptions. ZeroTrace (Sasy, Gorbunov, Fletcher, NDSS 2018) builds oblivious memory primitives on SGX. Neither is modelled here.'),
    ),
    h('h3', {}, 'Sources'),
    h('ul', { class: 'plain-list sources' }, ...sources),
  );
}
