import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Heart,
  Link2,
  Lock,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import BlockArtifactCard from './BlockArtifactCard.jsx';

const STATUS_LABEL = {
  active: 'Активна',
  voting: 'Совет Резонанса',
  awakened: 'Пробуждена',
  dormant: 'Спящий узел',
};

const MOVE_KIND_LABEL = {
  twist: 'Поворот',
  logic: 'Закон цепи',
  human: 'Живой отклик',
};

export default function StoryChamber({
  chain,
  theme = 'dark',
  loading,
  busy,
  onSelectChain,
  onJoinChain,
  onSubmitLink,
  onTrustLink,
  onRepairLink,
  onConsensusAttest,
  onAdvanceStep,
  onSubmitResonance,
  onBoostChain,
  onLoadMinigame,
  onSolveMinigame,
  onVerifyChain,
  onTamperTest,
  onDefendInArena,
}) {
  const [tab, setTab] = useState('play');
  const [entryIdx, setEntryIdx] = useState(null);
  const [content, setContent] = useState('');
  const [newLaw, setNewLaw] = useState('');
  const [relayNote, setRelayNote] = useState('');
  const [moveType, setMoveType] = useState('custom');
  const [repairOpenStep, setRepairOpenStep] = useState(null);
  const [repairType, setRepairType] = useState('hallucination');
  const [artifactOpenSteps, setArtifactOpenSteps] = useState({});
  const [suspectedSteps, setSuspectedSteps] = useState([]);
  const [bestHumanStep, setBestHumanStep] = useState(0);
  const [voteNote, setVoteNote] = useState('');
  const [minigame, setMinigame] = useState(null);
  const [minigameResult, setMinigameResult] = useState(null);
  const [selectedBlockIdx, setSelectedBlockIdx] = useState(0);
  const [verifyReport, setVerifyReport] = useState(null);
  const [tamperReport, setTamperReport] = useState(null);

  useEffect(() => {
    setEntryIdx(null);
    setRepairOpenStep(null);
    setArtifactOpenSteps({});
    setMinigame(null);
    setMinigameResult(null);
    setVerifyReport(null);
    setTamperReport(null);
    setSuspectedSteps([]);
    setBestHumanStep(0);
    setSelectedBlockIdx(chain?.links?.length ? chain.links[chain.links.length - 1].step_index : 0);
  }, [chain?.id]);

  if (!chain) {
    return (
      <section className="chamber-pane">
        <div className="chamber-scroll" style={{ justifyContent: 'center', alignItems: 'center', color: 'var(--ink-muted)' }}>
          {loading ? 'Загружаю связь…' : 'Выберите узел на графе'}
        </div>
      </section>
    );
  }

  const links = chain.links || [];
  const pendingCount = links.filter((l) => l.consensus_status === 'pending_consensus').length;
  const selectedBlock = links.find((l) => l.step_index === selectedBlockIdx) || links[0];

  const handleLinkSubmit = async (e) => {
    e.preventDefault();
    if (content.trim().length < 15) return;
    await onSubmitLink(chain.id, {
      content: content.trim(),
      new_law: newLaw.trim() || null,
      relay_note: relayNote.trim(),
      auto_advance_bots: true,
      move_type: moveType,
    });
    setContent('');
    setNewLaw('');
    setRelayNote('');
    setMoveType('custom');
  };

  const applyTacticalCard = (card) => {
    setContent(card.draft || '');
    setMoveType(card.id || 'custom');
  };

  const toggleSuspect = (idx) => {
    setSuspectedSteps((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  const loadMg = async () => {
    const mg = await onLoadMinigame(chain.id);
    setMinigame(mg);
    setMinigameResult(null);
  };

  const solveMg = async (idx) => {
    const res = await onSolveMinigame(chain.id, idx);
    setMinigameResult(res);
  };

  const runVerify = async () => {
    const rep = await onVerifyChain(chain.id);
    setVerifyReport(rep);
    setTamperReport(null);
  };

  const runTamper = async () => {
    const rep = await onTamperTest(chain.id, selectedBlock ? selectedBlock.step_index : 0);
    setTamperReport(rep);
  };

  return (
    <section className="chamber-pane" aria-label="Камера связи">
      <div className="chamber-header">
        <div className="chamber-title-row">
          <h2 className="chamber-title">{chain.title}</h2>
          <span className={`status-badge status-${chain.status}`}>
            {STATUS_LABEL[chain.status] || chain.status}
          </span>
        </div>
        <div className="chamber-meta">
          <span>{chain.story_format_label}</span>
          <span>Звеньев: {chain.current_length}/{chain.target_length}</span>
          <span>Целостность: {Math.round(chain.coherence_score)}%</span>
          <span>Энергия: {Math.round(chain.total_energy)}</span>
          {onDefendInArena && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ height: 24, padding: '0 8px', fontSize: 11, marginLeft: 'auto' }}
              onClick={() => onDefendInArena(chain.id)}
              title="Отправиться в Синапс-Арену и защитить этот узел от ИИ-саботажа"
            >
              <ShieldCheck size={12} style={{ color: 'var(--primary)' }} />
              <span>Защитить на Арене</span>
            </button>
          )}
        </div>
      </div>

      <div className="chamber-tabs" role="tablist">
        <button
          id="tab-play-btn"
          type="button"
          role="tab"
          aria-selected={tab === 'play'}
          className={`tab-btn ${tab === 'play' ? 'active' : ''}`}
          onClick={() => setTab('play')}
        >
          <span>Игра</span>
          {pendingCount > 0 && <span className="tab-count">{pendingCount}</span>}
        </button>
        <button
          id="tab-links-btn"
          type="button"
          role="tab"
          aria-selected={tab === 'links'}
          className={`tab-btn ${tab === 'links' ? 'active' : ''}`}
          onClick={() => setTab('links')}
        >
          <span>Связи и Контур</span>
        </button>
        <button
          id="tab-chain-btn"
          type="button"
          role="tab"
          aria-selected={tab === 'chain'}
          className={`tab-btn ${tab === 'chain' ? 'active' : ''}`}
          onClick={() => setTab('chain')}
        >
          <span>NeuroChain</span>
        </button>
      </div>

      <div className="chamber-scroll">
        {tab === 'play' && (
          <>
            {chain.status === 'active' && !chain.joined_by_player && chain.entry_challenge && (
              <div className="entry-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 13 }}>
                  <Lock size={14} style={{ color: 'var(--amber)' }} />
                  <span>Условие входа: {chain.entry_condition_label}</span>
                </div>
                <p style={{ margin: '8px 0 6px', fontSize: 13, color: 'var(--ink-soft)' }}>
                  {chain.entry_challenge.question}
                </p>
                {(chain.entry_challenge.options || []).map((opt) => {
                  const optIdx = typeof opt === 'object' ? opt.index : 0;
                  const optText = typeof opt === 'object' ? opt.text : String(opt);
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      className={`entry-option ${entryIdx === optIdx ? 'selected' : ''}`}
                      onClick={() => setEntryIdx(optIdx)}
                    >
                      <span className="mono" style={{ color: 'var(--ink-muted)', fontSize: 11 }}>{optIdx + 1}.</span>
                      <span>{optText}</span>
                    </button>
                  );
                })}
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busy || ((chain.entry_challenge.options || []).length > 0 && entryIdx === null)}
                    onClick={() => onJoinChain(chain.id, entryIdx)}
                  >
                    <span>Войти в связь</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            )}

            {links.map((link) => {
              const isPending = link.consensus_status === 'pending_consensus';
              const isDisputed = link.consensus_status === 'disputed';
              const atts = link.consensus_attestations || [];
              const hasHuman = atts.some((a) => a.side_role === 'human_witness');

              return (
                <article
                  key={link.id}
                  className={`link-card ${isPending ? 'is-pending' : ''} ${isDisputed ? 'is-disputed' : ''}`}
                >
                  <div className="link-head">
                    <div className="link-author">
                      <span className="link-idx">#{link.step_index}</span>
                      <span>{link.revealed_author ? link.revealed_author.display_name : link.mask_label}</span>
                      {link.is_you && <span className="status-badge status-active" style={{ padding: '1px 7px' }}>Вы</span>}
                      {link.revealed_author && (
                        <span className={`status-badge ${link.revealed_author.is_human ? 'status-awakened' : 'status-dormant'}`} style={{ padding: '1px 7px' }}>
                          {link.revealed_author.is_human ? 'Человек' : link.revealed_author.archetype_title}
                        </span>
                      )}
                    </div>
                    <span className={`status-badge ${isPending ? 'status-pending' : isDisputed ? 'status-disputed' : 'status-awakened'}`}>
                      {isPending ? (
                        <>
                          <Clock size={11} />
                          {link.consensus_signed_count}/3
                        </>
                      ) : isDisputed ? (
                        <>
                          <ShieldAlert size={11} />
                          Оспорен
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={11} />
                          3/3
                        </>
                      )}
                    </span>
                  </div>

                  <p className="link-body">{link.content}</p>

                  {link.relay_note && <div className="link-note">{link.relay_note}</div>}
                  {link.parallel_content && <div className="link-parallel">{link.parallel_content}</div>}

                  {link.revealed_distortion && (
                    <div style={{ fontSize: 11.5, color: 'var(--coral)', marginBottom: 8, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                      <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                      <span>{link.revealed_distortion.clue}</span>
                    </div>
                  )}

                  {link.bot_scratchpad?.internal_thought && (
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginBottom: 8, fontStyle: 'italic' }}>
                      Замысел ИИ: «{link.bot_scratchpad.internal_thought}»
                    </div>
                  )}

                  {isPending && (
                    <div className="consensus-box">
                      <div style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Clock size={13} style={{ color: 'var(--amber)' }} />
                        <span>Блок ждёт консенсуса 3-й стороны перед фиксацией</span>
                      </div>
                      <div className="consensus-sides">
                        {atts.map((a) => (
                          <span key={a.side_role} className="side-chip signed">
                            ✓ {a.side_label}
                          </span>
                        ))}
                        {!hasHuman && (
                          <span className="side-chip waiting">⏳ Живой Свидетель</span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          id={`consensus-approve-${link.step_index}`}
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busy}
                          onClick={async () => {
                            await onConsensusAttest(chain.id, link.step_index, 'approve');
                            setArtifactOpenSteps((prev) => ({ ...prev, [link.step_index]: true }));
                          }}
                        >
                          <ShieldCheck size={13} />
                          <span>Подписать 3/3 (Зафиксировать)</span>
                        </button>
                        <button
                          id={`consensus-dispute-${link.step_index}`}
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busy}
                          onClick={() => onConsensusAttest(chain.id, link.step_index, 'dispute')}
                        >
                          <ShieldAlert size={13} />
                          <span>Оспорить (Подозрение ИИ)</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {!isPending && !isDisputed && (
                    <div className="link-actions">
                      <div className="link-action-group">
                        {!chain.revealed && (
                          <>
                            <button
                              type="button"
                              className={`btn btn-sm ${link.trusted_by_player ? 'btn-primary' : ''}`}
                              disabled={busy || link.is_you}
                              onClick={() => onTrustLink(chain.id, link.step_index)}
                            >
                              <Heart size={12} fill={link.trusted_by_player ? 'currentColor' : 'none'} />
                              <span>{link.trust_count}</span>
                            </button>

                            {!link.is_you && !link.is_repaired && (
                              <button
                                type="button"
                                className="btn btn-sm"
                                disabled={busy}
                                onClick={() =>
                                  setRepairOpenStep((prev) => (prev === link.step_index ? null : link.step_index))
                                }
                              >
                                <Zap size={12} style={{ color: 'var(--amber)' }} />
                                <span>Поймать ложь</span>
                              </button>
                            )}
                            {link.is_repaired && (
                              <span className="status-badge status-awakened" style={{ fontSize: 10.5 }}>
                                Искажение обезврежено
                              </span>
                            )}
                          </>
                        )}
                        {link.crypto?.link_hash && (
                          <button
                            type="button"
                            className={`btn btn-sm ${artifactOpenSteps[link.step_index] ? 'btn-primary' : ''}`}
                            onClick={() =>
                              setArtifactOpenSteps((prev) => ({
                                ...prev,
                                [link.step_index]: !prev[link.step_index],
                              }))
                            }
                          >
                            <Sparkles size={12} />
                            <span>Артефакт</span>
                          </button>
                        )}
                      </div>
                      <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                        {link.crypto?.link_hash?.slice(0, 10)}…
                      </span>
                    </div>
                  )}

                  {!isPending && !isDisputed && link.crypto?.link_hash && artifactOpenSteps[link.step_index] && (
                    <BlockArtifactCard
                      linkHash={link.crypto.link_hash}
                      title={chain.title}
                      stepIndex={link.step_index}
                      subtitle={chain.story_format_label}
                      theme={theme}
                      compact
                    />
                  )}

                  {repairOpenStep === link.step_index && (
                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <select
                        className="select-sm"
                        value={repairType}
                        onChange={(e) => setRepairType(e.target.value)}
                      >
                        <option value="hallucination">Галлюцинация (нарушение закона)</option>
                        <option value="discord">Разлад (саботаж доверия)</option>
                      </select>
                      <button
                        type="button"
                        className="btn btn-amber btn-sm"
                        disabled={busy}
                        onClick={async () => {
                          await onRepairLink(chain.id, link.step_index, { claimed_type: repairType });
                          setRepairOpenStep(null);
                        }}
                      >
                        Проверить гипотезу
                      </button>
                    </div>
                  )}
                </article>
              );
            })}

            {chain.status === 'active' && chain.joined_by_player && (
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">
                    <Sparkles size={14} style={{ color: 'var(--primary)' }} />
                    <span>Ваш ход</span>
                  </h3>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={busy}
                    onClick={() => onAdvanceStep(chain.id)}
                  >
                    +1 ход сети
                  </button>
                </div>

                {chain.tactical_moves?.length > 0 && (
                  <div className="tactical-grid" style={{ marginBottom: 10 }}>
                    {chain.tactical_moves.slice(0, 3).map((m) => (
                      <button
                        key={m.id || m.label}
                        type="button"
                        className="tactical-card"
                        onClick={() => applyTacticalCard(m)}
                      >
                        <span className="tactical-kind">{m.effect || MOVE_KIND_LABEL[m.id] || m.label}</span>
                        <span className="tactical-label">{m.label}</span>
                        <span className="tactical-preview">{m.summary || m.draft}</span>
                      </button>
                    ))}
                  </div>
                )}

                <form onSubmit={handleLinkSubmit}>
                  <div className="field">
                    <textarea
                      id="composer-textarea"
                      className="textarea"
                      placeholder="Продолжите живую мысль (минимум 15 символов)…"
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <input
                      className="input"
                      style={{ height: 32, fontSize: 12 }}
                      placeholder="Новый закон мира (необязательно)"
                      value={newLaw}
                      onChange={(e) => setNewLaw(e.target.value)}
                    />
                    <input
                      className="input"
                      style={{ height: 32, fontSize: 12 }}
                      placeholder="Записка следующему звену"
                      value={relayNote}
                      onChange={(e) => setRelayNote(e.target.value)}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={busy || content.trim().length < 15}
                    >
                      <Send size={13} />
                      <span>Отправить звено</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {chain.status === 'voting' && (
              <div className="card" style={{ borderColor: 'var(--amber)' }}>
                <h3 className="card-title" style={{ marginBottom: 8 }}>
                  <Sparkles size={14} style={{ color: 'var(--amber)' }} />
                  <span>Совет Резонанса — откройте истинных авторов</span>
                </h3>
                <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginBottom: 8 }}>
                  Отметьте шаги, которые кажутся работой ИИ, и выберите самый живой человеческий шаг.
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                  {links.map((l) => (
                    <div
                      key={l.step_index}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '6px 10px',
                        borderRadius: 8,
                        background: 'var(--bg-elev)',
                        border: '1px solid var(--border)',
                        fontSize: 12,
                      }}
                    >
                      <span className="mono">#{l.step_index} {l.mask_label}</span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${suspectedSteps.includes(l.step_index) ? 'btn-danger' : ''}`}
                          style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                          onClick={() => toggleSuspect(l.step_index)}
                        >
                          Подозреваю ИИ
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${bestHumanStep === l.step_index ? 'btn-primary' : ''}`}
                          style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                          onClick={() => setBestHumanStep(l.step_index)}
                        >
                          Самый живой
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <input
                  className="input"
                  style={{ height: 32, fontSize: 12, marginBottom: 10 }}
                  placeholder="Короткое обоснование…"
                  value={voteNote}
                  onChange={(e) => setVoteNote(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-amber btn-sm"
                  disabled={busy}
                  onClick={() =>
                    onSubmitResonance(chain.id, {
                      suspected_ai_steps: suspectedSteps,
                      best_human_step: bestHumanStep,
                      reasoning_note: voteNote,
                    })
                  }
                >
                  Раскрыть авторов и подвести итог
                </button>
              </div>
            )}

            {chain.revealed && (
              <div className="card" style={{ borderColor: chain.human_victory ? 'var(--sage)' : 'var(--border-strong)' }}>
                <div className="card-title" style={{ marginBottom: 4 }}>
                  {chain.human_victory ? 'Связь пробуждена людьми' : 'Цепь завершилась'}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>
                  Точность выявления ИИ: <strong className="mono">{Math.round((chain.detection_accuracy || 0) * 100)}%</strong>
                  {' · '}Энергия поля: <strong className="mono">{Math.round(chain.total_energy)}</strong>
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'links' && (
          <>
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <Sparkles size={14} style={{ color: 'var(--amber)' }} />
                  <span>Оценка ИИ-куратора</span>
                </h3>
                <button type="button" className="btn btn-amber btn-sm" disabled={busy} onClick={() => onBoostChain(chain.id)}>
                  <Zap size={12} />
                  <span>+10 энергии</span>
                </button>
              </div>
              <div className="curator-bars">
                {[
                  ['Оригинальность', chain.curator?.originality || 0],
                  ['Логика', chain.curator?.logic || 0],
                  ['Увлекательность', chain.curator?.engagement || 0],
                ].map(([label, val]) => (
                  <div key={label} className="metric-bar-wrap">
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>{label}</span>
                      <span className="mono">{Math.round(val)}</span>
                    </div>
                    <div className="metric-bar-track">
                      <div className="metric-bar-fill" style={{ width: `${Math.min(100, Math.max(0, val))}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              {chain.curator?.note && (
                <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>{chain.curator.note}</div>
              )}
            </div>

            <div className="card">
              <h3 className="card-title" style={{ marginBottom: 8 }}>
                <Link2 size={14} style={{ color: 'var(--primary)' }} />
                <span>Исходящие [[Wiki-связи]]</span>
              </h3>
              <div className="wikilink-list">
                {(chain.rag_context_refs || []).length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Это корневой узел без родительского контекста.</div>
                ) : (
                  (chain.rag_context_refs || []).map((ref) => (
                    <button
                      key={ref.chain_id}
                      type="button"
                      className="wikilink-item"
                      onClick={() => onSelectChain(ref.chain_id)}
                    >
                      <span style={{ fontSize: 12.5, fontWeight: 600 }}>[[{ref.title}]]</span>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--primary)' }}>
                        {Math.round(ref.similarity_pct || 0)}%
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="card">
              <h3 className="card-title" style={{ marginBottom: 8 }}>
                <Link2 size={14} style={{ color: 'var(--sage)' }} />
                <span>Входящие упоминания (backlinks)</span>
              </h3>
              <div className="wikilink-list">
                {(chain.backlinks || []).length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>На эту связь пока нет ссылок.</div>
                ) : (
                  (chain.backlinks || []).map((bl) => (
                    <button
                      key={bl.chain_id}
                      type="button"
                      className="wikilink-item"
                      onClick={() => onSelectChain(bl.chain_id)}
                    >
                      <span style={{ fontSize: 12.5, fontWeight: 600 }}>← {bl.title}</span>
                      <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{bl.kind}</span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="card">
              <h3 className="card-title" style={{ marginBottom: 6 }}>Законы мира</h3>
              {(chain.all_logic_laws || []).length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Особых законов пока не задано.</div>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--ink-soft)' }}>
                  {(chain.all_logic_laws || []).map((law, i) => (
                    <li key={i} style={{ marginBottom: 4 }}>{law}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Контур Синапса (логика)</h3>
                <button type="button" className="btn btn-sm" disabled={busy} onClick={loadMg}>
                  {minigame ? 'Обновить' : 'Запустить'}
                </button>
              </div>
              {minigame ? (
                <div>
                  {minigame.title && (
                    <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>{minigame.title}</div>
                  )}
                  <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginBottom: 8 }}>
                    {minigame.instruction || minigame.question || minigame.prompt}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {(minigame.options || []).map((opt) => {
                      const optIdx = typeof opt === 'object' ? opt.index : 0;
                      const optText = typeof opt === 'object' ? opt.text : String(opt);
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          className="entry-option"
                          style={{ marginTop: 0 }}
                          disabled={busy || Boolean(minigameResult)}
                          onClick={() => solveMg(optIdx)}
                        >
                          <span className="mono" style={{ color: 'var(--ink-muted)' }}>{optIdx + 1}.</span>
                          <span>{optText}</span>
                        </button>
                      );
                    })}
                  </div>
                  {minigameResult && (
                    <div
                      style={{
                        marginTop: 8,
                        fontSize: 12,
                        fontWeight: 600,
                        color: minigameResult.correct ? 'var(--sage)' : 'var(--coral)',
                      }}
                    >
                      {minigameResult.message}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  Короткая логическая проверка связности цепи за награду в энергии и репутации.
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'chain' && (
          <>
            <div className="card">
              <div className="card-header" style={{ flexWrap: 'wrap' }}>
                <h3 className="card-title">Блоки NeuroChain (3/3 консенсус)</h3>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={runVerify}>
                    <ShieldCheck size={13} />
                    <span>Волна верификации</span>
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={runTamper}>
                    <AlertTriangle size={13} />
                    <span>Тест на подмену</span>
                  </button>
                </div>
              </div>

              <div className="dna-strip">
                {links.map((l, idx) => {
                  const vItem = verifyReport?.details?.find((d) => d.step_index === l.step_index);
                  const tItem = tamperReport?.steps?.find((s) => s.step_index === l.step_index);
                  const cls = [
                    'dna-block',
                    selectedBlock?.step_index === l.step_index ? 'selected' : '',
                    l.consensus_status === 'pending_consensus' ? 'pending' : '',
                    l.consensus_status === 'disputed' ? 'disputed' : '',
                    vItem ? (vItem.is_valid ? 'wave-ok' : 'wave-bad') : '',
                    tItem && tItem.status !== 'intact' ? 'wave-bad' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <React.Fragment key={l.id}>
                      {idx > 0 && <div className="dna-connector" />}
                      <button
                        type="button"
                        className={cls}
                        onClick={() => setSelectedBlockIdx(l.step_index)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700 }}>
                          <span className="mono">#{l.step_index}</span>
                          <span>
                            {l.consensus_status === 'pending_consensus'
                              ? '2/3'
                              : l.consensus_status === 'disputed'
                                ? '✕'
                                : '3/3'}
                          </span>
                        </div>
                        <div className="mono" style={{ fontSize: 10, color: 'var(--ink-muted)', marginTop: 4 }}>
                          {l.crypto?.link_hash?.slice(0, 8)}…
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--ink-muted)', marginTop: 2 }}>
                          {l.consensus_status === 'pending_consensus'
                            ? 'Ждёт подписи'
                            : l.consensus_status === 'disputed'
                              ? 'Отклонён'
                              : 'Запечатан'}
                        </div>
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              {verifyReport && (
                <div style={{ fontSize: 12, color: verifyReport.all_valid ? 'var(--sage)' : 'var(--coral)', marginTop: 6 }}>
                  {verifyReport.all_valid ? 'Целостность подтверждена' : 'Найдено расхождение'} · Проверено: {verifyReport.links_checked} · Финализировано: {verifyReport.finalized_count} · Ожидают: {verifyReport.pending_count}
                </div>
              )}

              {tamperReport && (
                <div style={{ fontSize: 12, color: 'var(--coral)', marginTop: 6 }}>
                  Подмена звена #{tamperReport.tampered_step} каскадно разрушила блоков: {tamperReport.broken_blocks_count}
                </div>
              )}
            </div>

            {selectedBlock && (
              <div className="card">
                <h3 className="card-title" style={{ marginBottom: 8 }}>
                  Анатомия блока #{selectedBlock.step_index} ({selectedBlock.mask_label})
                </h3>
                <table className="kv-table">
                  <tbody>
                    <tr>
                      <th style={{ width: 130 }}>PrevHash</th>
                      <td className="mono" style={{ wordBreak: 'break-all' }}>{selectedBlock.crypto?.prev_hash?.slice(0, 28)}…</td>
                    </tr>
                    <tr>
                      <th>ContentCommit</th>
                      <td className="mono" style={{ wordBreak: 'break-all' }}>{selectedBlock.crypto?.content_commit?.slice(0, 28)}…</td>
                    </tr>
                    <tr>
                      <th>ParallelHash</th>
                      <td className="mono" style={{ wordBreak: 'break-all' }}>{selectedBlock.crypto?.parallel_hash?.slice(0, 28)}…</td>
                    </tr>
                    <tr>
                      <th>ConsensusRoot</th>
                      <td className="mono" style={{ wordBreak: 'break-all' }}>
                        {selectedBlock.consensus_root ? `${selectedBlock.consensus_root.slice(0, 28)}…` : 'ожидает 3-ю сторону'}
                      </td>
                    </tr>
                    <tr>
                      <th>LinkHash</th>
                      <td className="mono" style={{ wordBreak: 'break-all' }}>{selectedBlock.crypto?.link_hash?.slice(0, 28)}…</td>
                    </tr>
                  </tbody>
                </table>

                <div style={{ fontSize: 12, fontWeight: 700, margin: '12px 0 6px' }}>
                  Подписи 3 сторон консенсуса
                </div>
                <table className="kv-table">
                  <thead>
                    <tr>
                      <th>Сторона</th>
                      <th>Хэш</th>
                      <th>Вердикт</th>
                      <th>Ed25519</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedBlock.consensus_attestations || []).map((a) => (
                      <tr key={a.side_role}>
                        <td>{a.side_label}</td>
                        <td className="mono">{a.signer_ephemeral?.slice(0, 8)}…</td>
                        <td style={{ color: a.verdict === 'approve' ? 'var(--sage)' : 'var(--coral)' }}>
                          {a.verdict === 'approve' ? 'Одобрен' : 'Оспорен'}
                        </td>
                        <td className="mono">{a.signature_hex?.slice(0, 10)}…</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {selectedBlock.crypto?.routing_audit?.next_conductor_xor?.candidates_table?.length > 0 && (
                  <>
                    <div style={{ fontSize: 12, fontWeight: 700, margin: '12px 0 6px' }}>
                      Маршрутизация XOR (следующий проводник)
                    </div>
                    <table className="kv-table">
                      <thead>
                        <tr>
                          <th>Кандидат</th>
                          <th>Срез</th>
                          <th>XOR</th>
                          <th>Выбор</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedBlock.crypto.routing_audit.next_conductor_xor.candidates_table.map((c, i) => (
                          <tr key={i}>
                            <td className="mono">{c.ephemeral_short}</td>
                            <td className="mono">{c.candidate_slice}</td>
                            <td className="mono">{c.xor_distance}</td>
                            <td>{c.selected ? '✓' : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}

                {selectedBlock.consensus_status === 'finalized' && selectedBlock.crypto?.link_hash && (
                  <BlockArtifactCard
                    linkHash={selectedBlock.crypto.link_hash}
                    title={chain.title}
                    stepIndex={selectedBlock.step_index}
                    subtitle={chain.story_format_label}
                    theme={theme}
                  />
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
