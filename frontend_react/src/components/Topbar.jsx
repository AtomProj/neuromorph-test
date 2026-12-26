import React from 'react';
import {
  Brain,
  Gamepad2,
  HeartHandshake,
  Moon,
  Network,
  Palette,
  Plus,
  Sparkles,
  Sun,
  Zap,
} from 'lucide-react';

export default function Topbar({
  mode,
  onChangeMode,
  theme,
  onToggleTheme,
  bioStyle,
  bioStyleLabel,
  onCycleBioStyle,
  world,
  onOpenDrawer,
  onOpenPresence,
  onOpenSpark,
}) {
  const player = world?.player;
  const activeRoleLabel =
    world?.human_roles?.find((r) => r.id === player?.active_role)?.label || 'Проводник';

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Brain size={17} strokeWidth={1.9} />
          </div>
          <h1 className="brand-title">NeuroMorph</h1>
          <span className="brand-ver">v0.8</span>
        </div>

        <nav className="mode-switch" aria-label="Режим приложения">
          <button
            id="mode-graph-btn"
            type="button"
            className={`mode-btn ${mode === 'graph' ? 'active' : ''}`}
            onClick={() => onChangeMode('graph')}
          >
            <Network size={14} />
            <span className="mode-label-full">Граф и Связи</span>
            <span className="mode-label-short">Граф</span>
          </button>
          <button
            id="mode-arena-btn"
            type="button"
            className={`mode-btn ${mode === 'arena' ? 'active' : ''}`}
            onClick={() => onChangeMode('arena')}
          >
            <Gamepad2 size={14} />
            <span className="mode-label-full">Синапс-Арена</span>
            <span className="mode-label-short">Арена</span>
          </button>
          <button
            id="mode-echo-btn"
            type="button"
            className={`mode-btn ${mode === 'echo' ? 'active' : ''}`}
            onClick={() => onChangeMode('echo')}
          >
            <HeartHandshake size={14} />
            <span>Эхо-Мост</span>
          </button>
        </nav>
      </div>

      <div className="topbar-right">
        <button
          id="bio-style-btn"
          type="button"
          className="icon-btn bio-btn"
          data-bio-preview={bioStyle || 'biolum'}
          onClick={onCycleBioStyle}
          title={`Стиль нейросети: ${bioStyleLabel || 'Биолюминесценция'} (нажмите для смены)`}
          aria-label={`Сменить стиль нейросети, текущий: ${bioStyleLabel || 'Биолюминесценция'}`}
        >
          <Palette size={15} />
        </button>

        <button
          id="theme-toggle-btn"
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
          aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        <button
          id="profile-chip-btn"
          type="button"
          className="profile-chip"
          onClick={onOpenDrawer}
          title="Профиль нейрона и репутация"
        >
          <span className="profile-dot" />
          <span className="profile-role-text">{activeRoleLabel}</span>
          <span className="chip-sep profile-role-text">·</span>
          <span className="chip-val amber">
            <Zap size={12} />
            {player ? player.impulse_balance.toFixed(1) : '—'}
          </span>
          <span className="chip-sep">·</span>
          <span className="chip-val primary">
            <Sparkles size={12} />
            {player ? Math.round(player.resonance_score) : '—'}
          </span>
        </button>

        <button
          id="presence-btn"
          type="button"
          className="btn"
          onClick={onOpenPresence}
          title="Практика «Вкус Настоящего»"
        >
          <span>Настоящее</span>
        </button>

        <button
          id="new-spark-btn"
          type="button"
          className="btn btn-primary"
          onClick={onOpenSpark}
          title="Зажечь новую искру"
        >
          <Plus size={14} />
          <span>Искра</span>
        </button>
      </div>
    </header>
  );
}
