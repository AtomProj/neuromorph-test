import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import Topbar from './components/Topbar.jsx';
import ObsidianGraph from './components/ObsidianGraph.jsx';
import StoryChamber from './components/StoryChamber.jsx';
import SynapseArena from './components/SynapseArena.jsx';
import EchoBridge from './components/EchoBridge.jsx';
import NeuronDrawer from './components/NeuronDrawer.jsx';
import PresenceModal from './components/PresenceModal.jsx';
import SparkModal from './components/SparkModal.jsx';
import ForgeOverlay from './components/ForgeOverlay.jsx';

const BIO_STYLES = [
  { id: 'biolum', label: 'Биолюминесценция' },
  { id: 'amber', label: 'Солнечный синапс' },
  { id: 'flora', label: 'Живой мох' },
];

export default function App() {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('neuromorph_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [bioStyle, setBioStyle] = useState(() => {
    try {
      const saved = localStorage.getItem('neuromorph_bio');
      return saved === 'amber' || saved === 'flora' ? saved : 'biolum';
    } catch {
      return 'biolum';
    }
  });
  const [mode, setMode] = useState('graph'); // 'graph' | 'arena' | 'echo'
  const [sortBy, setSortBy] = useState('curator');
  const [world, setWorld] = useState(null);
  const [echoState, setEchoState] = useState(null);
  const [selectedChainId, setSelectedChainId] = useState(null);
  const [activeChain, setActiveChain] = useState(null);
  const [loadingChain, setLoadingChain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const [togglingPulse, setTogglingPulse] = useState(false);
  const [pulseWaveSeq, setPulseWaveSeq] = useState(0);
  const [forgeText, setForgeText] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [presenceOpen, setPresenceOpen] = useState(false);
  const [presenceChallenge, setPresenceChallenge] = useState(null);
  const [sparkOpen, setSparkOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [questDismissed, setQuestDismissed] = useState(() => {
    try {
      return localStorage.getItem('neuromorph_quest_hidden') === '1';
    } catch {
      return false;
    }
  });
  const lastTicksRef = useRef(0);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('neuromorph_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-bio', bioStyle);
    try {
      localStorage.setItem('neuromorph_bio', bioStyle);
    } catch {
      // ignore storage errors
    }
  }, [bioStyle]);

  useEffect(() => {
    const awakeningPct = world?.network_stats?.awakening_pct ?? 35;
    const factor = Math.min(1, Math.max(0.15, awakeningPct / 100));
    document.documentElement.style.setProperty('--net-energy-factor', String(factor));
  }, [world?.network_stats?.awakening_pct]);

  useEffect(() => {
    if (typeof world?.background_pulse?.ticks === 'number') {
      lastTicksRef.current = world.background_pulse.ticks;
    }
  }, [world?.background_pulse?.ticks]);

  const addToast = useCallback((text, kind = 'info') => {
    const id = `${Date.now()}_${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const loadChain = useCallback(
    async (chainId) => {
      if (!chainId) return;
      setLoadingChain(true);
      try {
        const detail = await api.getChain(chainId);
        setActiveChain(detail);
        setSelectedChainId(chainId);
      } catch (err) {
        addToast(err.message, 'error');
      } finally {
        setLoadingChain(false);
      }
    },
    [addToast]
  );

  const loadWorld = useCallback(
    async (nextSort = sortBy, preferChainId = null) => {
      try {
        const data = await api.getWorld(nextSort);
        setWorld(data);
        lastTicksRef.current = data.background_pulse?.ticks ?? 0;
        const chains = data.chains || [];
        const pick =
          preferChainId ||
          selectedChainId ||
          chains.find((c) => c.title.includes('Компас'))?.id ||
          chains[0]?.id;
        if (pick) {
          const detail = await api.getChain(pick);
          setActiveChain(detail);
          setSelectedChainId(pick);
        }
      } catch (err) {
        addToast(err.message, 'error');
      }
    },
    [sortBy, selectedChainId, addToast]
  );

  const loadEchoState = useCallback(async () => {
    try {
      const data = await api.getEchoState();
      setEchoState(data);
    } catch (err) {
      addToast(err.message, 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadWorld('curator');
    loadEchoState();
  }, []);

  useEffect(() => {
    if (mode === 'echo') {
      loadEchoState();
    }
  }, [mode, loadEchoState]);

  const refreshWorldAndChain = useCallback(
    async (chainId = selectedChainId) => {
      try {
        const data = await api.getWorld(sortBy);
        setWorld(data);
        if (chainId) {
          const detail = await api.getChain(chainId);
          setActiveChain(detail);
          setSelectedChainId(chainId);
        }
      } catch (err) {
        addToast(err.message, 'error');
      }
    },
    [selectedChainId, sortBy, addToast]
  );

  // Auto-poll world every 18s while background pulse is enabled
  useEffect(() => {
    if (!world?.background_pulse?.enabled) return undefined;
    const timer = window.setInterval(async () => {
      if (document.hidden) return;
      try {
        const data = await api.getWorld(sortBy);
        const nextTicks = data.background_pulse?.ticks ?? 0;
        if (nextTicks > lastTicksRef.current) {
          lastTicksRef.current = nextTicks;
          setPulseWaveSeq((s) => s + 1);
        }
        setWorld(data);
      } catch {
        // silent background poll retry on next tick
      }
    }, 18000);
    return () => window.clearInterval(timer);
  }, [world?.background_pulse?.enabled, sortBy]);

  const handleToggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  const handleCycleBioStyle = () => {
    const idx = BIO_STYLES.findIndex((b) => b.id === bioStyle);
    const next = BIO_STYLES[(idx + 1) % BIO_STYLES.length];
    setBioStyle(next.id);
    addToast(`Стиль нейросети: ${next.label}`, 'info');
  };

  const handleChangeSort = async (nextSort) => {
    setSortBy(nextSort);
    try {
      const data = await api.getWorld(nextSort);
      setWorld(data);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleSelectRole = async (roleId) => {
    try {
      await api.setRole(roleId);
      await refreshWorldAndChain();
      addToast('Активная роль обновлена', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleTogglePulse = async () => {
    if (togglingPulse) return;
    const next = !(world?.background_pulse?.enabled ?? true);
    setTogglingPulse(true);
    try {
      const res = await api.togglePulse(next);
      setWorld((prev) => (prev ? { ...prev, background_pulse: res.background_pulse } : prev));
      addToast(
        next ? 'Фоновый рост нейросети включён' : 'Фоновый рост нейросети на паузе',
        next ? 'success' : 'info'
      );
      if (next) {
        setPulseWaveSeq((s) => s + 1);
        try {
          const pulseRes = await api.triggerPulse();
          if (pulseRes?.message) {
            addToast(pulseRes.message, 'info');
          }
          await refreshWorldAndChain();
        } catch {
          // keep toggle ON even if optional immediate tick fails
        }
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setTogglingPulse(false);
    }
  };

  const handleTriggerPulse = async () => {
    setPulsing(true);
    setPulseWaveSeq((s) => s + 1);
    try {
      const res = await api.triggerPulse();
      addToast(res.message || 'Фоновый такт выполнен', 'info');
      await refreshWorldAndChain();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setPulsing(false);
    }
  };

  const handleOpenPresence = async () => {
    setPresenceOpen(true);
    try {
      const pick = await api.drawPresence();
      setPresenceChallenge(pick);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleRedrawPresence = async () => {
    setBusy(true);
    try {
      const pick = await api.drawPresence();
      setPresenceChallenge(pick);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCompletePresence = async (challengeId, note) => {
    setBusy(true);
    try {
      const res = await api.completePresence(challengeId, note);
      addToast(res.message || 'Момент засчитан!', 'success');
      setPresenceOpen(false);
      await refreshWorldAndChain();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSpark = async (payload) => {
    setSparkOpen(false);
    setForgeText('Сплетаю новую искру и ищу ветвление RAG…');
    try {
      const chain = await api.createSpark(payload);
      setMode('graph');
      await refreshWorldAndChain(chain.id);
      addToast(`Создана связь «${chain.title}»`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setForgeText('');
    }
  };

  const handleJoinChain = async (chainId, answerIndex) => {
    setBusy(true);
    try {
      const res = await api.joinChain(chainId, answerIndex);
      setActiveChain(res.chain);
      addToast(res.message, res.joined ? 'success' : 'error');
      const data = await api.getWorld(sortBy);
      setWorld(data);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitLink = async (chainId, payload) => {
    setForgeText('Подписываю звено и обновляю маршрутизацию…');
    try {
      const updated = await api.submitLink(chainId, payload);
      setActiveChain(updated);
      const data = await api.getWorld(sortBy);
      setWorld(data);
      addToast('Звено добавлено в NeuroChain', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setForgeText('');
    }
  };

  const handleTrustLink = async (chainId, stepIndex) => {
    setBusy(true);
    try {
      const res = await api.trustLink(chainId, stepIndex);
      setActiveChain(res.chain);
      addToast(res.message, 'info');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRepairLink = async (chainId, stepIndex, payload) => {
    setBusy(true);
    try {
      const res = await api.repairLink(chainId, stepIndex, payload);
      setActiveChain(res.chain);
      addToast(res.message, res.hit ? 'success' : 'info');
      const data = await api.getWorld(sortBy);
      setWorld(data);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConsensusAttest = async (chainId, stepIndex, verdict) => {
    setBusy(true);
    try {
      const res = await api.attestConsensus(chainId, stepIndex, verdict);
      setActiveChain(res.chain);
      if (verdict === 'approve') {
        setPulseWaveSeq((s) => s + 1);
        addToast('Блок запечатан 3/3 — создан уникальный артефакт!', 'success');
      } else {
        addToast(res.message, 'info');
      }
      const data = await api.getWorld(sortBy);
      setWorld(data);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAdvanceStep = async (chainId) => {
    setForgeText('Следующий участник сети готовит ход…');
    try {
      const updated = await api.advanceStep(chainId);
      setActiveChain(updated);
      const data = await api.getWorld(sortBy);
      setWorld(data);
      addToast('Сеть добавила новое звено', 'info');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setForgeText('');
    }
  };

  const handleSubmitResonance = async (chainId, payload) => {
    setForgeText('Вскрываю маски и подсчитываю резонанс…');
    try {
      const res = await api.submitResonance(chainId, payload);
      setActiveChain(res.chain);
      addToast(res.verdict_message, res.human_victory ? 'success' : 'info');
      const data = await api.getWorld(sortBy);
      setWorld(data);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setForgeText('');
    }
  };

  const handleBoostChain = async (chainId) => {
    setBusy(true);
    try {
      const res = await api.boostChain(chainId);
      setActiveChain(res.chain);
      addToast(res.message, 'success');
      const data = await api.getWorld(sortBy);
      setWorld(data);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadMinigame = async (chainId) => {
    try {
      return await api.getMinigame(chainId);
    } catch (err) {
      addToast(err.message, 'error');
      return null;
    }
  };

  const handleSolveMinigame = async (chainId, selectedIndex) => {
    setBusy(true);
    try {
      const res = await api.solveMinigame(chainId, selectedIndex);
      if (res.chain) setActiveChain(res.chain);
      addToast(res.message, res.correct ? 'success' : 'info');
      const data = await api.getWorld(sortBy);
      setWorld(data);
      return res;
    } catch (err) {
      addToast(err.message, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyChain = async (chainId) => {
    setBusy(true);
    try {
      return await api.verifyChain(chainId);
    } catch (err) {
      addToast(err.message, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleTamperTest = async (chainId, stepIndex) => {
    setBusy(true);
    try {
      return await api.tamperTest(chainId, stepIndex);
    } catch (err) {
      addToast(err.message, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteArena = async (payload) => {
    try {
      const res = await api.completeArena(payload);
      addToast(res.message, payload.won ? 'success' : 'info');
      await refreshWorldAndChain(payload.chain_id || selectedChainId);
      return res;
    } catch (err) {
      addToast(err.message, 'error');
      return null;
    }
  };

  const handleJumpToChain = async (chainId) => {
    if (!chainId) return;
    setMode('graph');
    await loadChain(chainId);
  };

  const handleCreateEchoCapsule = async (payload) => {
    setBusy(true);
    try {
      const res = await api.createEchoCapsule(payload);
      addToast(res.message || 'Слепая капсула создана', 'success');
      await Promise.all([loadEchoState(), refreshWorldAndChain()]);
      return res.capsule;
    } catch (err) {
      addToast(err.message, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleRespondEchoCapsule = async (capsuleId, payload) => {
    setBusy(true);
    try {
      const res = await api.respondEchoCapsule(capsuleId, payload);
      addToast(res.message || 'Отклик подписан и добавлен', 'success');
      await Promise.all([loadEchoState(), refreshWorldAndChain()]);
      return true;
    } catch (err) {
      addToast(err.message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleResolveEchoCapsule = async (capsuleId, payload) => {
    setBusy(true);
    try {
      const res = await api.resolveEchoCapsule(capsuleId, payload);
      setPulseWaveSeq((s) => s + 1);
      addToast(res.message, res.human_triumph ? 'success' : 'info');
      await Promise.all([loadEchoState(), refreshWorldAndChain()]);
      return res;
    } catch (err) {
      addToast(err.message, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleForgeParadoxBridge = async (payload) => {
    setForgeText('Сплавляю два Закона в новый узел-мост на Obsidian-графе…');
    try {
      const res = await api.forgeParadoxBridge(payload);
      setPulseWaveSeq((s) => s + 1);
      addToast(res.message, 'success');
      setMode('graph');
      await Promise.all([refreshWorldAndChain(res.bridge_chain_id), loadEchoState()]);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setForgeText('');
    }
  };

  const handleFutureEcho = async (capsuleId, reflection) => {
    setBusy(true);
    try {
      const res = await api.futureEchoCapsule(capsuleId, reflection);
      setPulseWaveSeq((s) => s + 1);
      addToast(res.message || 'Эхо из Будущего отправлено!', 'success');
      await Promise.all([loadEchoState(), refreshWorldAndChain()]);
      return true;
    } catch (err) {
      addToast(err.message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleDefendInArena = async (chainId) => {
    if (chainId && chainId !== selectedChainId) {
      await loadChain(chainId);
    }
    setMode('arena');
  };

  const dismissQuest = () => {
    setQuestDismissed(true);
    try {
      localStorage.setItem('neuromorph_quest_hidden', '1');
    } catch {
      // ignore storage errors
    }
  };

  const bioStyleLabel = BIO_STYLES.find((b) => b.id === bioStyle)?.label || 'Биолюминесценция';

  const questBlockDone = Boolean(
    world?.network_stats && (world.network_stats.pending_blocks === 0 || world.network_stats.finalized_blocks >= 10)
  );
  const questArenaDone = Boolean(
    world?.chains?.some((c) => (c.tasks_completed || 0) >= 1)
  );
  const questEchoDone = Boolean((world?.network_stats?.sealed_echo_capsules || 0) >= 1);
  const allQuestsDone = questBlockDone && questArenaDone && questEchoDone;
  const showQuestRibbon = Boolean(world && !questDismissed && !allQuestsDone);

  return (
    <div className="app-shell">
      <Topbar
        mode={mode}
        onChangeMode={setMode}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        bioStyle={bioStyle}
        bioStyleLabel={bioStyleLabel}
        onCycleBioStyle={handleCycleBioStyle}
        world={world}
        onOpenDrawer={() => setDrawerOpen(true)}
        onOpenPresence={handleOpenPresence}
        onOpenSpark={() => setSparkOpen(true)}
      />

      {showQuestRibbon && (
        <div className="quest-ribbon" role="region" aria-label="Живой маршрут новичка">
          <span className="quest-ribbon-label">Маршрут:</span>
          <button
            type="button"
            className={`quest-step ${questBlockDone ? 'done' : ''}`}
            onClick={() => {
              const pendingChain = world?.chains?.find((c) => c.title.includes('Компас')) || world?.chains?.[0];
              setMode('graph');
              if (pendingChain) loadChain(pendingChain.id);
            }}
          >
            {questBlockDone ? '✓' : '1.'} Подпиши блок 3/3
          </button>
          <span className="quest-arrow">→</span>
          <button
            type="button"
            className={`quest-step ${questArenaDone ? 'done' : ''}`}
            onClick={() => setMode('arena')}
          >
            {questArenaDone ? '✓' : '2.'} Защити узел на Арене
          </button>
          <span className="quest-arrow">→</span>
          <button
            type="button"
            className={`quest-step ${questEchoDone ? 'done' : ''}`}
            onClick={() => setMode('echo')}
          >
            {questEchoDone ? '✓' : '3.'} Вскрой капсулу в Эхо-Мосте
          </button>
          <button
            type="button"
            className="quest-close"
            onClick={dismissQuest}
            title="Скрыть подсказку маршрута"
            aria-label="Скрыть маршрут"
          >
            ✕
          </button>
        </div>
      )}

      {mode === 'graph' ? (
        <main className="workspace-grid">
          <ObsidianGraph
            world={world}
            theme={theme}
            bioStyle={bioStyle}
            selectedChainId={selectedChainId}
            onSelectChain={loadChain}
            sortBy={sortBy}
            onChangeSort={handleChangeSort}
            onTogglePulse={handleTogglePulse}
            onTriggerPulse={handleTriggerPulse}
            pulsing={pulsing}
            togglingPulse={togglingPulse}
            pulseWaveSeq={pulseWaveSeq}
            onOpenEcho={() => setMode('echo')}
            onToast={addToast}
          />
          <StoryChamber
            chain={activeChain}
            theme={theme}
            loading={loadingChain}
            busy={busy}
            onSelectChain={loadChain}
            onJoinChain={handleJoinChain}
            onSubmitLink={handleSubmitLink}
            onTrustLink={handleTrustLink}
            onRepairLink={handleRepairLink}
            onConsensusAttest={handleConsensusAttest}
            onAdvanceStep={handleAdvanceStep}
            onSubmitResonance={handleSubmitResonance}
            onBoostChain={handleBoostChain}
            onLoadMinigame={handleLoadMinigame}
            onSolveMinigame={handleSolveMinigame}
            onVerifyChain={handleVerifyChain}
            onTamperTest={handleTamperTest}
            onDefendInArena={handleDefendInArena}
          />
        </main>
      ) : mode === 'arena' ? (
        <SynapseArena
          theme={theme}
          bioStyle={bioStyle}
          world={world}
          activeChain={activeChain}
          onCompleteArena={handleCompleteArena}
          onJumpToChain={handleJumpToChain}
          onToast={addToast}
        />
      ) : (
        <EchoBridge
          echoState={echoState}
          theme={theme}
          busy={busy}
          onCreateCapsule={handleCreateEchoCapsule}
          onRespondCapsule={handleRespondEchoCapsule}
          onResolveCapsule={handleResolveEchoCapsule}
          onForgeBridge={handleForgeParadoxBridge}
          onFutureEcho={handleFutureEcho}
          onJumpToChain={handleJumpToChain}
        />
      )}

      <NeuronDrawer
        open={drawerOpen}
        world={world}
        theme={theme}
        onClose={() => setDrawerOpen(false)}
        onSelectRole={handleSelectRole}
      />

      <PresenceModal
        open={presenceOpen}
        challenge={presenceChallenge}
        onClose={() => setPresenceOpen(false)}
        onRedraw={handleRedrawPresence}
        onComplete={handleCompletePresence}
        busy={busy}
      />

      <SparkModal
        open={sparkOpen}
        world={world}
        onClose={() => setSparkOpen(false)}
        onCreate={handleCreateSpark}
        busy={busy}
      />

      <ForgeOverlay text={forgeText} />

      <div className="toast-container" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-item ${t.kind}`}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
