import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Engine, tickStep } from '../game/engine.js';
import { makeGeometry } from '../game/level.js';
import { DIFFICULTIES } from '../game/config.js';
import Console from './Console.jsx';
import * as sound from '../audio/sound.js';

const newSeed = () => Math.floor(Math.random() * 1e9);

function Ticks({ geometry }) {
  const { W, H, ppu } = geometry;
  const step = tickStep(geometry);
  const list = (half) => {
    const out = [];
    for (let v = step; v < half - step * 0.3; v += step) out.push(v, -v);
    return out;
  };
  const label = (v) => String(Math.round(v * 100) / 100);
  return (
    <div className="ticks" aria-hidden="true">
      {list(W / 2 / ppu).map((v) => (
        <span key={`x${v}`} className="tick-x" style={{ left: `${50 + ((v * ppu) / W) * 100}%`, top: '50%' }}>{label(v)}</span>
      ))}
      {list(H / 2 / ppu).map((v) => (
        <span key={`y${v}`} className="tick-y" style={{ top: `${50 - ((v * ppu) / H) * 100}%`, left: '50%' }}>{label(v)}</span>
      ))}
    </div>
  );
}

function Tag({ tank, geometry, side, hidden }) {
  if (hidden) return null;
  const left = (tank.ax / geometry.W) * 100;
  const below = tank.ay < geometry.H * 0.8;
  const top = ((tank.ay + (below ? tank.r * 1.9 : -tank.r * 3.2)) / geometry.H) * 100;
  return (
    <div className={`tag tag-${side}`} style={{ left: `${left}%`, top: `${top}%` }}>
      {side === 'player' ? <>YOU <b>({tank.x}, {tank.y})</b></> : <>RIVAL <b>(?, ?)</b></>}
    </div>
  );
}

