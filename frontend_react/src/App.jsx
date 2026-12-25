import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import Topbar from './components/Topbar.jsx';
import ObsidianGraph from './components/ObsidianGraph.jsx';
import StoryChamber from './components/StoryChamber.jsx';
import SynapseArena from './components/SynapseArena.jsx';
import NeuronDrawer from './components/NeuronDrawer.jsx';
import PresenceModal from './components/PresenceModal.jsx';
import SparkModal from './components/SparkModal.jsx';
import ForgeOverlay from './components/ForgeOverlay.jsx';

export default function App() {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('neuromorph_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [mode, setMode] = useState('graph'); // 'graph' | 'arena'
  const [sortBy, setSortBy] = useState('curator');
  const [world, setWorld] = useState(null);
  const [selectedChainId, setSelectedChainId] = useState(null);
  const [activeChain, setActiveChain] = useState(null);
  const [loadingChain, setLoadingChain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const [forgeText, setForgeText] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [presenceOpen, setPresenceOpen] = useState(false);
  const [presenceChallenge, setPresenceChallenge] = useState(null);
  const [sparkOpen, setSparkOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('neuromorph_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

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

  useEffect(() => {
    loadWorld('curator');
  }, []);

  const refreshWorldAndChain = async (chainId = selectedChainId) => {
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
  };

  const handleToggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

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
    const next = !(world?.background_pulse?.enabled ?? true);
    try {
      const res = await api.togglePulse(next);
      setWorld((prev) => (prev ? { ...prev, background_pulse: res.background_pulse } : prev));
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleTriggerPulse = async () => {
    setPulsing(true);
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
      addToast(res.message, verdict === 'approve' ? 'success' : 'info');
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
      const data = await api.getWorld(sortBy);
      setWorld(data);
      return res;
    } catch (err) {
      addToast(err.message, 'error');
      return null;
    }
  };

  return (
    <div className="app-shell">
      <Topbar
        mode={mode}
        onChangeMode={setMode}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        world={world}
        onOpenDrawer={() => setDrawerOpen(true)}
        onOpenPresence={handleOpenPresence}
        onOpenSpark={() => setSparkOpen(true)}
      />

      {mode === 'graph' ? (
        <main className="workspace-grid">
          <ObsidianGraph
            world={world}
            theme={theme}
            selectedChainId={selectedChainId}
            onSelectChain={loadChain}
            sortBy={sortBy}
            onChangeSort={handleChangeSort}
            onTogglePulse={handleTogglePulse}
            onTriggerPulse={handleTriggerPulse}
            pulsing={pulsing}
          />
          <StoryChamber
            chain={activeChain}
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
          />
        </main>
      ) : (
        <SynapseArena
          theme={theme}
          onCompleteArena={handleCompleteArena}
          onToast={addToast}
        />
      )}

      <NeuronDrawer
        open={drawerOpen}
        world={world}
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
