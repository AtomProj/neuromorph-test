import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Compass,
  GitMerge,
  HeartHandshake,
  Lock,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import BlockArtifactCard from './BlockArtifactCard.jsx';

export default function EchoBridge({
  echoState,
  theme = 'dark',
  busy = false,
  onCreateCapsule,
  onRespondCapsule,
  onResolveCapsule,
  onForgeBridge,
  onFutureEcho,
  onJumpToChain,
}) {
  const capsules = echoState?.capsules || [];
  const paradoxPairs = echoState?.paradox_pairs || [];
  const stats = echoState?.stats || {
    total_capsules: 0,
    open_capsules: 0,
    sealed_capsules: 0,
    human_triumphs: 0,
    future_echo_count: 0,
  };

  const [subTab, setSubTab] = useState('capsules'); // 'capsules' | 'paradox'
  const [selectedId, setSelectedId] = useState(null);

  // Create capsule modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDilemma, setNewDilemma] = useState('');
  const [newStep, setNewStep] = useState('');
  const [newSphere, setNewSphere] = useState('aid');

  // Help stranger form
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpContent, setHelpContent] = useState('');
  const [helpAction, setHelpAction] = useState('');

  // Resolve capsule state
  const [chosenRespId, setChosenRespId] = useState('');
  const [suspectedAiIds, setSuspectedAiIds] = useState([]);
  const [commitment, setCommitment] = useState('');

  // Phase 2: Future Echo reflection state
  const [futureReflection, setFutureReflection] = useState('');

  // Paradox Synthesizer state
  const [selectedPairId, setSelectedPairId] = useState(null);
  const [bridgeTitle, setBridgeTitle] = useState('');
  const [bridgeContent, setBridgeContent] = useState('');
  const [bridgeLaw, setBridgeLaw] = useState('');

  useEffect(() => {
    if (!selectedId && capsules.length > 0) {
      setSelectedId(capsules[0].id);
    } else if (selectedId && capsules.length > 0 && !capsules.some((c) => c.id === selectedId)) {
      setSelectedId(capsules[0].id);
    }
  }, [capsules, selectedId]);

  useEffect(() => {
    if (!selectedPairId && paradoxPairs.length > 0) {
      setSelectedPairId(paradoxPairs[0].pair_id);
    }
  }, [paradoxPairs, selectedPairId]);

  const activeCapsule = capsules.find((c) => c.id === selectedId) || capsules[0] || null;
  const activePair = paradoxPairs.find((p) => p.pair_id === selectedPairId) || paradoxPairs[0] || null;

  useEffect(() => {
    setChosenRespId('');
    setSuspectedAiIds([]);
    setCommitment('');
    setFutureReflection('');
    setHelpOpen(false);
  }, [activeCapsule?.id]);

  const toggleSuspectedAi = (rid) => {
    setSuspectedAiIds((prev) =>
      prev.includes(rid) ? prev.filter((id) => id !== rid) : [...prev, rid]
    );
  };

  const submitCreate = async (e) => {
    e.preventDefault();
    if (newTitle.trim().length < 3 || newDilemma.trim().length < 15) return;
    const created = await onCreateCapsule({
      title: newTitle.trim(),
      dilemma_text: newDilemma.trim(),
      desired_real_step: newStep.trim(),
      sphere_id: newSphere,
    });
    if (created?.id) {
      setSelectedId(created.id);
      setCreateOpen(false);
      setNewTitle('');
      setNewDilemma('');
      setNewStep('');
    }
  };

  const submitHelp = async (e) => {
    e.preventDefault();
    if (!activeCapsule || helpContent.trim().length < 12) return;
    const ok = await onRespondCapsule(activeCapsule.id, {
      content: helpContent.trim(),
      real_world_action: helpAction.trim(),
    });
    if (ok) {
      setHelpContent('');
      setHelpAction('');
      setHelpOpen(false);
    }
  };

  const submitResolve = async () => {
    if (!activeCapsule || !chosenRespId) return;
    await onResolveCapsule(activeCapsule.id, {
      chosen_response_id: chosenRespId,
      suspected_ai_ids: suspectedAiIds,
      real_step_commitment: commitment.trim(),
    });
  };

  const applyPairStarter = (pair) => {
    if (!pair) return;
    setBridgeTitle(pair.starter_title || '');
    setBridgeContent(pair.starter_draft || '');
    setBridgeLaw(pair.starter_law || '');
  };

  const submitForgeBridge = async (e) => {
    e.preventDefault();
    if (!activePair || bridgeTitle.trim().length < 3 || bridgeContent.trim().length < 20) return;
    await onForgeBridge({
      chain_a_id: activePair.chain_a.id,
      chain_b_id: activePair.chain_b.id,
      synthesis_title: bridgeTitle.trim(),
      synthesis_content: bridgeContent.trim(),
      real_step_law: bridgeLaw.trim(),
    });
    setBridgeTitle('');
    setBridgeContent('');
    setBridgeLaw('');
  };

  return (
    <main className="echo-root" aria-label="Эхо-Мост: Слепая взаимопомощь и Парадокс-Синтезатор">
      <div className="echo-header-bar">
        <div className="echo-header-left">
          <div className="mode-switch" role="tablist" aria-label="Разделы Эхо-Моста">
            <button
              id="echo-tab-capsules"
              type="button"
              role="tab"
              aria-selected={subTab === 'capsules'}
              className={`mode-btn ${subTab === 'capsules' ? 'active' : ''}`}
              onClick={() => setSubTab('capsules')}
            >
              <HeartHandshake size={14} />
              <span>Слепые Капсулы ({stats.total_capsules})</span>
            </button>
            <button
              id="echo-tab-paradox"
              type="button"
              role="tab"
              aria-selected={subTab === 'paradox'}
              className={`mode-btn ${subTab === 'paradox' ? 'active' : ''}`}
              onClick={() => setSubTab('paradox')}
            >
              <GitMerge size={14} />
              <span>Парадокс-Синтезатор ({paradoxPairs.length})</span>
            </button>
          </div>

          <div className="echo-kpis">
            <span>Открытых: <strong className="mono">{stats.open_capsules}</strong></span>
            <span>Запечатано: <strong className="mono">{stats.sealed_capsules}</strong></span>
            <span>Побед человека: <strong className="mono" style={{ color: 'var(--sage)' }}>{stats.human_triumphs}</strong></span>
          </div>
        </div>

        <button
          id="new-echo-capsule-btn"
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setCreateOpen(true)}
        >
          <Plus size={14} />
          <span>Новая слепая капсула</span>
        </button>
      </div>

      {subTab === 'capsules' ? (
        <div className="echo-grid">
          {/* Левая колонка: Лента слепых капсул */}
          <section className="echo-list-pane" aria-label="Список слепых капсул">
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', padding: '0 2px 6px' }}>
              Анонимная взаимопомощь без имён: вы не знаете, кому помогаете, а ИИ маскируется под советчика.
            </div>
            <div className="echo-list-scroll">
              {capsules.map((c) => {
                const isSel = activeCapsule?.id === c.id;
                const isSealed = c.status === 'sealed';
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`echo-capsule-item ${isSel ? 'active' : ''}`}
                    onClick={() => setSelectedId(c.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <strong style={{ fontSize: 13.5, lineHeight: 1.3 }}>{c.title}</strong>
                      <span className={`status-badge ${isSealed ? 'status-awakened' : 'status-active'}`} style={{ fontSize: 10, padding: '1px 7px' }}>
                        {isSealed ? 'Запечатана' : 'Открыта'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <span>{c.sphere_label}</span>
                      <span>·</span>
                      <span>Откликов: {c.responses?.length ?? 0}</span>
                      <span>·</span>
                      <span className="mono">#{c.author_ephemeral_short}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Правая колонка: Разбор и Вскрытие Эха */}
          <section className="echo-detail-pane" aria-label="Детали слепой капсулы">
            {!activeCapsule ? (
              <div className="card" style={{ color: 'var(--ink-muted)' }}>Выберите слепую капсулу слева или создайте новую.</div>
            ) : (
              <div className="echo-detail-scroll">
                <div className="card">
                  <div className="card-header" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div>
                      <h2 className="chamber-title" style={{ fontSize: 23 }}>{activeCapsule.title}</h2>
                      <div className="chamber-meta" style={{ marginTop: 4 }}>
                        <span>{activeCapsule.sphere_label}</span>
                        <span>·</span>
                        <span className="mono">Автор: #{activeCapsule.author_ephemeral_short}</span>
                        {activeCapsule.is_yours && (
                          <span className="status-badge status-active" style={{ padding: '1px 7px', fontSize: 10 }}>Ваша капсула</span>
                        )}
                      </div>
                    </div>
                    <span className={`status-badge ${activeCapsule.revealed ? 'status-awakened' : 'status-pending'}`}>
                      {activeCapsule.revealed ? (
                        <>
                          <CheckCircle2 size={11} />
                          Запечатана
                        </>
                      ) : (
                        <>
                          <Lock size={11} />
                          Маски закрыты
                        </>
                      )}
                    </span>
                  </div>

                  <p className="link-body" style={{ marginTop: 8 }}>{activeCapsule.dilemma_text}</p>
                  {activeCapsule.desired_real_step && (
                    <div className="link-note">
                      Желаемый шаг в реальности: <strong>{activeCapsule.desired_real_step}</strong>
                    </div>
                  )}

                  {/* 2 привязанных узла из pgvector RAG (Резонанс + Парадокс) */}
                  {activeCapsule.rag_anchor_chains?.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 6 }}>
                        Опорные смыслы из Obsidian-графа (pgvector RAG):
                      </div>
                      <div className="echo-anchor-grid">
                        {activeCapsule.rag_anchor_chains.map((anc) => (
                          <div key={anc.chain_id} className="echo-anchor-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                              <span className={`status-badge ${anc.anchor_kind === 'paradox' ? 'status-voting' : 'status-active'}`} style={{ fontSize: 10, padding: '1px 6px' }}>
                                {anc.anchor_kind === 'paradox' ? 'Парадокс' : 'Резонанс'} · {anc.similarity_pct}%
                              </span>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ height: 24, padding: '0 6px', fontSize: 11 }}
                                onClick={() => onJumpToChain?.(anc.chain_id)}
                              >
                                <Compass size={11} />
                                <span>На граф</span>
                              </button>
                            </div>
                            <div style={{ fontWeight: 600, fontSize: 12.5, marginTop: 4 }}>{anc.title}</div>
                            <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                              Закон: «{anc.law}»
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Слепые отклики */}
                <div className="card">
                  <div className="card-header" style={{ flexWrap: 'wrap' }}>
                    <h3 className="card-title">
                      <Sparkles size={14} style={{ color: 'var(--primary)' }} />
                      <span>Слепые отклики ({activeCapsule.responses?.length ?? 0})</span>
                    </h3>
                    {!activeCapsule.revealed && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setHelpOpen((v) => !v)}
                      >
                        <Send size={12} />
                        <span>{helpOpen ? 'Скрыть форму' : 'Помочь незнакомцу вслепую'}</span>
                      </button>
                    )}
                  </div>

                  {helpOpen && !activeCapsule.revealed && (
                    <form onSubmit={submitHelp} style={{ marginBottom: 12, padding: 10, borderRadius: 10, background: 'var(--bg-elev)', border: '1px solid var(--border)' }}>
                      <div className="field">
                        <label htmlFor="echo-help-content">Ваш живой отклик (без шаблонов и нравоучений, от 12 символов)</label>
                        <textarea
                          id="echo-help-content"
                          className="textarea"
                          required
                          minLength={12}
                          value={helpContent}
                          onChange={(e) => setHelpContent(e.target.value)}
                          placeholder="Поделитесь личным опытом, неочевидным ракурсом или честной деталью…"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="echo-help-action">Один конкретный шаг в реальности</label>
                        <input
                          id="echo-help-action"
                          className="input"
                          value={helpAction}
                          onChange={(e) => setHelpAction(e.target.value)}
                          placeholder="Например: выделить 15 минут сегодня вечером на один честный черновик"
                        />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button type="submit" className="btn btn-primary btn-sm" disabled={busy || helpContent.trim().length < 12}>
                          <ShieldCheck size={13} />
                          <span>Подписать Ed25519 и вложить (+1.5 ⚡)</span>
                        </button>
                      </div>
                    </form>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {(activeCapsule.responses || []).map((r) => {
                      const isChosen = chosenRespId === r.id || r.selected_as_best;
                      const isFlaggedAi = suspectedAiIds.includes(r.id) || r.flagged_as_ai;
                      return (
                        <article
                          key={r.id}
                          className={`echo-response-card ${isChosen ? 'chosen' : ''} ${activeCapsule.revealed && r.is_ai_disguised ? 'is-ai' : ''}`}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 12.5 }}>
                              <span>{r.mask_label}</span>
                              {r.is_you && <span className="status-badge status-active" style={{ padding: '1px 6px', fontSize: 10 }}>Ваш вклад</span>}
                              {activeCapsule.revealed && (
                                <span className={`status-badge ${r.is_ai_disguised ? 'status-disputed' : 'status-awakened'}`} style={{ padding: '1px 7px', fontSize: 10.5 }}>
                                  {r.is_ai_disguised ? <Bot size={11} /> : <CheckCircle2 size={11} />}
                                  {r.ai_trick_label}
                                </span>
                              )}
                            </div>
                            <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                              Ed25519: {r.signature_short}…
                            </span>
                          </div>

                          <p style={{ margin: '7px 0', fontSize: 13.5, lineHeight: 1.5 }}>{r.content}</p>
                          {r.real_world_action && (
                            <div style={{ fontSize: 11.5, color: 'var(--ink-soft)', padding: '5px 8px', borderRadius: 7, background: 'var(--surface-2)' }}>
                              Шаг в реальности: <strong>{r.real_world_action}</strong>
                            </div>
                          )}

                          {activeCapsule.revealed && r.ai_trick_explanation && (
                            <div style={{ fontSize: 11.5, color: 'var(--coral)', marginTop: 7 }}>
                              {r.ai_trick_explanation}
                            </div>
                          )}

                          {!activeCapsule.revealed && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8, paddingTop: 7, borderTop: '1px solid var(--border)' }}>
                              <button
                                type="button"
                                className={`btn btn-sm ${chosenRespId === r.id ? 'btn-primary' : ''}`}
                                onClick={() => setChosenRespId(r.id)}
                              >
                                <CheckCircle2 size={12} />
                                <span>{chosenRespId === r.id ? 'Выбран как живой прорыв' : 'Выбрать как живой прорыв'}</span>
                              </button>
                              <button
                                type="button"
                                className={`btn btn-sm ${isFlaggedAi ? 'btn-danger' : ''}`}
                                onClick={() => toggleSuspectedAi(r.id)}
                              >
                                <Bot size={12} />
                                <span>{isFlaggedAi ? 'Помечен как шаблон ИИ' : 'Подозреваю ИИ'}</span>
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>

                {/* Панель Вскрытия Эха или Артефакт Синтеза */}
                {!activeCapsule.revealed ? (
                  <div className="card" style={{ borderColor: 'var(--primary)' }}>
                    <h3 className="card-title" style={{ marginBottom: 8 }}>
                      <ShieldCheck size={14} style={{ color: 'var(--primary)' }} />
                      <span>Совет Эха — Тест на Живой Отклик</span>
                    </h3>
                    <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginBottom: 8 }}>
                      Выберите выше отклик, который действительно сдвигает задумку с места, и отметьте шаблоны ИИ. После вскрытия масок родится Артефакт Синтеза.
                    </div>
                    <div className="field">
                      <label htmlFor="echo-commitment">Мой реальный шаг (зафиксируется в хэше синтеза)</label>
                      <input
                        id="echo-commitment"
                        className="input"
                        value={commitment}
                        onChange={(e) => setCommitment(e.target.value)}
                        placeholder={activeCapsule.desired_real_step || 'Что сделаю в реальности в ближайшие 24 часа…'}
                      />
                    </div>
                    <button
                      id="echo-resolve-btn"
                      type="button"
                      className="btn btn-primary"
                      disabled={busy || !chosenRespId}
                      onClick={submitResolve}
                    >
                      <Sparkles size={14} />
                      <span>Вскрыть маски и запечатать Эхо</span>
                    </button>
                  </div>
                ) : (
                  <div className="card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                      <h3 className="card-title">
                        {activeCapsule.human_triumph ? 'Живая мысль победила шаблон ИИ!' : 'Урок распознавания шаблона ИИ'}
                      </h3>
                      <span className={`status-badge ${activeCapsule.human_triumph ? 'status-awakened' : 'status-pending'}`}>
                        {activeCapsule.human_triumph ? 'Триумф человечности' : 'Записано в Мета-Наблюдатель'}
                      </span>
                    </div>
                    {activeCapsule.real_step_commitment && (
                      <div className="link-note">
                        Зафиксированный шаг в реальности: <strong>{activeCapsule.real_step_commitment}</strong>
                      </div>
                    )}
                    {activeCapsule.synthesis_hash && (
                      <BlockArtifactCard
                        linkHash={activeCapsule.synthesis_hash}
                        title={activeCapsule.title}
                        stepIndex={0}
                        subtitle="Артефакт Синтеза Эхо-Моста"
                        theme={theme}
                      />
                    )}

                    {/* Фаза 2: Эхо из Будущего — подтверждение реального шага */}
                    <div className="future-echo-box">
                      {activeCapsule.future_echo_done ? (
                        <>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 12.5, color: 'var(--amber)' }}>
                              ✦ Эхо из Будущего доставлено невидимому помощнику
                            </strong>
                            <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                              #{activeCapsule.future_echo_hash?.slice(0, 10)}
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginTop: 4 }}>
                            «{activeCapsule.future_echo_reflection}»
                          </div>
                        </>
                      ) : (
                        <>
                          <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>
                            Эхо из Будущего — реальный шаг сделан?
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginBottom: 8 }}>
                            Когда сделаете шаг в реальности, опишите коротко результат — невидимый помощник получит криптографическую благодарность без раскрытия имён (+3.5 ⚡, +1 Вкус Настоящего).
                          </div>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <input
                              id="future-echo-input"
                              className="input"
                              style={{ flex: '1 1 220px' }}
                              value={futureReflection}
                              onChange={(e) => setFutureReflection(e.target.value)}
                              placeholder="Что реально получилось сделать? (от 8 символов)"
                            />
                            <button
                              id="future-echo-btn"
                              type="button"
                              className="btn btn-amber btn-sm"
                              disabled={busy || futureReflection.trim().length < 8}
                              onClick={async () => {
                                if (!onFutureEcho) return;
                                const ok = await onFutureEcho(activeCapsule.id, futureReflection.trim());
                                if (ok) setFutureReflection('');
                              }}
                            >
                              <Sparkles size={13} />
                              <span>Отправить Эхо</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Вкладка 2: Диалектический Парадокс-Синтезатор */
        <div className="paradox-grid">
          <section className="echo-list-pane" aria-label="Пары творческого натяжения">
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', padding: '0 2px 6px' }}>
              pgvector находит далёкие узлы Графа: примирите два противоречивых Закона и вырастите новый узел-мост!
            </div>
            <div className="echo-list-scroll">
              {paradoxPairs.map((p) => {
                const isSel = activePair?.pair_id === p.pair_id;
                return (
                  <button
                    key={p.pair_id}
                    type="button"
                    className={`echo-capsule-item ${isSel ? 'active' : ''}`}
                    onClick={() => setSelectedPairId(p.pair_id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span className="status-badge status-voting" style={{ fontSize: 10, padding: '1px 7px' }}>
                        Натяжение: {p.tension_pct}%
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {p.chain_a.sphere_label} × {p.chain_b.sphere_label}
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 13, marginTop: 5 }}>
                      {p.chain_a.title.slice(0, 32)} × {p.chain_b.title.slice(0, 32)}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="echo-detail-pane" aria-label="Мастерская диалектического синтеза">
            {!activePair ? (
              <div className="card" style={{ color: 'var(--ink-muted)' }}>Недостаточно цепочек для синтеза пары.</div>
            ) : (
              <div className="echo-detail-scroll">
                <div className="card">
                  <div className="card-header" style={{ flexWrap: 'wrap' }}>
                    <h2 className="chamber-title" style={{ fontSize: 22 }}>Диалектический Синтез двух Законов</h2>
                    <button
                      id="paradox-starter-btn"
                      type="button"
                      className="btn btn-sm"
                      onClick={() => applyPairStarter(activePair)}
                    >
                      <Sparkles size={12} />
                      <span>Заполнить затравку</span>
                    </button>
                  </div>

                  <div className="echo-anchor-grid" style={{ marginTop: 8 }}>
                    <div className="echo-anchor-card">
                      <span className="status-badge status-active" style={{ fontSize: 10, padding: '1px 6px' }}>
                        Закон А · {activePair.chain_a.sphere_label}
                      </span>
                      <div style={{ fontWeight: 700, fontSize: 13, marginTop: 4 }}>{activePair.chain_a.title}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--ink-soft)', marginTop: 3 }}>«{activePair.chain_a.law}»</div>
                    </div>
                    <div className="echo-anchor-card">
                      <span className="status-badge status-voting" style={{ fontSize: 10, padding: '1px 6px' }}>
                        Закон Б · {activePair.chain_b.sphere_label}
                      </span>
                      <div style={{ fontWeight: 700, fontSize: 13, marginTop: 4 }}>{activePair.chain_b.title}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--ink-soft)', marginTop: 3 }}>«{activePair.chain_b.law}»</div>
                    </div>
                  </div>

                  <div className="link-note" style={{ marginTop: 10 }}>
                    {activePair.prompt_question}
                  </div>

                  <form onSubmit={submitForgeBridge} style={{ marginTop: 12 }}>
                    <div className="field">
                      <label htmlFor="paradox-title">Название нового узла-моста</label>
                      <input
                        id="paradox-title"
                        className="input"
                        required
                        minLength={3}
                        value={bridgeTitle}
                        onChange={(e) => setBridgeTitle(e.target.value)}
                        placeholder={activePair.starter_title}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="paradox-content">Идея синтеза (минимум 20 символов)</label>
                      <textarea
                        id="paradox-content"
                        className="textarea"
                        required
                        minLength={20}
                        value={bridgeContent}
                        onChange={(e) => setBridgeContent(e.target.value)}
                        placeholder="Опишите, как два закона усиливают друг друга в живом сюжете или поступке…"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="paradox-law">Объединённый закон синтеза</label>
                      <input
                        id="paradox-law"
                        className="input"
                        value={bridgeLaw}
                        onChange={(e) => setBridgeLaw(e.target.value)}
                        placeholder={activePair.starter_law}
                      />
                    </div>
                    <button
                      id="paradox-forge-btn"
                      type="submit"
                      className="btn btn-primary"
                      disabled={busy || bridgeTitle.trim().length < 3 || bridgeContent.trim().length < 20}
                    >
                      <GitMerge size={14} />
                      <span>Сплавить Мост на Obsidian-графе (+3.0 ⚡)</span>
                      <ArrowRight size={13} />
                    </button>
                  </form>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {createOpen && (
        <div className="overlay-backdrop" onClick={() => setCreateOpen(false)} role="presentation">
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Новая слепая капсула">
            <div className="modal-head">
              <h2 className="modal-title">Запустить слепую капсулу</h2>
              <button type="button" className="icon-btn" onClick={() => setCreateOpen(false)} aria-label="Закрыть">
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 0 }}>
              Ваш запрос выйдет под эфемерным хешем эпохи. pgvector подберёт 2 опорных узла с Графа, а к живым откликам подмешаются 2 скрытых ИИ-трюка.
            </p>
            <form onSubmit={submitCreate}>
              <div className="field">
                <label htmlFor="capsule-title">Суть задумки или тупика</label>
                <input
                  id="capsule-title"
                  className="input"
                  required
                  minLength={3}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Например: Как решиться на первый шаг в своём деле?"
                />
              </div>
              <div className="field">
                <label htmlFor="capsule-sphere">Сфера</label>
                <select
                  id="capsule-sphere"
                  className="input"
                  value={newSphere}
                  onChange={(e) => setNewSphere(e.target.value)}
                >
                  <option value="aid">Взаимопомощь</option>
                  <option value="stories">Истории</option>
                  <option value="music">Музыка и Ритм</option>
                  <option value="logic">Логика и Загадки</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="capsule-dilemma">Что именно мешает или волнует? (от 15 символов)</label>
                <textarea
                  id="capsule-dilemma"
                  className="textarea"
                  required
                  minLength={15}
                  value={newDilemma}
                  onChange={(e) => setNewDilemma(e.target.value)}
                  placeholder="Опишите честно, без глянца — живые детали помогают людям отличить настоящий запрос…"
                />
              </div>
              <div className="field">
                <label htmlFor="capsule-step">Желаемый реальный шаг</label>
                <input
                  id="capsule-step"
                  className="input"
                  value={newStep}
                  onChange={(e) => setNewStep(e.target.value)}
                  placeholder="Например: сделать первый живой прототип за выходные"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                <button type="button" className="btn" onClick={() => setCreateOpen(false)}>Отмена</button>
                <button type="submit" className="btn btn-primary" disabled={busy || newTitle.trim().length < 3 || newDilemma.trim().length < 15}>
                  <HeartHandshake size={14} />
                  <span>Отправить в Эхо-Мост</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
