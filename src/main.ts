import './style.css';
import { renderIntroPanel } from './ui/introPanel';
import { renderProgramPanel } from './ui/programPanel';
import { renderOsPanel } from './ui/osPanel';
import { renderRecoverPanel } from './ui/recoverPanel';
import { renderObliviousPanel } from './ui/obliviousPanel';
import { renderLoginPanel } from './ui/loginPanel';
import { renderScopePanel } from './ui/scopePanel';
import { readingSectionMarkup } from './reading';

type PanelKey = 'intro' | 'program' | 'os' | 'recover' | 'oblivious' | 'login' | 'scope' | 'challenge';

const renderers: Record<PanelKey, (root: HTMLElement) => void> = {
  intro: renderIntroPanel,
  program: renderProgramPanel,
  os: renderOsPanel,
  recover: renderRecoverPanel,
  oblivious: renderObliviousPanel,
  login: renderLoginPanel,
  scope: renderScopePanel,
  challenge: (root) => {
    void import('./student-challenge').then(({ mountTraceChallenge }) => mountTraceChallenge(root));
  },
};
const rendered = new Set<PanelKey>();

function panelEl(key: PanelKey): HTMLElement {
  return document.getElementById(key === 'challenge' ? 'challenge' : `panel-${key}`) as HTMLElement;
}

function ensureRendered(key: PanelKey): void {
  if (rendered.has(key)) return;
  renderers[key](panelEl(key));
  rendered.add(key);
}

function selectTab(key: PanelKey): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));
  for (const tab of tabs) {
    const isActive = tab.dataset.panel === key;
    tab.setAttribute('aria-selected', String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
    tab.classList.toggle('active', isActive);
    panelEl(tab.dataset.panel as PanelKey).hidden = !isActive;
  }
  ensureRendered(key);
}

function wireTabs(): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectTab(tab.dataset.panel as PanelKey));
    // Roving-tabindex arrow-key navigation across the tablist (WAI-ARIA pattern).
    tab.addEventListener('keydown', (e) => {
      let next = -1;
      if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next >= 0) {
        e.preventDefault();
        tabs[next].focus();
        selectTab(tabs[next].dataset.panel as PanelKey);
      }
    });
  });
}

wireTabs();
selectTab('intro');

const reading = document.getElementById('lecture-reading');
if (!reading) throw new Error('Missing Further reading section.');
const readingDocument = new DOMParser().parseFromString(`<body>${readingSectionMarkup()}</body>`, 'text/html');
reading.replaceChildren(...Array.from(readingDocument.body.childNodes));

const challengeHashes = new Set(['#challenge', '#attack-challenge', '#student-adversary']);
function activateChallengeHash(): void {
  const sharedProgram = location.hash.startsWith('#share=');
  if (!sharedProgram && !challengeHashes.has(location.hash)) return;
  if (!sharedProgram && location.hash !== '#challenge') history.replaceState(null, '', '#challenge');
  selectTab('challenge');
  requestAnimationFrame(() => panelEl('challenge').scrollIntoView({ block: 'start' }));
}

document.querySelector<HTMLAnchorElement>('.challenge-callout a')?.addEventListener('click', () => selectTab('challenge'));
activateChallengeHash();
window.addEventListener('hashchange', activateChallengeHash);
