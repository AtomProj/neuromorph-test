import React, { useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';

export default function PresenceModal({ open, challenge, onClose, onRedraw, onComplete, busy }) {
  const [note, setNote] = useState('');

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    if (!challenge) return;
    await onComplete(challenge.id, note);
    setNote('');
  };

  return (
    <div className="overlay-backdrop" onClick={onClose} role="presentation">
      <div className="modal-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Вкус Настоящего">
        <div className="modal-head">
          <h2 className="modal-title">Вкус Настоящего</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={16} />
          </button>
        </div>

        {challenge ? (
          <form onSubmit={submit}>
            <div className="card" style={{ marginBottom: 14, background: 'var(--bg-elev)' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--amber)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {challenge.category}
              </div>
              <h3 className="serif" style={{ fontSize: 22, margin: '4px 0 8px' }}>
                {challenge.title}
              </h3>
              <p style={{ margin: 0, color: 'var(--ink-soft)', fontSize: 13.5 }}>
                {challenge.action_prompt}
              </p>
            </div>

            <div className="field">
              <label htmlFor="presence-note">Живое ощущение (по желанию — можно вплести в сюжет)</label>
              <textarea
                id="presence-note"
                className="textarea"
                placeholder={challenge.weave_template || 'Что вы заметили прямо сейчас?'}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 12 }}>
              <button type="button" className="btn" onClick={onRedraw} disabled={busy}>
                <RefreshCw size={14} />
                <span>Другое</span>
              </button>
              <button type="submit" className="btn btn-amber" disabled={busy}>
                <Sparkles size={14} />
                <span>Прожил момент</span>
              </button>
            </div>
          </form>
        ) : (
          <div style={{ color: 'var(--ink-muted)', padding: '20px 0' }}>Загружаю практику…</div>
        )}
      </div>
    </div>
  );
}
