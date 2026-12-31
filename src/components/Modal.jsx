import { useEffect, useRef } from 'react';

export default function Modal({ title, children, onClose, wide = false }) {
  const ref = useRef(null);

  useEffect(() => {
    ref.current?.focus();
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`panel ${wide ? 'panel-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header className="panel-head">
          <h2>{title}</h2>
          <button className="btn btn-small" onClick={onClose}>Close</button>
        </header>
        <div className="panel-body">{children}</div>
      </div>
    </div>
  );
}
