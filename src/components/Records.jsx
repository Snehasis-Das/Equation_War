import { useState } from 'react';
import { DIFFICULTIES } from '../game/config.js';

export default function Records({ records, onReset }) {
  const [sure, setSure] = useState(false);
  return (
    <>
      <table className="records">
        <thead>
          <tr><th>Level</th><th>Wins</th><th>Losses</th><th>Fewest shots</th><th>Best streak</th></tr>
        </thead>
        <tbody>
          {Object.entries(DIFFICULTIES).map(([key, d]) => (
            <tr key={key}>
              <th scope="row">{d.label}</th>
              <td>{records[key].wins}</td>
              <td>{records[key].losses}</td>
              <td>{records[key].best ?? '—'}</td>
              <td>{records[key].bestStreak}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        className="btn btn-small"
        onClick={() => {
          if (sure) onReset();
          setSure(!sure);
        }}
      >
        {sure ? 'Click again to erase records' : 'Reset records'}
      </button>
    </>
  );
}
