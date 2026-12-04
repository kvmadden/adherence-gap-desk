// On small screens the detail follows the whole list. Bring it into view after selection.
export function openDetailOnPhone(detail) {
  if (window.matchMedia('(max-width: 860px)').matches) {
    requestAnimationFrame(() => {
      detail.current?.focus({ preventScroll: true });
      detail.current?.scrollIntoView({ block: 'start' });
    });
  }
}

export function returnToRow(row) {
  row.current?.focus({ preventScroll: true });
  row.current?.scrollIntoView({ block: 'center' });
}
