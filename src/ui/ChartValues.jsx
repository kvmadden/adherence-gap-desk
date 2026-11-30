import React, { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const Inspector = createContext(null);

// Both focus and the callout use the space below the actual sticky header.
function visibleArea(anchor) {
  const view = window.visualViewport;
  const x = view?.offsetLeft ?? 0;
  const y = view?.offsetTop ?? 0;
  const header = anchor.closest('dialog')?.querySelector('.member-tools') || document.querySelector('.top');
  return {
    left: x + 8, right: x + (view?.width ?? innerWidth) - 8,
    top: Math.max(y, header?.getBoundingClientRect().bottom ?? 0) + 8,
    bottom: y + (view?.height ?? innerHeight) - 8,
  };
}

// Keep one callout open across charts. In a native dialog it must share the dialog's top layer.
export function ChartTooltips({ children }) {
  const [tip, setTip] = useState(null);
  const dismiss = useCallback(id => setTip(current => current?.id === id ? null : current), []);
  const box = useRef(null);
  const timer = useRef(null);
  const cancelLeave = () => clearTimeout(timer.current);
  const close = () => { cancelLeave(); setTip(null); };
  function show(next) {
    cancelLeave();
    setTip(next);
  }
  function leave() {
    cancelLeave();
    timer.current = setTimeout(() => setTip(current => current?.mode === 'hover' ? null : current), 220);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  useLayoutEffect(() => {
    if (!tip) return;
    const { anchor, owner } = tip;
    const el = box.current;
    function place() {
      if (!anchor.isConnected || !anchor.getClientRects().length) return close();
      const { left, right, top, bottom } = visibleArea(anchor);
      const r = anchor.getBoundingClientRect();
      if (r.bottom < top - 8 || r.top > bottom || r.right < left || r.left > right) return close();
      el.style.maxWidth = Math.max(1, right - left) + 'px';
      el.style.maxHeight = Math.max(1, bottom - top) + 'px';
      const { width, height } = el.getBoundingClientRect();
      const plot = anchor.closest('.chart-marks')?.getBoundingClientRect();
      // Keep compact plots readable when there is room for the callout outside them.
      let edge = r;
      if (plot && plot.width < 480 && (plot.top - height - 6 >= top || plot.bottom + height + 6 <= bottom)) edge = plot;
      const above = edge.top - height - 6;
      el.style.left = Math.max(left, Math.min(right - width, r.left + (r.width - width) / 2)) + 'px';
      const below = edge.bottom + 6;
      const preferBelow = tip.mode === 'picker' && below + height <= bottom;
      const y = preferBelow || above < top ? below : above;
      el.style.top = Math.max(top, Math.min(bottom - height, y)) + 'px';
    }
    const key = event => { if (event.key === 'Escape') { event.preventDefault(); close(); } };
    const outside = event => { if (!owner.contains(event.target) && !el.contains(event.target)) close(); };
    const mark = anchor.hasAttribute('data-mark') ? anchor : Array.from(owner.querySelectorAll(`[data-mark="${tip.item.key}"]`)).find(el => el.getClientRects().length && el.getBoundingClientRect().width > 0);
    mark?.setAttribute('data-inspected', 'true');
    place();
    const observer = new ResizeObserver(place);
    observer.observe(el);
    observer.observe(anchor);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    window.visualViewport?.addEventListener('resize', place);
    window.visualViewport?.addEventListener('scroll', place);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', key);
    return () => {
      mark?.removeAttribute('data-inspected');
      observer.disconnect();
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('scroll', place);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', key);
    };
  }, [tip]);
  return <Inspector.Provider value={{ tip, show, close, leave, cancelLeave, dismiss }}>
    {children}
    {tip && createPortal(<div ref={box} id={tip.id} role="tooltip" className="chart-tip" onPointerEnter={cancelLeave} onPointerLeave={leave}>
      <strong>{tip.item.label}</strong><span>{tip.item.text}</span>
    </div>, tip.anchor.closest('dialog') || document.body)}
  </Inspector.Provider>;
}

// A native picker gives tiny or overlapping marks an equally precise keyboard and touch target.
export function ChartValues({ label, items, children }) {
  const id = useId();
  const owner = useRef(null);
  const api = useContext(Inspector);
  const lastPointer = useRef(null);
  const [chosen, choose] = useState('');
  const active = api?.tip?.id === id ? api.tip : null;
  function open(key, anchor, mode) {
    const item = items.find(value => value.key === key);
    if (item) api?.show({ id, item, anchor, owner: owner.current, mode });
  }
  const dismiss = api?.dismiss;
  useEffect(() => () => dismiss?.(id), [id, dismiss]);
  return <div className="chart-values" ref={owner}>
    <div className="chart-marks" onPointerMove={event => {
      if (event.pointerType === 'touch') return;
      const last = lastPointer.current;
      if (last && last.x === event.clientX && last.y === event.clientY) return;
      lastPointer.current = { x: event.clientX, y: event.clientY };
      const mark = event.target.closest('[data-mark]');
      if (mark && active?.anchor !== mark && active?.mode !== 'pinned') open(mark.dataset.mark, mark, 'hover');
    }} onPointerLeave={api?.leave} onClick={event => {
      const mark = event.target.closest('[data-mark]');
      if (!mark) return;
      if (active?.mode === 'pinned' && active.anchor === mark) api.close();
      else open(mark.dataset.mark, mark, 'pinned');
    }}>{children}</div>
    <select aria-label={label} aria-describedby={active ? id : undefined} value={active?.item.key ?? ''}
      onFocus={event => {
        const picker = event.currentTarget;
        const { top, bottom } = visibleArea(picker);
        const rect = picker.getBoundingClientRect();
        if (rect.top < top || rect.bottom > bottom) picker.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        open(items.some(item => item.key === chosen) ? chosen : items[0]?.key, picker, 'picker');
      }}
      onChange={event => {
        choose(event.target.value);
        if (event.target.value) open(event.target.value, event.currentTarget, 'picker');
        else api?.close();
      }}>
      <option value="">Inspect chart values</option>
      {items.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
    </select>
  </div>;
}
