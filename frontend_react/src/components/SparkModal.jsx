import React, { useEffect, useState } from 'react';
import { Flame, X } from 'lucide-react';

export default function SparkModal({ open, world, onClose, onCreate, busy }) {
  const starters = world?.interactive_starters || [];
  const formats = world?.formats || [];

  const [title, setTitle] = useState('');
  const [storyFormat, setStoryFormat] = useState('parable');
  const [rangeSpec, setRangeSpec] = useState('');
  const [content, setContent] = useState('');
  const [law, setLaw] = useState('');
  const [relayNote, setRelayNote] = useState('');
  const [targetLength, setTargetLength] = useState(5);

  useEffect(() => {
    if (open && !title && formats.length) {
      const f = formats[0];
      setStoryFormat(f.id);
      setRangeSpec(f.default_range || '');
      setLaw(f.default_law || '');
    }
  }, [open, formats, title]);

  if (!open) return null;

  const applyStarter = (s) => {
    setTitle(s.title);
    setStoryFormat(s.story_format);
    setRangeSpec(s.range_spec || '');
    setContent(s.content);
    setLaw(s.logic_law || '');
    setRelayNote(s.relay_note || '');
  };

  const submit = async (e) => {
    e.preventDefault();
    if (title.trim().length < 3 || content.trim().length < 20) return;
    await onCreate({
      title: title.trim(),
      story_format: storyFormat,
      range_spec: rangeSpec.trim(),
      content: content.trim(),
      logic_laws: law.trim() ? [law.trim()] : [],
      relay_note: relayNote.trim(),
      target_length: Number(targetLength),
      auto_advance_bots: true,
    });
    setTitle('');
    setContent('');
    setRelayNote('');
  };

  return (
    <div className="overlay-backdrop" onClick={onClose} role="presentation">
      <div className="modal-panel" style={{ width: 'min(640px, 96vw)' }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Зажечь искру">
        <div className="modal-head">
          <h2 className="modal-title">Зажечь новую искру</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={16} />
          </button>
        </div>

        {starters.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink-muted)', marginBottom: 6 }}>
              Быстрый старт:
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {starters.map((s) => (
                <button key={s.id} type="button" className="filter-pill" onClick={() => applyStarter(s)}>
                  {s.title}
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={submit}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 160px 92px', gap: 8 }}>
            <div className="field">
              <label htmlFor="spark-title">Название связи</label>
              <input
                id="spark-title"
                className="input"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Например: Часы на тихом вокзале"
              />
            </div>
            <div className="field">
              <label htmlFor="spark-format">Формат</label>
              <select
                id="spark-format"
                className="input"
                value={storyFormat}
                onChange={(e) => setStoryFormat(e.target.value)}
              >
                {formats.map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="spark-len">Звеньев</label>
              <select
                id="spark-len"
                className="input"
                value={targetLength}
                onChange={(e) => setTargetLength(Number(e.target.value))}
              >
                {[3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="spark-content">Завязка (минимум 20 символов)</label>
            <textarea
              id="spark-content"
              className="textarea"
              required
              minLength={20}
              style={{ minHeight: 96 }}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Начните с живого образа, вопроса или противоречия…"
            />
          </div>

          <div className="field">
            <label htmlFor="spark-law">Закон мира (для проверки ИИ-галлюцинаций)</label>
            <input
              id="spark-law"
              className="input"
              value={law}
              onChange={(e) => setLaw(e.target.value)}
              placeholder="Например: Тот, кто говорит неискренне, теряет отражение."
            />
          </div>

          <div className="field">
            <label htmlFor="spark-range">Вектор истории</label>
            <input
              id="spark-range"
              className="input"
              value={rangeSpec}
              onChange={(e) => setRangeSpec(e.target.value)}
              placeholder="От сомнения → к честному действию"
            />
          </div>

          <div className="field">
            <label htmlFor="spark-relay">Записка следующему звену</label>
            <input
              id="spark-relay"
              className="input"
              value={relayNote}
              onChange={(e) => setRelayNote(e.target.value)}
              placeholder="Сохраните живую деталь…"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <button type="button" className="btn" onClick={onClose}>Отмена</button>
            <button type="submit" className="btn btn-primary" disabled={busy || title.trim().length < 3 || content.trim().length < 20}>
              <Flame size={14} />
              <span>Запустить и связать с RAG</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
