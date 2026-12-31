import * as sound from '../audio/sound.js';
import { THEMES } from '../game/background.js';

function Choice({ label, value, options, onPick, note }) {
  return (
    <div className="setting">
      <div>
        <span className="setting-label">{label}</span>
        {note && <span className="setting-note">{note}</span>}
      </div>
      <div className="segmented">
        {options.map(([v, text]) => (
          <button
            key={String(v)}
            className={v === value ? 'on' : ''}
            aria-pressed={v === value}
            onClick={() => {
              sound.play('click');
              onPick(v);
            }}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function Slider({ label, value, onPick }) {
  return (
    <label className="setting">
      <span className="setting-label">{label}</span>
      <span className="slider">
        <input
          type="range" min="0" max="1" step="0.05" value={value}
          onChange={(e) => onPick(Number(e.target.value))}
          onPointerUp={() => sound.play('click')}
        />
        <output>{Math.round(value * 100)}%</output>
      </span>
    </label>
  );
}

export default function Settings({ settings, onChange, inGame }) {
  const set = (key) => (value) => onChange({ ...settings, [key]: value });
  const later = inGame ? 'Applies from the next arena' : '';

  return (
    <>
      <Slider label="Sound effects" value={settings.sfx} onPick={set('sfx')} />
      <Slider label="Music" value={settings.music} onPick={set('music')} />
      <Choice label="Screen shake" value={settings.shake} onPick={set('shake')} options={[[true, 'On'], [false, 'Off']]} />
      <Choice label="Particles" value={settings.particles} onPick={set('particles')} options={[['high', 'Full'], ['low', 'Light']]} />
      <Choice label="Attack speed" value={settings.speed} onPick={set('speed')} options={[['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']]} />
      <Choice label="Old shot traces" value={settings.ghosts} onPick={set('ghosts')} options={[[true, 'Show'], [false, 'Hide']]} />
      <Choice
        label="Grid" value={settings.grid} onPick={set('grid')}
        note="Auto follows the difficulty"
        options={[['auto', 'Auto'], ['off', 'Off'], ['axes', 'Axes'], ['grid', 'Grid']]}
      />
      <Choice
        label="Coordinate units" value={settings.units} onPick={set('units')}
        note={later || 'Grid: arena is 24 units tall'}
        options={[['grid', 'Grid units'], ['pixels', 'Screen pixels']]}
      />
      <Choice
        label="Sky" value={settings.theme} onPick={set('theme')} note={later}
        options={[['random', 'Random'], ...Object.entries(THEMES).map(([k, t]) => [k, t.name])]}
      />
    </>
  );
}
