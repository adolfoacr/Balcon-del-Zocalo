// Ordenar arrastrando un asa, con ratón, dedo o teclado.

const EDGE = 70;
export const sortable = (list, { onMove, onDrag }) => {
  const rows = () => [...list.children].filter((row) => row.matches('[data-id]'));
  list.addEventListener('keydown', (event) => {
    const handle = event.target.closest('[data-handle]'); const step = { ArrowUp: -1, ArrowDown: 1 }[event.key]; if (!handle || !step) return;
    const row = handle.closest('[data-id]'); const from = rows().indexOf(row); const to = from + step; if (row.parentElement !== list || to < 0 || to >= rows().length) return;
    event.preventDefault(); if (step < 0) rows()[to].before(row); else rows()[to].after(row); onMove(from, to); handle.focus();
  });
  list.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('[data-handle]'); if (!handle || event.button) return; const row = handle.closest('[data-id]'); if (row.parentElement !== list) return;
    event.preventDefault(); const from = rows().indexOf(row); let pointer = event.clientY; let frame = 0;
    row.classList.add('arrastrando'); onDrag?.(true); handle.setPointerCapture(event.pointerId);
    const scroller = list.closest('[data-scroll]') ?? document.scrollingElement;
    const step = () => {
      const top = scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top; const bottom = scroller === document.scrollingElement ? innerHeight : scroller.getBoundingClientRect().bottom;
      if (pointer < top + EDGE + 60) scroller.scrollTop -= 9; else if (pointer > bottom - EDGE) scroller.scrollTop += 9;
      const target = rows().find((other) => other !== row && pointer > other.getBoundingClientRect().top && pointer < other.getBoundingClientRect().bottom);
      if (target) { const box = target.getBoundingClientRect(); const after = rows().indexOf(target) > rows().indexOf(row); if (after ? pointer > box.top + box.height * 0.5 : pointer < box.top + box.height * 0.5) { if (after) target.after(row); else target.before(row); } }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    const move = (moved) => { pointer = moved.clientY; };
    const end = () => { cancelAnimationFrame(frame); handle.removeEventListener('pointermove', move); row.classList.remove('arrastrando'); onDrag?.(false); const to = rows().indexOf(row); if (to !== from) onMove(from, to); };
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', end, { once: true }); handle.addEventListener('pointercancel', end, { once: true });
  });
};
