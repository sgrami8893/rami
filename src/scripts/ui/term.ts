// ⓘ 쉬운 말 판(Term.astro): 하나만 열리고, 바깥을 누르거나 Esc면 닫힌다.
let on = false;
export function initTerms() {
  if (on) return; on = true;
  const close = (except?: Element | null) => document.querySelectorAll<HTMLDetailsElement>('details.term[open]').forEach((d) => { if (d !== except) d.open = false; });
  document.addEventListener('toggle', (e) => { const d = e.target as HTMLDetailsElement; if (d.matches?.('details.term') && d.open) close(d); }, true);
  document.addEventListener('click', (e) => { if (!(e.target as Element).closest?.('details.term, .term-sheet, .term-dim')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; const d = document.querySelector<HTMLDetailsElement>('details.term[open]'); if (d) { d.open = false; d.querySelector('summary')?.focus(); } });
}
