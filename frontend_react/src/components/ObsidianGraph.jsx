import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, Minus, Plus, RefreshCw, Search } from 'lucide-react';

function getPalette(theme) {
  if (theme === 'light') {
    return {
      bg: '#ebe5d8',
      dotGrid: 'rgba(23, 42, 45, 0.08)',
      edgeBranch: 'rgba(11, 130, 110, 0.55)',
      edgeRag: 'rgba(188, 112, 13, 0.42)',
      edgeSynapse: 'rgba(36, 125, 74, 0.46)',
      edgeDim: 'rgba(23, 42, 45, 0.08)',
      text: '#172a2d',
      textMuted: '#586e70',
      halo: 'rgba(255, 253, 248, 0.9)',
      active: '#0b826e',
      voting: '#bc700d',
      awakened: '#247d4a',
      dormant: '#7b8a8b',
      selectedRing: '#172a2d',
      pulseDot: '#0b826e',
    };
  }
  return {
    bg: '#051013',
    dotGrid: 'rgba(164, 212, 202, 0.06)',
    edgeBranch: 'rgba(63, 216, 189, 0.52)',
    edgeRag: 'rgba(240, 179, 87, 0.4)',
    edgeSynapse: 'rgba(111, 212, 146, 0.44)',
    edgeDim: 'rgba(164, 212, 202, 0.07)',
    text: '#eef4ef',
    textMuted: '#7f9a94',
    halo: 'rgba(5, 16, 19, 0.85)',
    active: '#3fd8bd',
    voting: '#f0b357',
    awakened: '#6fd492',
    dormant: '#637a76',
    selectedRing: '#eef4ef',
    pulseDot: '#3fd8bd',
  };
}

function shortTitle(title, max = 26) {
  if (!title) return '';
  return title.length > max ? `${title.slice(0, max - 1)}…` : title;
}

