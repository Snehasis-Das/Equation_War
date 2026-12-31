import { VOCABULARY, NOT_ALLOWED } from '../math/vocabulary.js';

export default function HowTo() {
  return (
    <div className="howto">
      <p>
        This is a duel of equations. You always move first. Type <code>y = f(x)</code> and
        the curve becomes your attack. <strong>One hit on the rival wins.</strong>
      </p>
      <ul>
        <li>The origin (0, 0) is the centre of the arena. You see only your own coordinates.</li>
        <li>Your curve is plotted exactly as written: <code>y = x</code> goes through the origin, not through you.</li>
        <li>It is swept from x = −w/2 to w/2 and starts where it first comes inside the arena, which must be on your half (x ≤ 0). The rival’s sweeps from right to left.</li>
        <li>Once inside, the moment it touches the top or bottom (y = ±h/2) it burns out.</li>
        <li>A curve explodes on the first obstacle it meets and removes only that part. Keep drilling and you can fly straight through.</li>
        <li>Brass gears are tough. Prism crystals break easily.</li>
      </ul>
      <h3>Aim with your position</h3>
      <p>
        If you are at (a, b), then <code>y = b + m(x - a)</code> is a line through you with slope m.
        Add <code>- k(x - a)^2</code> to bend it downward, or <code>+ k(x - a)^2</code> to bend it upward.
        The <em>Through me</em> button writes that line for you, and clicking your x or y beside the box inserts it.
      </p>
      <h3>What you can write</h3>
      <dl className="fn-list">
        {VOCABULARY.map(([title, items]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd><code>{items.map(([label]) => label).join('   ')}</code></dd>
          </div>
        ))}
      </dl>
      <p className="hint">{NOT_ALLOWED} Capital letters and spaces do not matter.</p>
      <p className="hint">
        Note: <code>1/2x</code> means (1/2)·x. Write <code>1/(2x)</code> for the other meaning.
      </p>
      <h3>Keys</h3>
      <p className="hint">Enter fires · Tab completes a function name · ↑ ↓ recall your old equations · Esc pauses · F11 toggles the browser’s full screen</p>
    </div>
  );
}
