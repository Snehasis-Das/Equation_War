import { useEffect, useRef } from 'react';
import { DIFFICULTIES } from '../game/config.js';
import { paintBackground } from '../game/background.js';
import { buildTank, buildComet, PALETTES } from '../game/sprites.js';
import { Terrain } from '../game/terrain.js';
import * as sound from '../audio/sound.js';

// Animated title scene: two tanks trading curves over floating islands.
function TitleScene() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas.getContext('2d');
    let frame = 0;
    let scene = null;

    const build = () => {
      const W = Math.max(240, Math.round(window.innerWidth / 3));
      const H = Math.max(160, Math.round(window.innerHeight / 3));
      canvas.width = W;
      canvas.height = H;
      const terrain = new Terrain(W, H, 42);
      const u = Math.min(H, W * 0.62);
      terrain.add(1, W * 0.12, H * 0.8, u * 0.2, u * 0.13);
      terrain.add(1, W * 0.88, H * 0.74, u * 0.19, u * 0.12);
      terrain.add(2, W * 0.27, H * 0.92, u * 0.08, u * 0.15);
      terrain.add(5, W * 0.76, H * 0.93, u * 0.09, u * 0.13);
      terrain.add(4, W * 0.06, H * 0.2, u * 0.08, u * 0.08);
      terrain.add(3, W * 0.94, H * 0.24, u * 0.05, u * 0.14);
      terrain.add(6, W * 0.82, H * 0.1, u * 0.06, u * 0.06);
      terrain.flush();
      scene = {
        W, H, u, terrain,
        bg: paintBackground(W, H, 'aurora', 2024),
        tanks: [buildTank(PALETTES.player), buildTank(PALETTES.rival)],
        comets: [buildComet(PALETTES.player.trail), buildComet(PALETTES.rival.trail)],
      };
    };

    const draw = (ms) => {
      const t = ms / 1000;
      const { W, H, u, terrain, bg, tanks, comets } = scene;
      g.imageSmoothingEnabled = false;
      g.drawImage(bg, 0, 0);
      g.drawImage(terrain.canvas, 0, 0);

      const side = Math.floor(t / 3) % 2;
      const k = Math.min(1, (t % 3) / 2.2);
      const colors = PALETTES[side ? 'rival' : 'player'].trail;
      const point = (s) => {
        const p = side ? 1 - s : s;
        return [
          W * (0.12 + 0.76 * p),
          H * (0.62 - 0.06 * p) - Math.sin(p * Math.PI) * H * 0.34 + Math.sin(p * Math.PI * 7) * H * 0.04,
        ];
      };
      for (let s = Math.max(0, k - 0.45); s < k; s += 0.002) {
        const [x, y] = point(s);
        const age = (k - s) / 0.45;
        g.globalAlpha = 1 - age;
        g.fillStyle = colors[Math.min(3, Math.floor(age * 4))];
        const size = age < 0.3 ? 3 : 2;
        g.fillRect(Math.round(x), Math.round(y), size, size);
      }
      g.globalAlpha = 1;
      if (k < 1) {
        const [x, y] = point(k);
        const [px, py] = point(Math.max(0, k - 0.02));
        g.save();
        g.translate(Math.round(x), Math.round(y));
        g.rotate(Math.atan2(y - py, x - px));
        g.drawImage(comets[side][Math.floor(t * 18) % 6], -23, -10);
        g.restore();
      }

      const scale = u > 260 ? 2 : 1;
      [[0.12, 0.64, 0], [0.88, 0.58, 1]].forEach(([fx, fy, i]) => {
        const bob = Math.round(Math.sin(t * 2 + i * 2) * 2);
        g.drawImage(tanks[i], Math.round(W * fx - 17 * scale), Math.round(H * fy - 14 * scale) + bob, 34 * scale, 26 * scale);
      });
      frame = requestAnimationFrame(draw);
    };

    build();
    frame = requestAnimationFrame(draw);
    window.addEventListener('resize', build);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', build);
    };
  }, []);

  return <canvas ref={ref} className="title-scene" aria-hidden="true" />;
}

export default function Home({ difficulty, setDifficulty, onPlay, onOpen }) {
  return (
    <main className="home">
      <TitleScene />
      <div className="home-content">
        <h1 className="logo">
          <span>Equation</span>
          <span>War</span>
        </h1>
        <p className="tagline">Write y = f(x). Let the curve do the fighting.</p>

        <div className="levels" role="radiogroup" aria-label="Difficulty">
          {Object.entries(DIFFICULTIES).map(([key, d]) => (
            <button
              key={key}
              role="radio"
              aria-checked={difficulty === key}
              className={`level level-${key} ${difficulty === key ? 'on' : ''}`}
              onMouseEnter={() => sound.play('hover')}
              onClick={() => {
                sound.play('click');
                setDifficulty(key);
              }}
            >
              {d.label}
            </button>
          ))}
        </div>
        <p className="blurb">{DIFFICULTIES[difficulty].blurb}</p>

        <button className="btn btn-play" onClick={onPlay}>Play</button>
        <nav className="home-nav">
          <button className="btn" onClick={() => onOpen('help')}>How to play</button>
          <button className="btn" onClick={() => onOpen('settings')}>Settings</button>
          <button className="btn" onClick={() => onOpen('records')}>Records</button>
        </nav>
      </div>
    </main>
  );
}