export default function ObsidianGraph({
  world,
  theme,
  selectedChainId,
  onSelectChain,
  sortBy,
  onChangeSort,
  onTogglePulse,
  onTriggerPulse,
  pulsing,
}) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const themeRef = useRef(theme);
  const selectedIdRef = useRef(selectedChainId);
  const hoveredIdRef = useRef(null);

  const [search, setSearch] = useState('');
  const [charFilter, setCharFilter] = useState('all');
  const [isolate, setIsolate] = useState(false);
  const [hoveredNode, setHoveredNode] = useState(null);

  // Simulation state kept exclusively in refs for 60fps zero-re-render physics
  const simRef = useRef({
    nodes: [],
    edges: [],
    nodeMap: new Map(),
    camX: 0,
    camY: 0,
    zoom: 1,
    width: 640,
    height: 440,
    dragNodeId: null,
    panning: false,
    lastPtrX: 0,
    lastPtrY: 0,
    moved: false,
    pulsePhase: 0,
  });

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    selectedIdRef.current = selectedChainId;
  }, [selectedChainId]);

  const matchingIds = useMemo(() => {
    if (!world?.chains) return new Set();
    const q = search.trim().toLowerCase();
    const playerId = world.player?.id;
    const set = new Set();
    for (const c of world.chains) {
      const textOk =
        !q ||
        c.title.toLowerCase().includes(q) ||
        (c.story_format_label || '').toLowerCase().includes(q);
      let charOk = true;
      if (charFilter === 'open') {
        charOk = c.status === 'active' && !c.joined_by_player;
      } else if (charFilter === playerId) {
        charOk = Boolean(c.player_participated);
      } else if (charFilter !== 'all') {
        charOk = Boolean(c.revealed && (c.revealed_participant_ids || []).includes(charFilter));
      }
      if (textOk && charOk) set.add(c.id);
    }
    return set;
  }, [world, search, charFilter]);

  const filterStateRef = useRef({ matchingIds, isolate, activeFilter: false });
  useEffect(() => {
    filterStateRef.current = {
      matchingIds,
      isolate,
      activeFilter: search.trim().length > 0 || charFilter !== 'all',
    };
  }, [matchingIds, isolate, search, charFilter]);

  // Sync nodes & edges when world data updates without resetting positions of existing nodes
  useEffect(() => {
    if (!world?.chains) return;
    const sim = simRef.current;
    const oldMap = sim.nodeMap;
    const nextMap = new Map();
    const cx = 0;
    const cy = 0;
    const total = world.chains.length || 1;

    const nodes = world.chains.map((c, idx) => {
      const prev = oldMap.get(c.id);
      const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
      const spread = 130 + (idx % 3) * 45;
      const n = prev
        ? { ...prev, data: c }
        : {
            id: c.id,
            x: cx + Math.cos(angle) * spread,
            y: cy + Math.sin(angle) * spread,
            vx: 0,
            vy: 0,
            data: c,
          };
      // Compute organic radius from total energy
      n.radius = Math.max(12, Math.min(26, 11 + Math.sqrt(Math.max(1, c.total_energy || 10)) * 1.15));
      nextMap.set(c.id, n);
      return n;
    });

    const edges = (world.graph_edges || []).filter(
      (e) => nextMap.has(e.source) && nextMap.has(e.target)
    );
    sim.nodes = nodes;
    sim.edges = edges;
    sim.nodeMap = nextMap;
  }, [world]);

  // Safe ResizeObserver + Canvas 2D Loop (NEVER writes canvas.style.width/height!)
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId = 0;

    const resize = () => {
      const w = Math.floor(wrap.clientWidth);
      const h = Math.floor(wrap.clientHeight);
      if (w <= 0 || h <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      simRef.current.width = w;
      simRef.current.height = h;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const ro = new ResizeObserver(() => resize());
    ro.observe(wrap);
    resize();

    const step = () => {
      const sim = simRef.current;
      const { nodes, edges, nodeMap, width, height } = sim;
      const pal = getPalette(themeRef.current);
      const { matchingIds: matchSet, isolate: iso, activeFilter } = filterStateRef.current;

      sim.pulsePhase = (sim.pulsePhase + 0.008) % 1;

      // Force-directed physics
      const count = nodes.length;
      for (let i = 0; i < count; i++) {
        const a = nodes[i];
        if (a.id === sim.dragNodeId) continue;
        // Soft center pull
        a.vx -= a.x * 0.0014;
        a.vy -= a.y * 0.0014;
        for (let j = i + 1; j < count; j++) {
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy + 0.01;
          const dist = Math.sqrt(distSq);
          const minSep = a.radius + b.radius + 148;
          const repulse = dist < minSep ? 4600 / distSq : 2600 / distSq;
          const fx = (dx / dist) * Math.min(repulse, 5.2);
          const fy = (dy / dist) * Math.min(repulse, 5.2);
          if (a.id !== sim.dragNodeId) {
            a.vx -= fx;
            a.vy -= fy;
          }
          if (b.id !== sim.dragNodeId) {
            b.vx += fx;
            b.vy += fy;
          }
        }
      }

      for (const e of edges) {
        const s = nodeMap.get(e.source);
        const t = nodeMap.get(e.target);
        if (!s || !t) continue;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const ideal = e.kind === 'branch' ? 195 : 225;
        const pull = (dist - ideal) * 0.004;
        const fx = (dx / dist) * pull;
        const fy = (dy / dist) * pull;
        if (s.id !== sim.dragNodeId) {
          s.vx += fx;
          s.vy += fy;
        }
        if (t.id !== sim.dragNodeId) {
          t.vx -= fx;
          t.vy -= fy;
        }
      }

      for (const n of nodes) {
        if (n.id === sim.dragNodeId) continue;
        n.vx *= 0.84;
        n.vy *= 0.84;
        n.x += n.vx;
        n.y += n.vy;
      }

      // Draw frame
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle organic starfield / spore dots (not harsh grid lines)
      ctx.fillStyle = pal.dotGrid;
      const stepDot = 48;
      const offX = ((sim.camX * sim.zoom) % stepDot + stepDot) % stepDot;
      const offY = ((sim.camY * sim.zoom) % stepDot + stepDot) % stepDot;
      for (let gx = offX; gx < width; gx += stepDot) {
        for (let gy = offY; gy < height; gy += stepDot) {
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }
      }

      ctx.save();
      ctx.translate(width / 2 + sim.camX, height / 2 + sim.camY);
      ctx.scale(sim.zoom, sim.zoom);

      const hovId = hoveredIdRef.current;
      const selId = selectedIdRef.current;
      const focusId = hovId || null;

      const neighbors = new Set();
      if (focusId) {
        neighbors.add(focusId);
        for (const e of edges) {
          if (e.source === focusId) neighbors.add(e.target);
          if (e.target === focusId) neighbors.add(e.source);
        }
      }

      const visibleNodes = iso && activeFilter ? matchSet : null;

      // Edges
      for (const e of edges) {
        const s = nodeMap.get(e.source);
        const t = nodeMap.get(e.target);
        if (!s || !t) continue;
        if (visibleNodes && (!visibleNodes.has(s.id) || !visibleNodes.has(t.id))) continue;

        const isFocused = !focusId || (neighbors.has(s.id) && neighbors.has(t.id) && (s.id === focusId || t.id === focusId));
        const passesFilter = !activeFilter || (matchSet.has(s.id) && matchSet.has(t.id));

        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;
        const sx = s.x + ux * (s.radius + 3);
        const sy = s.y + uy * (s.radius + 3);
        const tx = t.x - ux * (t.radius + 6);
        const ty = t.y - uy * (t.radius + 6);

        let stroke = pal.edgeBranch;
        if (e.kind === 'rag') stroke = pal.edgeRag;
        else if (e.kind === 'synapse') stroke = pal.edgeSynapse;
        if (!isFocused || !passesFilter) stroke = pal.edgeDim;

        ctx.beginPath();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = e.kind === 'branch' ? 2 : 1.35;
        if (e.kind === 'rag') ctx.setLineDash([5, 4]);
        else ctx.setLineDash([]);
        ctx.moveTo(sx, sy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);

        if (isFocused && passesFilter) {
          // Arrowhead
          const head = 6.5;
          const angle = Math.atan2(uy, ux);
          ctx.beginPath();
          ctx.fillStyle = stroke;
          ctx.moveTo(tx + ux * 2, ty + uy * 2);
          ctx.lineTo(tx - Math.cos(angle - 0.5) * head, ty - Math.sin(angle - 0.5) * head);
          ctx.lineTo(tx - Math.cos(angle + 0.5) * head, ty - Math.sin(angle + 0.5) * head);
          ctx.closePath();
          ctx.fill();

          // Traveling impulse dot
          const phase = (sim.pulsePhase + (e.kind === 'rag' ? 0.35 : 0)) % 1;
          const px = sx + (tx - sx) * phase;
          const py = sy + (ty - sy) * phase;
          ctx.beginPath();
          ctx.fillStyle = e.kind === 'rag' ? pal.voting : pal.pulseDot;
          ctx.globalAlpha = 0.85;
          ctx.arc(px, py, 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // Nodes
      for (const n of nodes) {
        if (visibleNodes && !visibleNodes.has(n.id)) continue;
        const c = n.data;
        const matches = !activeFilter || matchSet.has(n.id);
        const focused = !focusId || neighbors.has(n.id);
        const isSel = n.id === selId;

        const baseColor =
          c.status === 'awakened'
            ? pal.awakened
            : c.status === 'voting'
              ? pal.voting
              : c.status === 'dormant'
                ? pal.dormant
                : pal.active;

        ctx.globalAlpha = !matches ? 0.16 : !focused ? 0.25 : 1;

        // Soft organic aura for awakened/selected nodes
        if (c.status === 'awakened' || isSel) {
          const grad = ctx.createRadialGradient(n.x, n.y, n.radius * 0.4, n.x, n.y, n.radius + 16);
          grad.addColorStop(0, baseColor);
          grad.addColorStop(1, 'transparent');
          ctx.save();
          ctx.globalAlpha = isSel ? 0.34 : 0.2;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Core circle
        ctx.beginPath();
        ctx.fillStyle = baseColor;
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fill();

        // Inner organic nucleus
        ctx.beginPath();
        ctx.fillStyle = pal.halo;
        ctx.arc(n.x - n.radius * 0.2, n.y - n.radius * 0.2, n.radius * 0.3, 0, Math.PI * 2);
        ctx.fill();

        if (isSel) {
          ctx.beginPath();
          ctx.strokeStyle = pal.selectedRing;
          ctx.lineWidth = 2.4;
          ctx.arc(n.x, n.y, n.radius + 4, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      // Second pass: node labels rendered above all circles so nothing overlaps text
      for (const n of nodes) {
        if (visibleNodes && !visibleNodes.has(n.id)) continue;
        const c = n.data;
        const matches = !activeFilter || matchSet.has(n.id);
        const focused = !focusId || neighbors.has(n.id);
        const isSel = n.id === selId;
        ctx.globalAlpha = !matches ? 0.16 : !focused ? 0.25 : 1;

        const label = shortTitle(c.title, 22);
        ctx.font = `${isSel ? '600' : '500'} 11.5px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const tw = ctx.measureText(label).width;
        const lx = n.x;
        const ly = n.y + n.radius + 7;
        ctx.fillStyle = pal.halo;
        ctx.beginPath();
        ctx.roundRect(lx - tw / 2 - 5, ly - 2, tw + 10, 17, 5);
        ctx.fill();

        ctx.fillStyle = isSel ? pal.text : pal.textMuted;
        ctx.fillText(label, lx, ly);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const toWorld = (clientX, clientY) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const sim = simRef.current;
    return {
      x: (clientX - rect.left - sim.width / 2 - sim.camX) / sim.zoom,
      y: (clientY - rect.top - sim.height / 2 - sim.camY) / sim.zoom,
    };
  };

  const findNodeAt = (wx, wy) => {
    const sim = simRef.current;
    const { matchingIds: matchSet, isolate: iso, activeFilter } = filterStateRef.current;
    for (let i = sim.nodes.length - 1; i >= 0; i--) {
      const n = sim.nodes[i];
      if (iso && activeFilter && !matchSet.has(n.id)) continue;
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy <= (n.radius + 8) * (n.radius + 8)) return n;
    }
    return null;
  };

  const onPointerDown = (e) => {
    const sim = simRef.current;
    const { x, y } = toWorld(e.clientX, e.clientY);
    const hit = findNodeAt(x, y);
    sim.lastPtrX = e.clientX;
    sim.lastPtrY = e.clientY;
    sim.moved = false;
    if (hit) {
      sim.dragNodeId = hit.id;
    } else {
      sim.panning = true;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    const sim = simRef.current;
    const dx = e.clientX - sim.lastPtrX;
    const dy = e.clientY - sim.lastPtrY;
    if (Math.abs(dx) + Math.abs(dy) > 2) sim.moved = true;
    sim.lastPtrX = e.clientX;
    sim.lastPtrY = e.clientY;

    if (sim.dragNodeId) {
      const node = sim.nodeMap.get(sim.dragNodeId);
      if (node) {
        const w = toWorld(e.clientX, e.clientY);
        node.x = w.x;
        node.y = w.y;
        node.vx = 0;
        node.vy = 0;
      }
      return;
    }
    if (sim.panning) {
      sim.camX += dx;
      sim.camY += dy;
      return;
    }
    const { x, y } = toWorld(e.clientX, e.clientY);
    const hit = findNodeAt(x, y);
    hoveredIdRef.current = hit ? hit.id : null;
    setHoveredNode(hit ? hit.data : null);
  };

  const onPointerUp = () => {
    const sim = simRef.current;
    if (sim.dragNodeId && !sim.moved) {
      onSelectChain(sim.dragNodeId);
    }
    sim.dragNodeId = null;
    sim.panning = false;
  };

  const onWheel = (e) => {
    e.preventDefault();
    const sim = simRef.current;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    sim.zoom = Math.max(0.45, Math.min(2.6, sim.zoom * factor));
  };

  const zoomBy = (factor) => {
    simRef.current.zoom = Math.max(0.45, Math.min(2.6, simRef.current.zoom * factor));
  };

  const resetView = () => {
    simRef.current.camX = 0;
    simRef.current.camY = 0;
    simRef.current.zoom = 1;
  };

  const pulse = world?.background_pulse;
  const stats = world?.network_stats;
  const filters = world?.filter_characters || [];

  return (
    <section className="graph-pane" aria-label="Obsidian-граф нейронных связей">
      <div className="graph-toolbar">
        <div className="search-box">
          <Search size={14} />
          <input
            id="graph-search-input"
            className="search-input"
            placeholder="Поиск связей…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          id="graph-sort-select"
          className="select-sm"
          value={sortBy}
          onChange={(e) => onChangeSort(e.target.value)}
          aria-label="Сортировка"
        >
          <option value="curator">По куратору</option>
          <option value="energy">По энергии</option>
          <option value="status">По статусу</option>
        </select>

        <button
          type="button"
          className={`filter-pill ${isolate ? 'active' : ''}`}
          style={{ height: 32, borderRadius: 8 }}
          onClick={() => setIsolate((v) => !v)}
          title="Скрыть несовпадающие узлы"
        >
          Изолировать
        </button>

        <div className="pulse-cluster">
          <button
            type="button"
            className="pulse-toggle"
            onClick={onTogglePulse}
            title="Включить или приостановить фоновый рост нейросети"
          >
            <span className={`pulse-dot ${pulse?.enabled ? 'live' : ''}`} />
            <span>Фон</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 32, height: 32 }}
            onClick={onTriggerPulse}
            disabled={pulsing}
            title="Запустить один фоновый такт сети"
          >
            <RefreshCw size={14} className={pulsing ? 'spin' : ''} />
          </button>
        </div>
      </div>

      <div className="char-filter-bar" role="tablist" aria-label="Фильтр по участникам">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={charFilter === f.id}
            className={`filter-pill ${charFilter === f.id ? 'active' : ''}`}
            onClick={() => setCharFilter(f.id)}
          >
            <span>{f.label}</span>
            <span className="filter-count">{f.count}</span>
          </button>
        ))}
      </div>

      <div ref={wrapRef} className="graph-canvas-wrap">
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
          onWheel={onWheel}
        />

        {hoveredNode && (
          <div className="graph-tooltip">
            <div className="graph-tooltip-title">{hoveredNode.title}</div>
            <div className="graph-tooltip-meta">
              <span>{hoveredNode.story_format_label}</span>
              <span>Энергия: {Math.round(hoveredNode.total_energy || 0)}</span>
              <span>Куратор: {Math.round(hoveredNode.curator?.score || 0)}</span>
            </div>
          </div>
        )}

        <div className="graph-legend" aria-hidden="true">
          <span className="legend-item">
            <span className="legend-dot" style={{ background: 'var(--primary)' }} />
            Активна
          </span>
          <span className="legend-item">
            <span className="legend-dot" style={{ background: 'var(--amber)' }} />
            Совет
          </span>
          <span className="legend-item">
            <span className="legend-dot" style={{ background: 'var(--sage)' }} />
            Жива
          </span>
          <span className="legend-item">
            <span className="legend-dot" style={{ background: 'var(--ink-muted)' }} />
            Спит
          </span>
        </div>

        <div className="graph-zoom-controls">
          <button type="button" className="icon-btn" onClick={() => zoomBy(1.2)} aria-label="Приблизить">
            <Plus size={14} />
          </button>
          <button type="button" className="icon-btn" onClick={() => zoomBy(0.82)} aria-label="Отдалить">
            <Minus size={14} />
          </button>
          <button type="button" className="icon-btn" onClick={resetView} aria-label="Сбросить вид">
            <LocateFixed size={14} />
          </button>
        </div>
      </div>

      <footer className="graph-footer">
        <span className="graph-footer-note" title={pulse?.last_event}>
          {pulse?.last_event || 'Нейросеть готова'}
        </span>
        <div className="graph-kpis">
          <span>Связей: {stats?.total_chains ?? 0}</span>
          <span>Ветвей RAG: {stats?.rag_branches ?? 0}</span>
          <span>Такт: #{pulse?.ticks ?? 0}</span>
        </div>
      </footer>
    </section>
  );
}