export default function GameScreen({ difficulty, settings, records, panelOpen, onOpen, onExit, onResult }) {
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);
  const settingsRef = useRef(settings);
  const lastSeed = useRef(null);
  const [match, setMatch] = useState(() => ({ seed: newSeed(), id: 0 }));
  const [engine, setEngine] = useState(null);
  const [state, setState] = useState(null);
  const [box, setBox] = useState(null); // on-screen size of the arena
  const [paused, setPaused] = useState(false);
  const [showResult, setShowResult] = useState(true);

  settingsRef.current = settings;

  // Keep the arena's aspect ratio and fit it to the stage.
  const fit = useCallback((g) => {
    const stage = stageRef.current;
    if (!stage || !g) return;
    const k = Math.min(stage.clientWidth / g.W, stage.clientHeight / g.H);
    setBox({ width: Math.floor(g.W * k), height: Math.floor(g.H * k) });
  }, []);

  useLayoutEffect(() => {
    let current = null;
    let timer = 0;
    let recorded = false;

    const start = () => {
      current?.destroy();
      const stage = stageRef.current;
      const geometry = makeGeometry(stage.clientWidth, stage.clientHeight, settingsRef.current.units);
      current = new Engine({
        canvas: canvasRef.current,
        geometry,
        difficulty,
        settings: settingsRef.current,
        seed: match.seed,
        onChange: (next) => {
          setState(next);
          if (next.winner && !recorded) {
            recorded = true;
            onResult(difficulty, next.winner === 'player', next.shots.player);
          }
        },
      });
      lastSeed.current = match.seed;
      setEngine(current);
      fit(geometry);
    };

    start();
    setPaused(false);
    setShowResult(true);

    // Before the first shot a resize (such as entering full screen) rebuilds
    // the arena to match; afterwards the arena is simply scaled.
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!current) return;
        const stage = stageRef.current;
        const next = makeGeometry(stage.clientWidth, stage.clientHeight, settingsRef.current.units);
        const changed = next.W !== current.g.W || next.H !== current.g.H;
        if (changed && current.shots.player === 0) start();
        else fit(current.g);
      }, 120);
    });
    observer.observe(stageRef.current);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
      current?.destroy();
      current = null;
    };
  }, [match, difficulty, fit, onResult]);

  useEffect(() => {
    engine?.setSettings(settings);
  }, [engine, settings]);

  useEffect(() => {
    engine?.setPaused(paused || panelOpen);
  }, [engine, paused, panelOpen]);

  const over = state?.phase === 'over';

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || panelOpen) return;
      e.preventDefault();
      if (over) setShowResult((v) => !v);
      else setPaused((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panelOpen, over]);

  const rematch = (sameArena) => {
    sound.play('click');
    setState(null);
    setMatch((m) => ({ seed: sameArena ? lastSeed.current : newSeed(), id: m.id + 1 }));
  };

  const toggleFullscreen = () => {
    sound.play('click');
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const g = engine?.g;
  const gridMode = settings.grid === 'auto' ? DIFFICULTIES[difficulty].grid : settings.grid;
  const canFire = state?.phase === 'aim' && state.turn === 'player' && !paused;
  const record = records[difficulty];
  const unit = g?.units === 'pixels' ? 'px' : '';

  return (
    <main className="game">
      <header className="hud">
        <div className={`badge badge-${difficulty}`}>{DIFFICULTIES[difficulty].label}</div>
        <div className="readout">
          <span>You <b className="me">({engine?.player.x}, {engine?.player.y})</b></span>
          {g && <span className="dim">w/2 = {Math.round((g.W / 2 / g.ppu) * 10) / 10}{unit} · h/2 = {Math.round((g.H / 2 / g.ppu) * 10) / 10}{unit}</span>}
        </div>
        <div className={`turn turn-${state?.turn}`}>{over ? 'Match over' : state?.turn === 'rival' ? 'Rival’s turn' : 'Your turn'}</div>
        <div className="dim score">Wins {record.wins} · Losses {record.losses}</div>
        <div className="hud-buttons">
          <button className="btn btn-small" onClick={() => onOpen('help')}>Help</button>
          <button className="btn btn-small" onClick={toggleFullscreen}>Full screen</button>
          <button className="btn btn-small" onClick={() => { sound.play('click'); setPaused(true); }}>Menu</button>
        </div>
      </header>

      <section className="stage" ref={stageRef}>
        <div className="arena" style={box ?? undefined}>
          <canvas ref={canvasRef} />
          {g && (
            <>
              {gridMode !== 'off' && <Ticks geometry={g} />}
              <Tag tank={engine.player} geometry={g} side="player" hidden={state?.winner === 'rival'} />
              <Tag tank={engine.rival} geometry={g} side="rival" hidden={state?.winner === 'player'} />
              <span className="origin">0</span>
            </>
          )}
          {state && <div key={state.message.id} className={`toast toast-${state.message.kind}`}>{state.message.text}</div>}
          {state?.phase === 'finishing' && (
            <div className={`banner ${state.winner === 'player' ? 'win' : 'lose'}`}>
              {state.winner === 'player' ? 'Critical hit!' : 'Destroyed!'}
            </div>
          )}
          {over && !showResult && (
            <button className="btn show-result" onClick={() => setShowResult(true)}>Show result</button>
          )}
        </div>
      </section>

      <footer className="dock">
        <Console key={match.id} engine={engine} canFire={canFire} player={engine?.player} inputRef={inputRef} />
        <div className="log" aria-label="Battle log">
          <h3>Battle log</h3>
          {!state?.log.length && <p className="dim">No curves fired yet.</p>}
          <ol>
            {state?.log.slice().reverse().map((entry) => (
              <li key={`${entry.side}${entry.n}`} className={entry.side}>
                <span className="who">{entry.side === 'player' ? 'You' : 'Rival'} #{entry.n}</span>
                <code>{entry.side === 'player' || over ? `y = ${entry.text}` : 'y = hidden until the end'}</code>
                <span className="dim">{entry.result || 'In flight'}</span>
              </li>
            ))}
          </ol>
        </div>
      </footer>

      {paused && !panelOpen && (
        <div className="overlay">
          <div className="panel panel-menu" role="dialog" aria-modal="true" aria-label="Paused">
            <h2>Paused</h2>
            <button className="btn" autoFocus onClick={() => { sound.play('click'); setPaused(false); }}>Resume</button>
            <button className="btn" onClick={() => onOpen('settings')}>Settings</button>
            <button className="btn" onClick={() => onOpen('help')}>How to play</button>
            <button className="btn" onClick={() => rematch(true)}>Restart this arena</button>
            <button className="btn" onClick={() => rematch(false)}>New arena</button>
            <button className="btn" onClick={() => { sound.play('click'); onExit(); }}>Home</button>
          </div>
        </div>
      )}

      {over && showResult && !panelOpen && !paused && (
        <div className="overlay overlay-soft">
          <div className={`panel panel-menu result ${state.winner === 'player' ? 'win' : 'lose'}`} role="dialog" aria-modal="true">
            <h2>{state.winner === 'player' ? 'Victory!' : 'Defeat'}</h2>
            <p>
              {state.winner === 'player'
                ? `You solved the arena in ${state.shots.player} ${state.shots.player === 1 ? 'shot' : 'shots'}.`
                : `The rival found you on shot ${state.shots.rival}.`}
            </p>
            <button className="btn btn-fire" autoFocus onClick={() => rematch(false)}>New arena</button>
            <button className="btn" onClick={() => rematch(true)}>Replay this arena</button>
            <button className="btn" onClick={() => setShowResult(false)}>Look at the battlefield</button>
            <button className="btn" onClick={() => { sound.play('click'); onExit(); }}>Home</button>
          </div>
        </div>
      )}
    </main>
  );
}
