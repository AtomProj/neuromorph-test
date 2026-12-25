import React from 'react';

export default function ForgeOverlay({ text }) {
  if (!text) return null;
  return (
    <div className="overlay-backdrop" style={{ zIndex: 220 }}>
      <div className="forge-card">
        <div className="forge-ring" />
        <div className="serif" style={{ fontSize: 21, fontWeight: 600 }}>{text}</div>
        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
          Выполняются Commit, Ed25519 и маршрутизация XOR…
        </div>
      </div>
    </div>
  );
}
