import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Download, Sparkles, Square, Volume2 } from 'lucide-react';
import {
  buildArtifactSpec,
  buildArtifactSvgMarkup,
  playArtifactMelody,
} from '../utils/blockArtifact.js';

export default function BlockArtifactCard({
  linkHash,
  title = '',
  stepIndex = 0,
  subtitle = '',
  theme = 'dark',
  compact = false,
}) {
  const uid = useId().replace(/:/g, '');
  const spec = useMemo(
    () => buildArtifactSpec(linkHash, title, subtitle),
    [linkHash, title, subtitle]
  );

  const [playing, setPlaying] = useState(false);
  const [activeNoteIdx, setActiveNoteIdx] = useState(-1);
  const stopRef = useRef(null);

  useEffect(() => {
    return () => {
      if (stopRef.current) {
        stopRef.current();
        stopRef.current = null;
      }
    };
  }, [linkHash]);

  const togglePlay = () => {
    if (playing) {
      stopRef.current?.();
      stopRef.current = null;
      setPlaying(false);
      setActiveNoteIdx(-1);
      return;
    }
    setPlaying(true);
    stopRef.current = playArtifactMelody(spec, {
      onNote: (idx) => setActiveNoteIdx(idx),
      onEnd: () => {
        setPlaying(false);
        setActiveNoteIdx(-1);
        stopRef.current = null;
      },
    });
  };

  const downloadSvg = () => {
    const markup = buildArtifactSvgMarkup(spec, theme);
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const shortHash = String(linkHash || spec.seedHex).slice(0, 8);
    a.download = `neuromorph-block-${stepIndex}-${shortHash}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const bgColor = theme === 'light' ? '#ebe5d8' : '#061317';

  return (
    <div className={`artifact-card ${compact ? 'compact' : ''}`} aria-label={`Артефакт блока #${stepIndex}`}>
      <div className="artifact-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Sparkles size={13} style={{ color: 'var(--amber)' }} />
          <span className="artifact-title">Артефакт блока #{stepIndex}: {spec.name}</span>
        </div>
        <span className="status-badge status-awakened" style={{ padding: '1px 7px', fontSize: 10.5 }}>
          {spec.rarity}
        </span>
      </div>

      <div className="artifact-svg-frame">
        <svg viewBox="0 0 320 180" role="img" aria-label={`Генеративный образ блока #${stepIndex}`}>
          <defs>
            <radialGradient id={`ag1-${uid}`} cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor={spec.colors[0]} stopOpacity="0.32" />
              <stop offset="100%" stopColor={bgColor} stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`ag2-${uid}`} cx="72%" cy="68%" r="55%">
              <stop offset="0%" stopColor={spec.colors[1]} stopOpacity="0.28" />
              <stop offset="100%" stopColor={bgColor} stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="320" height="180" fill={bgColor} />
          <rect width="320" height="180" fill={`url(#ag1-${uid})`} />
          <rect width="320" height="180" fill={`url(#ag2-${uid})`} />
          {spec.spores.map((sp, idx) => (
            <circle key={idx} cx={sp.x} cy={sp.y} r={sp.r} fill={sp.color} fillOpacity={sp.opacity} />
          ))}
          {spec.rings.map((r, idx) => (
            <circle
              key={idx}
              cx={spec.cx}
              cy={spec.cy}
              r={r.r}
              fill="none"
              stroke={r.color}
              strokeOpacity={r.opacity}
              strokeWidth="1.2"
              strokeDasharray={r.dash || undefined}
            />
          ))}
          {spec.dendrites.map((d, idx) => (
            <g key={idx}>
              <path
                d={d.d}
                fill="none"
                stroke={d.color}
                strokeOpacity="0.72"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
              <path
                d={d.subD}
                fill="none"
                stroke={d.color}
                strokeOpacity="0.4"
                strokeWidth="1"
                strokeLinecap="round"
              />
              <circle cx={d.ex} cy={d.ey} r={d.nodeR} fill={d.color} />
              <circle cx={d.sx} cy={d.sy} r="1.8" fill={d.color} fillOpacity="0.85" />
            </g>
          ))}
          <circle cx={spec.cx} cy={spec.cy} r="14" fill={spec.colors[0]} fillOpacity="0.28" />
          <circle cx={spec.cx} cy={spec.cy} r="7.5" fill={spec.colors[2]} />
          <circle cx={spec.cx - 2} cy={spec.cy - 2} r="2.5" fill={bgColor} fillOpacity="0.7" />
        </svg>
      </div>

      <div className="artifact-meta">
        <span className="mono">#{spec.seedHex}</span>
        <span>·</span>
        <span>{spec.scaleName}</span>
        {title && (
          <>
            <span>·</span>
            <span>{title}</span>
          </>
        )}
      </div>

      <div className="artifact-footer">
        <div className="artifact-eq" aria-hidden="true">
          {spec.notes.map((n, idx) => {
            const active = activeNoteIdx === idx;
            const h = active ? Math.max(8, Math.round((n.heightPct / 100) * 16)) : Math.max(4, Math.round((n.heightPct / 100) * 9));
            return (
              <span
                key={idx}
                className={`artifact-eq-bar ${active ? 'active' : ''}`}
                style={{ height: h }}
              />
            );
          })}
        </div>

        <div className="artifact-actions">
          <button type="button" className="btn btn-sm btn-primary" onClick={togglePlay}>
            {playing ? <Square size={12} /> : <Volume2 size={12} />}
            <span>{playing ? 'Стоп' : 'Слушать мелодию'}</span>
          </button>
          <button type="button" className="btn btn-sm" onClick={downloadSvg}>
            <Download size={12} />
            <span>Скачать SVG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
