import { useCallback, useEffect, useState } from 'react';
import Home from './components/Home.jsx';
import GameScreen from './components/GameScreen.jsx';
import Modal from './components/Modal.jsx';
import Settings from './components/Settings.jsx';
import HowTo from './components/HowTo.jsx';
import Records from './components/Records.jsx';
import * as sound from './audio/sound.js';
import * as store from './storage.js';

export default function App() {
  const [screen, setScreen] = useState('home');
  const [panel, setPanel] = useState(null); // 'settings' | 'help' | 'records'
  const [settings, setSettings] = useState(store.loadSettings);
  const [difficulty, setDifficulty] = useState(store.loadDifficulty);
  const [records, setRecords] = useState(store.loadRecords);

  useEffect(() => {
    store.saveSettings(settings);
    sound.setVolumes(settings.sfx, settings.music);
  }, [settings]);
  useEffect(() => store.saveDifficulty(difficulty), [difficulty]);
  useEffect(() => store.saveRecords(records), [records]);

  // Browsers only allow audio after the first click or key press.
  useEffect(() => {
    const wake = () => sound.startMusic();
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  const onResult = useCallback(
    (level, won, shots) => setRecords((r) => store.addResult(r, level, won, shots)),
    []
  );

  const open = (name) => {
    sound.play('click');
    setPanel(name);
  };
  const close = () => {
    sound.play('click');
    setPanel(null);
  };

  const play = () => {
    sound.play('click');
    // Go full screen on Play; the game also works in a normal window.
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
    setScreen('game');
  };

  return (
    <div className="app">
      {screen === 'home' ? (
        <Home difficulty={difficulty} setDifficulty={setDifficulty} onPlay={play} onOpen={open} />
      ) : (
        <GameScreen
          difficulty={difficulty}
          settings={settings}
          records={records}
          panelOpen={panel !== null}
          onOpen={open}
          onExit={() => setScreen('home')}
          onResult={onResult}
        />
      )}

      {panel === 'settings' && (
        <Modal title="Settings" onClose={close}>
          <Settings settings={settings} onChange={setSettings} inGame={screen === 'game'} />
        </Modal>
      )}
      {panel === 'help' && (
        <Modal title="How to play" onClose={close} wide>
          <HowTo />
        </Modal>
      )}
      {panel === 'records' && (
        <Modal title="Records" onClose={close}>
          <Records records={records} onReset={() => setRecords(store.emptyRecords())} />
        </Modal>
      )}
    </div>
  );
}
