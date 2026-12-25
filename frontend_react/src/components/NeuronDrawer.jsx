import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Copy, Check, X } from 'lucide-react';

function ReputationRadar({ reputation }) {
  const w = 300;
  const h = 216;
  const cx = 150;
  const cy = 108;
  const radius = 64;

  const axes = [
    { key: 'architect', label: 'Архитектор', angle: -Math.PI / 2 },
    { key: 'visionary', label: 'Провидец', angle: 0 },
    { key: 'catalyst', label: 'Катализатор', angle: Math.PI / 2 },
    { key: 'guardian', label: 'Хранитель', angle: Math.PI },
  ];

  const maxVal = Math.max(
    4,
    reputation?.architect || 0,
    reputation?.visionary || 0,
    reputation?.catalyst || 0,
    reputation?.guardian || 0
  );

  const pt = (angle, r) => [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  const poly = (r) => axes.map((a) => pt(a.angle, r).join(',')).join(' ');
  const dataPoly = axes
    .map((a) => {
      const val = Math.max(0.25, Number(reputation?.[a.key] || 0));
      const rr = Math.min(radius, (val / maxVal) * radius);
      return pt(a.angle, rr).join(',');
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{ width: '100%', maxWidth: '300px', height: 'auto', display: 'block', margin: '0 auto' }}
      role="img"
      aria-label="Радар репутации нейрона"
    >
      {[0.33, 0.66, 1].map((frac) => (
        <polygon
          key={frac}
          points={poly(radius * frac)}
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth="1"
          strokeDasharray={frac < 1 ? '3 3' : undefined}
        />
      ))}
      {axes.map((a) => {
        const [x, y] = pt(a.angle, radius);
        return (
          <line
            key={a.key}
            x1={cx}
            y1={cy}
            x2={x}
            y2={y}
            stroke="var(--border)"
            strokeWidth="1"
          />
        );
      })}
      <polygon
        points={dataPoly}
        fill="var(--primary-soft)"
        stroke="var(--primary)"
        strokeWidth="2"
      />
      {axes.map((a) => {
        const val = Number(reputation?.[a.key] || 0);
        const rr = Math.min(radius, (Math.max(0.25, val) / maxVal) * radius);
        const [dx, dy] = pt(a.angle, rr);
        const [lx, ly] = pt(a.angle, radius + 20);
        const anchor = a.key === 'guardian' ? 'end' : a.key === 'visionary' ? 'start' : 'middle';
        const labelY = a.key === 'architect' ? ly - 2 : a.key === 'catalyst' ? ly + 4 : ly;
        return (
          <g key={a.key}>
            <circle cx={dx} cy={dy} r="3.5" fill="var(--amber)" />
            <text
              x={lx}
              y={labelY}
              textAnchor={anchor}
              fill="var(--ink-soft)"
              fontSize="11"
              fontWeight="600"
            >
              {a.label}
            </text>
            <text
              x={lx}
              y={labelY + 13}
              textAnchor={anchor}
              fill="var(--ink-muted)"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {val.toFixed(1)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function NeuronDrawer({ open, world, onClose, onSelectRole }) {
  const [copied, setCopied] = useState(false);
  const [showTactics, setShowTactics] = useState(false);

  if (!open || !world) return null;
  const { player, network_stats: stats, human_roles: roles, tactics } = world;

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(player.ephemeral_hash);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()} aria-label="Паспорт нейрона">
        <div className="modal-head" style={{ marginBottom: 4 }}>
          <div>
            <h2 className="modal-title" style={{ fontSize: 22 }}>{player.display_name}</h2>
            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              Эпоха <span className="mono">{world.epoch_id}</span> · {world.llm_mode}
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть панель">
            <X size={16} />
          </button>
        </div>

        <div className="card" style={{ padding: '8px 10px' }}>
          <ReputationRadar reputation={player.reputation} />
        </div>

        <div className="stat-grid-2">
          <div className="stat-tile">
            <div className="stat-tile-label">Импульсы</div>
            <div className="stat-tile-val" style={{ color: 'var(--amber)' }}>
              {player.impulse_balance.toFixed(1)} ⚡
            </div>
          </div>
          <div className="stat-tile">
            <div className="stat-tile-label">Резонанс</div>
            <div className="stat-tile-val" style={{ color: 'var(--primary)' }}>
              {Math.round(player.resonance_score)} ✦
            </div>
          </div>
          <div className="stat-tile">
            <div className="stat-tile-label">Пробуждено / Всего</div>
            <div className="stat-tile-val">
              {stats.awakened_chains} / {stats.total_chains}
            </div>
          </div>
          <div className="stat-tile">
            <div className="stat-tile-label">Энергия поля</div>
            <div className="stat-tile-val">{Math.round(stats.total_energy)}</div>
          </div>
        </div>

        <div>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Активная роль</div>
          <div className="role-grid-2">
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`role-card ${player.active_role === r.id ? 'active' : ''}`}
                onClick={() => onSelectRole(r.id)}
              >
                <div className="role-card-title">{r.label}</div>
                <div className="role-card-sub">{r.tagline}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="card" style={{ padding: '9px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>Эфемерный хэш эпохи</div>
            <div className="mono" style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {player.ephemeral_hash}
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={copyKey} title="Скопировать ключ">
            {copied ? <Check size={14} style={{ color: 'var(--sage)' }} /> : <Copy size={14} />}
          </button>
        </div>

        <div className="card" style={{ padding: '8px 12px' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ width: '100%', justifyContent: 'space-between', padding: '0 2px' }}
            onClick={() => setShowTactics((v) => !v)}
          >
            <span>Память Мета-Наблюдателя ({tactics.length})</span>
            {showTactics ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          {showTactics && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
              {tactics.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>Пока наблюдений нет.</div>
              ) : (
                tactics.map((t) => (
                  <div key={t.pattern_name} style={{ fontSize: 11.5, borderTop: '1px solid var(--border)', paddingTop: 6 }}>
                    <div style={{ fontWeight: 600 }}>
                      {t.pattern_name} <span className="mono" style={{ color: 'var(--ink-muted)' }}>×{t.times_observed}</span>
                    </div>
                    <div style={{ color: 'var(--ink-muted)', marginTop: 2 }}>{t.observation}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
