import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import aboutSlice from '../data/platform-about.json';
import './about-card.css';

export const ADHERENCE_ABOUT = aboutSlice.entries['adherence-desk'];

export default function AboutCard() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const closeRef = useRef(null);
  const titleId = useId();
  const about = ADHERENCE_ABOUT;

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  if (!about) return null;

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const drawer = open ? (
    <div className="sd-about-layer">
      <button
        type="button"
        className="sd-about-scrim"
        aria-label={`Dismiss ${about.triggerLabel}`}
        tabIndex={-1}
        onClick={close}
      />
      <aside
        className="sd-about-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="sd-about-head">
          <div className="sd-about-title-group">
            <span className="sd-about-eyebrow">Portfolio app</span>
            <h2 className="sd-about-title" id={titleId}>{about.name}</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="sd-about-close"
            onClick={close}
            aria-label={`Close ${about.triggerLabel}`}
          >
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <div className="sd-about-body">
          <section className="sd-about-block">
            <h3 className="sd-about-kicker">{about.blocks.problem.heading}</h3>
            <p className="sd-about-copy">{about.blocks.problem.body}</p>
          </section>

          <section className="sd-about-block">
            <h3 className="sd-about-kicker">{about.blocks.dataBoundary.heading}</h3>
            <p className="sd-about-copy sd-about-muted">{about.blocks.dataBoundary.body}</p>
          </section>

          <section className="sd-about-block sd-about-try">
            <h3 className="sd-about-kicker">{about.blocks.tryNow.heading}</h3>
            <p className="sd-about-copy">{about.blocks.tryNow.body}</p>
          </section>
        </div>
      </aside>
    </div>
  ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`sd-about-pill${open ? ' is-open' : ''}`}
        aria-label={about.triggerLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="sd-about-pill-dot" aria-hidden="true">?</span>
        <span className="sd-about-pill-label">{about.triggerLabel}</span>
      </button>
      {drawer && typeof document !== 'undefined' ? createPortal(drawer, document.body) : drawer}
    </>
  );
}
