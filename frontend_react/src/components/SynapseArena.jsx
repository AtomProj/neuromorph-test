import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Eye,
  Flag,
  Megaphone,
  RotateCcw,
  ScanEye,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  LITMUS_QUESTIONS,
  ROLE_ABILITIES,
  computeArenaTransform,
  createArenaState,
  findChamberName,
  getInspectResponse,
  renderArena,
  stepArena,
  triggerRoleAbility,
} from '../arena/arenaEngine.js';

function WiresMiniGame({ missionChain, onDone, onClose }) {
  const pairs = [
    { id: 'mint', label: 'Закон цепи', color: '#3fd8bd' },
    { id: 'amber', label: 'Ритм', color: '#f0b357' },
    { id: 'coral', label: 'Память', color: '#ee6f63' },
  ];
  const [rightOrder] = useState(() => [pairs[2], pairs[0], pairs[1]]);
  const [selectedLeft, setSelectedLeft] = useState(null);
  const [connected, setConnected] = useState({});

  const pickRight = (rId) => {
    if (!selectedLeft || connected[selectedLeft]) return;
    if (selectedLeft === rId) {
      const next = { ...connected, [selectedLeft]: true };
      setConnected(next);
      setSelectedLeft(null);
      if (Object.keys(next).length === pairs.length) {
        setTimeout(() => onDone(), 240);
      }
    } else {
      setSelectedLeft(null);
    }
  };

  return (
    <div>
      <p style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 0 }}>
        Соедините 3 парных аксона, удерживая смысл защищаемого узла:
      </p>
      {missionChain?.law && (
        <div className="link-note" style={{ marginBottom: 10 }}>
          Закон узла «{missionChain.title}»: {missionChain.law}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 64px 1fr', alignItems: 'center', gap: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {pairs.map((p) => (
            <button
              key={p.id}
              type="button"
              className="btn"
              style={{
                justifyContent: 'space-between',
                borderColor: connected[p.id] ? p.color : selectedLeft === p.id ? 'var(--ink)' : 'var(--border)',
                opacity: connected[p.id] ? 0.65 : 1,
              }}
              onClick={() => !connected[p.id] && setSelectedLeft(p.id)}
            >
              <span>{p.label}</span>
              <span style={{ width: 12, height: 12, borderRadius: '50%', background: p.color }} />
            </button>
          ))}
        </div>

        <svg viewBox="0 0 64 130" style={{ width: '100%', height: 130 }}>
          {pairs.map((p, li) => {
            if (!connected[p.id]) return null;
            const ri = rightOrder.findIndex((r) => r.id === p.id);
            const ly = 20 + li * 45;
            const ry = 20 + ri * 45;
            return (
              <path
                key={p.id}
                d={`M 0 ${ly} C 28 ${ly}, 36 ${ry}, 64 ${ry}`}
                fill="none"
                stroke={p.color}
                strokeWidth="4"
                strokeLinecap="round"
              />
            );
          })}
        </svg>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {rightOrder.map((r) => (
            <button
              key={r.id}
              type="button"
              className="btn"
              style={{
                justifyContent: 'space-between',
                borderColor: connected[r.id] ? r.color : 'var(--border)',
                opacity: connected[r.id] ? 0.65 : 1,
              }}
              onClick={() => pickRight(r.id)}
            >
              <span style={{ width: 12, height: 12, borderRadius: '50%', background: r.color }} />
              <span>{r.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
        <button type="button" className="btn btn-sm" onClick={onClose}>Закрыть</button>
      </div>
    </div>
  );
}

function ConsensusMiniGame({ missionChain, onDone, onClose }) {
  const [error, setError] = useState('');
  const lawHint = missionChain?.law ? missionChain.law.slice(0, 72) : 'честный шаг важнее шаблона';
  const cards = [
    {
      id: 'a',
      label: 'Блок A',
      sides: 'Резонатор ✓ · Аудитор ✓',
      note: 'Только 2 подписи, ConsensusRoot пуст — живой свидетель ещё не подтвердил Закон.',
      ok: false,
    },
    {
      id: 'b',
      label: 'Блок B',
      sides: 'Резонатор ✓ · Аудитор ✓ · Живой Свидетель ✓',
      note: `Полный кворум 3/3, Ed25519 совпадают и соблюдён закон: «${lawHint}».`,
      ok: true,
    },
    {
      id: 'c',
      label: 'Блок C',
      sides: 'Резонатор ✓ · Аудитор ✕ · Свидетель ✓',
      note: 'Аудитор зафиксировал подмену PrevHash и попытку обойти Закон цепи.',
      ok: false,
    },
  ];
  return (
    <div>
      <p style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 0 }}>
        Выберите единственный блок, который готов к честной фиксации в NeuroChain:
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {cards.map((c) => (
          <button
            key={c.id}
            type="button"
            className="entry-option"
            style={{ marginTop: 0, flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
            onClick={() => (c.ok ? onDone() : setError('Этот блок не прошёл консенсус 3/3 — проверьте подписи и Закон.'))}
          >
            <strong>{c.label}: {c.sides}</strong>
            <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{c.note}</span>
          </button>
        ))}
      </div>
      {error && <div style={{ color: 'var(--coral)', fontSize: 12, marginTop: 8 }}>{error}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
        <button type="button" className="btn btn-sm" onClick={onClose}>Закрыть</button>
      </div>
    </div>
  );
}

function BreathMiniGame({ onDone, onClose }) {
  const [scale, setScale] = useState(0.55);
  const [hits, setHits] = useState(0);

  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now) => {
      const s = 0.65 + Math.sin((now - t0) * 0.0032) * 0.55;
      setScale(s);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const hit = () => {
    if (Math.abs(scale - 1.0) <= 0.24) {
      const next = hits + 1;
      setHits(next);
      if (next >= 2) onDone();
    }
  };

  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 0 }}>
        Поймайте момент дыхания: нажмите «Вдох», когда янтарное кольцо совпадёт с пунктирным кругом ({hits}/2).
      </p>
      <div className="breath-stage">
        <div className="breath-target">
          <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Здесь</span>
        </div>
        <div className="breath-ring" style={{ transform: `scale(${scale})` }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
        <button type="button" className="btn btn-primary" onClick={hit}>Вдох ({hits}/2)</button>
        <button type="button" className="btn" onClick={onClose}>Закрыть</button>
      </div>
    </div>
  );
}

function GlitchMiniGame({ onDone, onClose }) {
  const [shards, setShards] = useState([
    { id: 1, x: 18, y: 34, label: 'Ложный факт' },
    { id: 2, x: 56, y: 112, label: 'Разлад' },
    { id: 3, x: 64, y: 26, label: 'Подмена Закона' },
  ]);

  const remove = (id) => {
    const next = shards.filter((s) => s.id !== id);
    setShards(next);
    if (next.length === 0) onDone();
  };

  return (
    <div>
      <p style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 0 }}>
        Уберите все 3 осколка галлюцинации, чтобы рассеять туман:
      </p>
      <div className="glitch-field">
        {shards.map((s) => (
          <button
            key={s.id}
            type="button"
            className="glitch-shard"
            style={{ left: `${s.x}%`, top: `${s.y}px` }}
            onClick={() => remove(s.id)}
          >
            ✕ {s.label}
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-sm" onClick={onClose}>Закрыть</button>
      </div>
    </div>
  );
}

const WITNESS_KIND_LABEL = {
  sighting: 'Замечен',
  scan: 'Опрошен',
  sabotage: 'Возле сбоя',
  intuition: 'Интуиция',
  contradiction: 'Ложь в алиби',
};

export default function SynapseArena({
  theme,
  bioStyle = 'biolum',
  world,
  activeChain,
  onCompleteArena,
  onJumpToChain,
  onToast,
}) {
  const chains = world?.chains || [];
  const playerRole = world?.player?.active_role || 'fantasist';
  const roleAbility = ROLE_ABILITIES[playerRole] || ROLE_ABILITIES.fantasist;

  const [missionChainId, setMissionChainId] = useState(
    () => activeChain?.id || chains[0]?.id || null
  );

  useEffect(() => {
    if (activeChain?.id) {
      setMissionChainId(activeChain.id);
    } else if (!missionChainId && chains[0]?.id) {
      setMissionChainId(chains[0].id);
    }
  }, [activeChain?.id, chains, missionChainId]);

  const missionChain = useMemo(() => {
    if (!missionChainId) return activeChain || chains[0] || null;
    return chains.find((c) => c.id === missionChainId) || activeChain || chains[0] || null;
  }, [chains, missionChainId, activeChain]);

  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const stateRef = useRef(createArenaState(missionChain, playerRole));
  const themeRef = useRef(theme);
  const bioRef = useRef(bioStyle);
  const modalOpenRef = useRef(false);
  const reportedRef = useRef(false);

  const [hud, setHud] = useState({
    coherence: 100,
    tasksDone: 0,
    totalTasks: 5,
    saboteursCaught: 0,
    sabotageActive: false,
    nearTerminal: null,
    nearNpc: null,
    room: 'Ядро Памяти',
    finished: false,
    won: false,
    abilityCooldown: 0,
    abilityActiveTimer: 0,
    evidenceCount: 0,
  });
  const [activeTask, setActiveTask] = useState(null);
  const [councilOpen, setCouncilOpen] = useState(false);
  const [councilTick, setCouncilTick] = useState(0);
  const [litmusId, setLitmusId] = useState(null);
  const [councilNote, setCouncilNote] = useState('');
  const [arenaReward, setArenaReward] = useState(null);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    bioRef.current = bioStyle;
  }, [bioStyle]);

  useEffect(() => {
    stateRef.current.playerRole = playerRole;
  }, [playerRole]);

  useEffect(() => {
    if (missionChain) {
      stateRef.current.missionChain = {
        id: missionChain.id,
        title: missionChain.title,
        law: missionChain.primary_law || 'Честный шаг сильнее красивого шаблона.',
        sphereLabel: missionChain.sphere_label || 'Истории',
      };
    }
  }, [missionChain]);

  useEffect(() => {
    modalOpenRef.current = Boolean(activeTask || councilOpen);
  }, [activeTask, councilOpen]);

  const openTask = () => {
    const s = stateRef.current;
    if (!s.nearestTerminalId) return;
    const term = s.terminals.find((t) => t.id === s.nearestTerminalId);
    if (term) setActiveTask(term);
  };

  const inspectNearby = () => {
    const s = stateRef.current;
    if (!s.nearestNpcId) return;
    const npc = s.npcs.find((n) => n.id === s.nearestNpcId);
    if (npc) {
      const reply = getInspectResponse(npc, s);
      onToast(`${npc.label}: «${reply}»`, 'info');
    }
  };

  const useAbility = () => {
    const res = triggerRoleAbility(stateRef.current);
    onToast(res.message, res.ok ? 'success' : 'info');
    setCouncilTick((t) => t + 1);
  };

  const restartArena = (nextChain = missionChain) => {
    stateRef.current = createArenaState(nextChain, playerRole);
    reportedRef.current = false;
    setActiveTask(null);
    setCouncilOpen(false);
    setLitmusId(null);
    setCouncilNote('');
    setArenaReward(null);
  };

  // Safe Canvas 2D Loop + ResizeObserver (NEVER sets canvas.style.width/height!)
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;
    let w = 800;
    let h = 500;

    const resize = () => {
      const cw = Math.floor(wrap.clientWidth);
      const ch = Math.floor(wrap.clientHeight);
      if (cw <= 0 || ch <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.round(cw * dpr);
      const th = Math.round(ch * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      w = cw;
      h = ch;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const ro = new ResizeObserver(() => resize());
    ro.observe(wrap);
    resize();

    const onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      stateRef.current.keys.add(e.code);
      if (!modalOpenRef.current && e.code === 'Space') openTask();
      if (!modalOpenRef.current && e.code === 'KeyE') inspectNearby();
      if (!modalOpenRef.current && e.code === 'KeyQ') useAbility();
    };
    const onKeyUp = (e) => {
      stateRef.current.keys.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const tick = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const s = stateRef.current;
      stepArena(s, dt, modalOpenRef.current);
      renderArena(ctx, w, h, s, themeRef.current, bioRef.current);

      hudTimer += dt;
      if (hudTimer >= 0.14) {
        hudTimer = 0;
        const nearT = s.terminals.find((t) => t.id === s.nearestTerminalId) || null;
        const nearN = s.npcs.find((n) => n.id === s.nearestNpcId) || null;
        setHud({
          coherence: s.coherence,
          tasksDone: s.tasksDone,
          totalTasks: s.totalTasks,
          saboteursCaught: s.saboteursCaught,
          sabotageActive: s.sabotageActive,
          nearTerminal: nearT ? nearT.label : null,
          nearNpc: nearN ? nearN.label : null,
          room: findChamberName(s.player.x, s.player.y),
          finished: s.finished,
          won: s.won,
          abilityCooldown: Math.ceil(s.abilityCooldown),
          abilityActiveTimer: Math.ceil(s.abilityActiveTimer),
          evidenceCount: s.evidenceCount,
        });
        if (s.finished && !reportedRef.current) {
          reportedRef.current = true;
          onCompleteArena({
            won: s.won,
            tasks_done: s.tasksDone,
            saboteurs_caught: s.saboteursCaught,
            coherence_left: s.coherence,
            chain_id: s.missionChain?.id || null,
            evidence_collected: s.evidenceCount,
          }).then((res) => {
            if (res) setArenaReward(res);
          });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const onCanvasClick = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const s = stateRef.current;
    const { zoom, camX, camY, originX, originY } = computeArenaTransform(rect.width, rect.height, s);
    const wx = (e.clientX - rect.left - originX) / zoom + camX;
    const wy = (e.clientY - rect.top - originY) / zoom + camY;
    s.player.targetX = wx;
    s.player.targetY = wy;
    s.player.rippleTimer = 1;
  };

  const finishTask = () => {
    const s = stateRef.current;
    if (!activeTask) return;
    const term = s.terminals.find((t) => t.id === activeTask.id);
    if (term) {
      if (term.sabotageOnly) {
        s.sabotageActive = false;
        s.sabotageCooldown = 22;
        s.coherence = Math.min(100, s.coherence + 12);
        s.evidenceCount += 1;
        onToast('Туман галлюцинации рассеян! (+12% Целостности, +1 улика)', 'success');
      } else if (!term.done) {
        term.done = true;
        s.tasksDone += 1;
        onToast(`Терминал «${term.label}» откалиброван!`, 'success');
        if (s.tasksDone >= s.totalTasks) {
          s.finished = true;
          s.won = true;
        }
      }
    }
    setActiveTask(null);
  };

  const toggleSuspectTag = (npcId) => {
    const npc = stateRef.current.npcs.find((n) => n.id === npcId);
    if (!npc || npc.ejected) return;
    npc.suspectTag = npc.suspectTag === 'suspect' ? 'clear' : npc.suspectTag === 'clear' ? 'none' : 'suspect';
    setCouncilTick((t) => t + 1);
  };

  const voteOut = (npcId) => {
    const s = stateRef.current;
    const npc = s.npcs.find((n) => n.id === npcId);
    if (!npc || npc.ejected) return;
    npc.ejected = true;
    if (npc.role === 'saboteur') {
      s.saboteursCaught += 1;
      s.evidenceCount += 1;
      setCouncilNote(`Доказано! ${npc.label} был ИИ-Саботажником (${s.saboteursCaught}/2 обезврежено).`);
      if (s.saboteursCaught >= 2) {
        s.finished = true;
        s.won = true;
        setCouncilOpen(false);
      }
    } else if (npc.role === 'human') {
      s.coherence = Math.max(0, s.coherence - 18);
      setCouncilNote(`Ошибка: ${npc.label} был живым союзником! (−18% Целостности)`);
      if (s.coherence <= 0) {
        s.finished = true;
        s.won = false;
        setCouncilOpen(false);
      }
    } else {
      s.coherence = Math.max(0, s.coherence - 10);
      setCouncilNote(`${npc.label} оказался нейтральным ИИ. (−10% Целостности)`);
    }
    setCouncilTick((t) => t + 1);
  };

  const dynamicLitmus = useMemo(() => {
    const base = [...LITMUS_QUESTIONS];
    if (stateRef.current.missionChain?.law) {
      const shortLaw = stateRef.current.missionChain.law.slice(0, 58);
      base.push({
        id: 'mission_law',
        label: `Как применить закон узла: «${shortLaw}…»?`,
        answers: {
          human: 'Не пытаться обойти правило хитростью — лучше честно признать, где оно давит на тебя.',
          ai: 'Закон следует формализовать как строгое ограничение оптимизации целевой функции.',
          saboteur: 'Этот закон устарел — давайте просто перепишем звено так, чтобы убрать неудобное ограничение.',
        },
      });
    }
    return base;
  }, [missionChain?.id]);

  const activeLitmus = dynamicLitmus.find((q) => q.id === litmusId);
  const awakeningPct = Math.round((hud.tasksDone / hud.totalTasks) * 100);
  const witnessEntries = stateRef.current.witnessLog || [];

  return (
    <main className="arena-root" aria-label="Синапс-Арена">
      <div className="arena-hud">
        <div className="arena-hud-group">
          <div className="hud-meter">
            <Sparkles size={14} style={{ color: 'var(--primary)' }} />
            <span>Пробуждение</span>
            <div className="hud-track">
              <div className="hud-fill primary" style={{ width: `${awakeningPct}%` }} />
            </div>
            <span className="mono">{hud.tasksDone}/{hud.totalTasks}</span>
          </div>
          <div className="hud-meter">
            <ShieldCheck size={14} style={{ color: hud.coherence < 40 ? 'var(--coral)' : 'var(--amber)' }} />
            <span>Целостность</span>
            <div className="hud-track">
              <div className={`hud-fill ${hud.coherence < 40 ? 'coral' : 'amber'}`} style={{ width: `${Math.round(hud.coherence)}%` }} />
            </div>
            <span className="mono">{Math.round(hud.coherence)}%</span>
          </div>
          <span className="status-badge status-active" title="Собранные логические улики усиливают награду">
            <Eye size={11} />
            Улик: {hud.evidenceCount}
          </span>
        </div>

        <div className="arena-hud-group" style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
          {chains.length > 0 && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Compass size={13} style={{ color: 'var(--primary)' }} />
              <select
                id="arena-chain-select"
                className="select-sm"
                style={{ maxWidth: 210 }}
                value={missionChain?.id || ''}
                onChange={(e) => {
                  const next = chains.find((c) => c.id === e.target.value) || null;
                  setMissionChainId(e.target.value);
                  restartArena(next);
                }}
                title="Узел Графа, который вы защищаете и усиливаете победой"
              >
                {chains.map((c) => (
                  <option key={c.id} value={c.id}>
                    Узел: {c.title.slice(0, 32)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <span>Сектор: <strong>{hud.room}</strong></span>
          <span>Саботажников: <strong className="mono">{hud.saboteursCaught}/2</strong></span>
          <button type="button" className="btn btn-sm" onClick={() => restartArena(missionChain)}>
            <RotateCcw size={13} />
            <span>Новая партия</span>
          </button>
        </div>
      </div>

      <div ref={wrapRef} className="arena-canvas-wrap">
        <canvas ref={canvasRef} onClick={onCanvasClick} />

        <div className="arena-toast">
          WASD / клик — движение · <span className="mono">Space</span> — терминал · <span className="mono">E</span> — алиби · <span className="mono">Q</span> — {roleAbility.name}
        </div>

        {hud.sabotageActive && (
          <div className="arena-sabotage-banner">
            <AlertTriangle size={16} />
            <span>Туман Галлюцинации! Очистите Ядро Памяти или включите «Щит Закона»</span>
          </div>
        )}

        <div className="arena-actions-bar">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!hud.nearTerminal}
            onClick={openTask}
          >
            <Wrench size={13} />
            <span>{hud.nearTerminal ? `Калибровать: ${hud.nearTerminal}` : 'Калибровать (Space)'}</span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!hud.nearNpc}
            onClick={inspectNearby}
          >
            <ScanEye size={13} />
            <span>{hud.nearNpc ? `Алиби: ${hud.nearNpc}` : 'Алиби (E)'}</span>
          </button>
          <button
            id="arena-ability-btn"
            type="button"
            className={`btn btn-sm arena-ability-btn ${hud.abilityActiveTimer > 0 ? 'active' : ''}`}
            disabled={hud.abilityCooldown > 0}
            onClick={useAbility}
            title={roleAbility.summary}
          >
            <Zap size={13} style={{ color: 'var(--primary)' }} />
            <span>
              {hud.abilityActiveTimer > 0
                ? `${roleAbility.name} (${hud.abilityActiveTimer}с)`
                : hud.abilityCooldown > 0
                  ? `${roleAbility.name} · ${hud.abilityCooldown}с`
                  : `${roleAbility.name} (Q)`}
            </span>
          </button>
          <button
            id="arena-council-btn"
            type="button"
            className="btn btn-amber btn-sm"
            onClick={() => {
              setCouncilOpen(true);
              setCouncilNote('');
              setCouncilTick((t) => t + 1);
            }}
          >
            <Megaphone size={13} />
            <span>Совет Консенсуса</span>
          </button>
        </div>

        {hud.finished && (
          <div className="overlay-backdrop" style={{ position: 'absolute', borderRadius: 16 }}>
            <div className="modal-panel" style={{ maxWidth: 440, textAlign: 'center' }}>
              <h2 className="modal-title" style={{ color: hud.won ? 'var(--sage)' : 'var(--coral)' }}>
                {hud.won ? 'Нейросеть пробуждена!' : 'Туман погасил связь'}
              </h2>
              <p style={{ color: 'var(--ink-soft)', fontSize: 13 }}>
                Терминалов: {hud.tasksDone}/{hud.totalTasks} · Саботажников: {hud.saboteursCaught}/2 · Улик: {hud.evidenceCount}
              </p>
              {arenaReward?.message && (
                <div className="card" style={{ marginBottom: 14, fontSize: 12.5, fontWeight: 600 }}>
                  {arenaReward.message}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" onClick={() => restartArena(missionChain)}>
                  <RotateCcw size={14} />
                  <span>Сыграть ещё</span>
                </button>
                {hud.won && missionChain && onJumpToChain && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onJumpToChain(missionChain.id)}
                  >
                    <Compass size={14} />
                    <span>К узлу на Графе</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {activeTask && (
        <div className="overlay-backdrop" onClick={() => setActiveTask(null)} role="presentation">
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={activeTask.label}>
            <div className="modal-head">
              <h2 className="modal-title">{activeTask.label}</h2>
              <button type="button" className="icon-btn" onClick={() => setActiveTask(null)} aria-label="Закрыть">
                <X size={16} />
              </button>
            </div>
            {activeTask.type === 'wires' && (
              <WiresMiniGame missionChain={stateRef.current.missionChain} onDone={finishTask} onClose={() => setActiveTask(null)} />
            )}
            {activeTask.type === 'consensus' && (
              <ConsensusMiniGame missionChain={stateRef.current.missionChain} onDone={finishTask} onClose={() => setActiveTask(null)} />
            )}
            {activeTask.type === 'breath' && <BreathMiniGame onDone={finishTask} onClose={() => setActiveTask(null)} />}
            {activeTask.type === 'glitch' && <GlitchMiniGame onDone={finishTask} onClose={() => setActiveTask(null)} />}
          </div>
        </div>
      )}

      {councilOpen && (
        <div className="overlay-backdrop" onClick={() => setCouncilOpen(false)} role="presentation">
          <div className="modal-panel" style={{ width: 'min(700px, 96vw)' }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Совет Консенсуса" data-tick={councilTick}>
            <div className="modal-head">
              <div>
                <h2 className="modal-title">Совет Консенсуса</h2>
                {stateRef.current.missionChain && (
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    Защищаем узел «{stateRef.current.missionChain.title}»
                  </div>
                )}
              </div>
              <button type="button" className="icon-btn" onClick={() => setCouncilOpen(false)} aria-label="Закрыть">
                <X size={16} />
              </button>
            </div>

            {/* Настоящий Журнал Улик */}
            <div className="arena-witness-log">
              <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 4, display: 'flex', justifyContent: 'space-between' }}>
                <span>Журнал Улик (сравнивайте с заявленным алиби ниже)</span>
                <span className="mono" style={{ color: 'var(--primary)' }}>Улик: {hud.evidenceCount}</span>
              </div>
              {witnessEntries.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                  Пройдитесь по камерам, опросите организмы (E) или нажмите «{roleAbility.name}» (Q), чтобы собрать факты.
                </div>
              ) : (
                <div className="witness-chips">
                  {witnessEntries.slice(0, 6).map((w) => (
                    <span
                      key={w.id}
                      className={`side-chip ${w.kind === 'contradiction' || w.kind === 'sabotage' ? 'disputed' : ''}`}
                    >
                      <span className="mono">{w.timeSec}с</span> {w.npcLabel} · {WITNESS_KIND_LABEL[w.kind] || w.kind}: {w.chamber}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-soft)', marginBottom: 6 }}>
                Задайте лакмус-вопрос, чтобы проверить человечность и верность Закону цепи:
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {dynamicLitmus.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    className={`filter-pill ${litmusId === q.id ? 'active' : ''}`}
                    onClick={() => setLitmusId(q.id)}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            {councilNote && (
              <div className="card" style={{ padding: '8px 12px', marginBottom: 8, fontSize: 12.5, fontWeight: 600, borderColor: 'var(--amber)' }}>
                {councilNote}
              </div>
            )}

            <div className="council-grid">
              {stateRef.current.npcs.map((n) => (
                <div key={n.id} className={`suspect-card ${n.ejected ? 'ejected' : ''}`}>
                  <div className="suspect-head">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 13 }}>
                      <span className="suspect-swatch" style={{ background: n.color }} />
                      {n.label}
                    </span>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      {n.contradictionFound && !n.ejected && (
                        <span className="status-badge status-disputed" style={{ padding: '1px 6px', fontSize: 10 }}>
                          Ложь в алиби
                        </span>
                      )}
                      {n.suspectTag === 'suspect' && !n.ejected && (
                        <span className="status-badge status-pending" style={{ padding: '1px 6px', fontSize: 10 }}>
                          Под подозрением
                        </span>
                      )}
                      {n.suspectTag === 'clear' && !n.ejected && (
                        <span className="status-badge status-awakened" style={{ padding: '1px 6px', fontSize: 10 }}>
                          Проверен
                        </span>
                      )}
                      {n.ejected && (
                        <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          {n.role === 'saboteur'
                            ? 'ИИ-Саботажник'
                            : n.role === 'human'
                              ? 'Живой Союзник'
                              : 'Нейтральный ИИ'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-soft)' }}>
                    {activeLitmus
                      ? `«${activeLitmus.answers[n.role]}»`
                      : n.alibiNote}
                  </div>
                  {!n.ejected && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginTop: 2 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => toggleSuspectTag(n.id)}
                        title="Пометить для личной логики расследования"
                      >
                        <Flag size={11} />
                        <span>
                          {n.suspectTag === 'suspect'
                            ? 'Снять подозрение'
                            : n.suspectTag === 'clear'
                              ? 'Сбросить метку'
                              : 'Пометить'}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => voteOut(n.id)}
                      >
                        Изолировать
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
