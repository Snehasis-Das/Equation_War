import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { VOCABULARY, NAMES, NOT_ALLOWED } from '../math/vocabulary.js';
import * as sound from '../audio/sound.js';

const KEYS = [
  ['x', 'x'], ['x²', '^2'], ['( )', '()'], ['|x|', '|x|'], ['√', 'sqrt()'], ['sin', 'sin()'],
  ['cos', 'cos()'], ['tan', 'tan()'], ['log', 'log()'], ['ln', 'ln()'], ['eˣ', 'exp()'],
  ['gif', 'gif()'], ['sgn', 'sgn()'], ['x!', '!'], ['π', 'pi'],
];

const fmt = (v) => {
  if (Number.isNaN(v)) return 'undefined';
  if (!Number.isFinite(v)) return v > 0 ? '∞' : '−∞';
  if (Math.abs(v) >= 1e5) return v.toExponential(2);
  return String(Math.round(v * 10) / 10);
};

// "(x - a)" for your own a, with the sign tidied up.
const shiftOf = (a) => (a === 0 ? 'x' : a < 0 ? `(x + ${-a})` : `(x - ${a})`);
const liftOf = (b) => (b < 0 ? ` - ${-b}` : ` + ${b}`);

export default function Console({ engine, canFire, player, inputRef }) {
  const [text, setText] = useState('');
  const [caret, setCaret] = useState(0);
  const [info, setInfo] = useState(null);
  const [palette, setPalette] = useState(false);
  const [, setInserts] = useState(0);
  const history = useRef([]);
  const cursor = useRef(0);

  // Re-check on every edit and whenever a new arena or turn starts.
  useEffect(() => {
    setInfo(engine ? engine.inspect(text) : null);
  }, [engine, text, canFire]);

  useEffect(() => {
    if (canFire) inputRef.current?.focus();
  }, [canFire, inputRef]);

  // The word being typed just before the cursor, and what it could become.
  const word = /[a-z]{2,}$/i.exec(text.slice(0, caret))?.[0].toLowerCase() ?? '';
  const suggestions = word ? NAMES.filter((n) => n.startsWith(word) && n !== word).slice(0, 6) : [];

  // Restore the cursor as soon as React has written the new text, so that
  // fast typing straight after an insert lands in the right place.
  const selection = useRef(null);
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!selection.current || !el) return;
    el.focus();
    el.setSelectionRange(...selection.current);
    selection.current = null;
  });

  const place = (next, from, to = from) => {
    selection.current = [from, to];
    setInserts((n) => n + 1);
    setText(next);
    setCaret(to);
  };

  // Replace `back` characters before the selection, plus the selection itself.
  const insert = (snippet, back = 0) => {
    sound.play('hover');
    const el = inputRef.current;
    const from = (el.selectionStart ?? text.length) - back;
    const to = el.selectionEnd ?? text.length;
    const next = text.slice(0, from) + snippet + text.slice(to);
    // Put the cursor inside empty brackets or bars.
    const inner = snippet.endsWith('()') ? snippet.length - 1 : snippet.length;
    place(next, from + inner);
  };

  const complete = (name) => insert(['pi', 'tau', 'phi'].includes(name) ? name : `${name}()`, word.length);

  const fromPalette = (label) => {
    setPalette(false);
    insert(label === '( )' ? '()' : label);
  };

  const submit = (e) => {
    e.preventDefault();
    if (!canFire || !engine) return;
    if (!info?.ok) {
      sound.play('error');
      inputRef.current?.focus();
      return;
    }
    if (engine.fire(text)) {
      setPalette(false);
      history.current = [...history.current.filter((h) => h !== text), text];
      cursor.current = history.current.length;
    }
  };

  const throughMe = () => {
    sound.play('click');
    const lead = `${player.y} + `;
    const next = `${lead}0*${shiftOf(player.x)}`;
    place(next, lead.length, lead.length + 1); // the slope is selected, ready to type
  };

  const onKeyDown = (e) => {
    if (e.key === 'Tab' && suggestions.length && !e.shiftKey) {
      e.preventDefault();
      complete(suggestions[0]);
      return;
    }
    if (e.key === 'Escape' && palette) {
      e.preventDefault();
      e.stopPropagation();
      setPalette(false);
      return;
    }
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const list = history.current;
    if (!list.length) return;
    cursor.current = Math.max(0, Math.min(list.length, cursor.current + (e.key === 'ArrowUp' ? -1 : 1)));
    const value = list[cursor.current] ?? '';
    setText(value);
    setCaret(value.length);
  };

  let status = <span className="hint">Type f(x), for example x/3, -x^2/20 + 4 or 3sin(x/4). Enter fires.</span>;
  if (info && !info.ok) status = <span className="bad">{info.error}</span>;
  else if (info) {
    status = (
      <>
        <span className="read-as">y = {info.pretty}</span>
        <span>at your x, y = <b>{fmt(info.atYou)}</b></span>
        {info.problem === 'outside' && <span className="warn">This curve never enters the arena</span>}
        {info.problem === 'late' && <span className="warn">Fizzles: it must begin on your half (x ≤ 0)</span>}
        {info.problem === 'undefined' && <span className="warn">No real value anywhere in the arena</span>}
        {info.from && (
          <span className="hint">
            flies from ({fmt(info.from[0])}, {fmt(info.from[1])}) to ({fmt(info.to[0])}, {fmt(info.to[1])}) if unblocked
          </span>
        )}
      </>
    );
  }

  return (
    <form className="console" onSubmit={submit}>
      <div className="input-row">
        {player && (
          <div className="position">
            <span className="position-title">You are at</span>
            <button type="button" title={`Insert ${shiftOf(player.x)}`} onClick={() => insert(shiftOf(player.x))}>
              x <b>{player.x}</b>
            </button>
            <button type="button" title={`Insert${liftOf(player.y)}`} onClick={() => insert(liftOf(player.y))}>
              y <b>{player.y}</b>
            </button>
          </div>
        )}
        <label className="prefix" htmlFor="equation">y =</label>
        <input
          id="equation"
          ref={inputRef}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setCaret(e.target.selectionStart);
          }}
          onSelect={(e) => setCaret(e.target.selectionStart)}
          onKeyDown={onKeyDown}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          maxLength={300}
          placeholder="type your equation here"
        />
        <button className="btn btn-fire" type="submit" disabled={!canFire}>Fire</button>
      </div>

      <div className="status" aria-live="polite">{status}</div>

      <div className="keys">
        {suggestions.length > 0 ? (
          <>
            <span className="hint">Tab completes:</span>
            {suggestions.map((name) => (
              <button type="button" className="key key-suggest" key={name} onClick={() => complete(name)}>{name}</button>
            ))}
          </>
        ) : (
          <>
            <button type="button" className="key key-me" onClick={throughMe}>Through me</button>
            <button
              type="button" className="key key-me" aria-expanded={palette}
              onClick={() => { sound.play('click'); setPalette(!palette); }}
            >
              All functions
            </button>
            {KEYS.map(([label, snippet]) => (
              <button type="button" className="key" key={label} onClick={() => insert(snippet)}>{label}</button>
            ))}
            <button type="button" className="key" onClick={() => place('', 0)}>Clear</button>
          </>
        )}
      </div>

      {palette && (
        <div className="palette">
          <header>
            <strong>What you can write</strong>
            <span className="hint">Click to insert. {NOT_ALLOWED}</span>
            <button type="button" className="btn btn-small" onClick={() => setPalette(false)}>Close</button>
          </header>
          {VOCABULARY.map(([title, items]) => (
            <section key={title}>
              <h4>{title}</h4>
              <div>
                {items.map(([label, meaning]) => (
                  <button type="button" key={label} onClick={() => fromPalette(label)}>
                    <code>{label}</code>
                    {meaning && <small>{meaning}</small>}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </form>
  );
}
