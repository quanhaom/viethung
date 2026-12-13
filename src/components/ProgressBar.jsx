import React from 'react';
import { fmt } from '../services/api.js';

export default function ProgressBar({ label, done, target, unit = '' }) {
  const actual = Number(done ?? 0);
  const goal = Number(target ?? 0);
  const percent = goal > 0 ? Math.min(100, Math.max(0, actual / goal * 100)) : 100;
  return <div className="dt-progress">
    <div className="dt-progress-label"><span>{label}</span><strong>{goal > 0 ? `${fmt(actual)} / ${fmt(goal)} ${unit}` : 'Không yêu cầu'}</strong></div>
    <progress aria-label={label} value={percent} max="100" />
    <small>{goal > 0 ? `Còn thiếu ${fmt(Math.max(0, goal - actual))} ${unit}` : 'Không có chỉ tiêu trong chương trình'}</small>
  </div>;
}
