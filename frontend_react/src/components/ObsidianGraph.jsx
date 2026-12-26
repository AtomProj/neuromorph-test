import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, Minus, Plus, RefreshCw, Search } from 'lucide-react';

function getPalette(theme, bioStyle = 'biolum') {
  if (bioStyle === 'amber') {
    if (theme === 'light') {
      return {
        bg: '#eee5d4',
        nebulaA: 'rgba(180, 105, 14, 0.14)',
        nebulaB: 'rgba(13, 122, 105, 0.1)',
        ambient: 'rgba(120, 74, 24, 0.24)',
        edgeBranch: 'rgba(180, 105, 14, 0.56)',
        edgeRag: 'rgba(13, 122, 105, 0.44)',
        edgeSynapse: 'rgba(45, 122, 71, 0.46)',
        edgeDim: 'rgba(23, 42, 45, 0.08)',
        text: '#231b10',
        textMuted: '#6a5d48',
        halo: 'rgba(255, 253, 247, 0.92)',
        active: '#b4690e',
        voting: '#0d7a69',
        awakened: '#2d7a47',
        dormant: '#8c8070',
        selectedRing: '#231b10',
        pulseDot: '#b4690e',
      };
    }
    return {
      bg: '#110e09',
      nebulaA: 'rgba(234, 176, 77, 0.16)',
      nebulaB: 'rgba(78, 201, 176, 0.12)',
      ambient: 'rgba(234, 176, 77, 0.28)',
      edgeBranch: 'rgba(234, 176, 77, 0.54)',
      edgeRag: 'rgba(78, 201, 176, 0.42)',
      edgeSynapse: 'rgba(123, 200, 131, 0.46)',
      edgeDim: 'rgba(234, 176, 77, 0.08)',
      text: '#f6efe3',
      textMuted: '#9a8d79',
      halo: 'rgba(17, 14, 9, 0.86)',
      active: '#eab04d',
      voting: '#4ec9b0',
      awakened: '#7bc883',
      dormant: '#786c5c',
      selectedRing: '#f6efe3',
      pulseDot: '#eab04d',
    };
  }
  if (bioStyle === 'flora') {
    if (theme === 'light') {
      return {
        bg: '#e1eade',
        nebulaA: 'rgba(29, 124, 84, 0.13)',
        nebulaB: 'rgba(178, 103, 29, 0.09)',
        ambient: 'rgba(29, 124, 84, 0.22)',
        edgeBranch: 'rgba(29, 124, 84, 0.54)',
        edgeRag: 'rgba(178, 103, 29, 0.42)',
        edgeSynapse: 'rgba(18, 115, 124, 0.46)',
        edgeDim: 'rgba(23, 42, 34, 0.08)',
        text: '#14261d',
        textMuted: '#536c5e',
        halo: 'rgba(252, 255, 251, 0.92)',
        active: '#1d7c54',
        voting: '#b2671d',
        awakened: '#12737c',
        dormant: '#738579',
        selectedRing: '#14261d',
        pulseDot: '#1d7c54',
      };
    }
    return {
      bg: '#06100c',
      nebulaA: 'rgba(88, 214, 154, 0.15)',
      nebulaB: 'rgba(232, 168, 99, 0.11)',
      ambient: 'rgba(88, 214, 154, 0.26)',
      edgeBranch: 'rgba(88, 214, 154, 0.52)',
      edgeRag: 'rgba(232, 168, 99, 0.4)',
      edgeSynapse: 'rgba(78, 194, 198, 0.44)',
      edgeDim: 'rgba(142, 214, 173, 0.08)',
      text: '#ecf5ef',
      textMuted: '#7e9a8a',
      halo: 'rgba(6, 16, 12, 0.86)',
      active: '#58d69a',
      voting: '#e8a863',
      awakened: '#4ec2c6',
      dormant: '#5c7566',
      selectedRing: '#ecf5ef',
      pulseDot: '#58d69a',
    };
  }
  if (theme === 'light') {
    return {
      bg: '#ebe5d8',
      nebulaA: 'rgba(11, 130, 110, 0.12)',
      nebulaB: 'rgba(188, 112, 13, 0.09)',
      ambient: 'rgba(11, 130, 110, 0.22)',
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
    nebulaA: 'rgba(63, 216, 189, 0.15)',
    nebulaB: 'rgba(240, 179, 87, 0.1)',
    ambient: 'rgba(63, 216, 189, 0.26)',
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

function createAmbientNeurons(count = 34) {
  return Array.from({ length: count }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    vx: (Math.random() - 0.5) * 0.00018,
    vy: (Math.random() - 0.5) * 0.00018,
    r: 1.1 + (i % 3) * 0.65,
    phase: Math.random() * Math.PI * 2,
  }));
}

function edgeQuadPoint(sx, sy, cx, cy, tx, ty, t) {
  const mt = 1 - t;
  return {
    x: mt * mt * sx + 2 * mt * t * cx + t * t * tx,
    y: mt * mt * sy + 2 * mt * t * cy + t * t * ty,
  };
}

export default function ObsidianGraph({
  world,
  theme,
  bioStyle = 'biolum',
  selectedChainId,
  onSelectChain,
  sortBy,
  onChangeSort,
  onTogglePulse,
  onTriggerPulse,
  pulsing,
  togglingPulse = false,
  pulseWaveSeq = 0,
  onOpenEcho,
  onToast,
}) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const themeRef = useRef(theme);
  const bioRef = useRef(bioStyle);
  const selectedIdRef = useRef(selectedChainId);
  const hoveredIdRef = useRef(null);
  const prevWaveSeqRef = useRef(pulseWaveSeq);

  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState('spheres'); // 'spheres' | 'chars'
  const [sphereFilter, setSphereFilter] = useState('all');
  const [charFilter, setCharFilter] = useState('all');
  const [isolate, setIsolate] = useState(false);
  const [hoveredNode, setHoveredNode] = useState(null);

  // Simulation state kept exclusively in refs for 60fps zero-re-render physics
  const simRef = useRef({
    nodes: [],
    edges: [],
    nodeMap: new Map(),
    ambient: createAmbientNeurons(34),
    waves: [],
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
    time: 0,
  });

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    bioRef.current = bioStyle;
  }, [bioStyle]);

  useEffect(() => {
    selectedIdRef.current = selectedChainId;
  }, [selectedChainId]);

  useEffect(() => {
    if (pulseWaveSeq !== prevWaveSeqRef.current) {
      prevWaveSeqRef.current = pulseWaveSeq;
      simRef.current.waves.push({ r: 16, alpha: 0.6 });
    }
  }, [pulseWaveSeq]);

  const matchingIds = useMemo(() => {
    if (!world?.chains) return new Set();
    const q = search.trim().toLowerCase();
    const playerId = world.player?.id;
    const set = new Set();
    for (const c of world.chains) {
      const textOk =
        !q ||
        c.title.toLowerCase().includes(q) ||
        (c.story_format_label || '').toLowerCase().includes(q) ||
        (c.sphere_label || '').toLowerCase().includes(q);
      const sphereOk = sphereFilter === 'all' || c.sphere_id === sphereFilter;
      let charOk = true;
      if (charFilter === 'open') {
        charOk = c.status === 'active' && !c.joined_by_player;
      } else if (charFilter === playerId) {
        charOk = Boolean(c.player_participated);
      } else if (charFilter !== 'all') {
        charOk = Boolean(c.revealed && (c.revealed_participant_ids || []).includes(charFilter));
      }
      if (textOk && sphereOk && charOk) set.add(c.id);
    }
    return set;
  }, [world, search, sphereFilter, charFilter]);

  const filterStateRef = useRef({ matchingIds, isolate, activeFilter: false });
  useEffect(() => {
    filterStateRef.current = {
      matchingIds,
      isolate,
      activeFilter: search.trim().length > 0 || charFilter !== 'all' || sphereFilter !== 'all',
    };
  }, [matchingIds, isolate, search, charFilter, sphereFilter]);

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
      const prevW = simRef.current.width;
      simRef.current.width = w;
      simRef.current.height = h;
      if (Math.abs(prevW - w) > 20 || simRef.current.zoom === 1) {
        simRef.current.zoom = Math.max(0.56, Math.min(0.92, w / 720));
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const ro = new ResizeObserver(() => resize());
    ro.observe(wrap);
    resize();

    const step = () => {
      const sim = simRef.current;
      const { nodes, edges, nodeMap, width, height } = sim;
      const pal = getPalette(themeRef.current, bioRef.current);
      const { matchingIds: matchSet, isolate: iso, activeFilter } = filterStateRef.current;
      const reducedMotion = Boolean(
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );

      if (!reducedMotion) {
        sim.pulsePhase = (sim.pulsePhase + 0.0065) % 1;
        sim.time += 0.016;
      }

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
          const minSep = a.radius + b.radius + 176;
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

      // Slow orbiting organic radial nebula washes
      const n1x = width * (0.3 + Math.sin(sim.time * 0.16) * 0.16);
      const n1y = height * (0.34 + Math.cos(sim.time * 0.13) * 0.14);
      const g1 = ctx.createRadialGradient(n1x, n1y, 12, n1x, n1y, Math.max(width, height) * 0.62);
      g1.addColorStop(0, pal.nebulaA);
      g1.addColorStop(1, 'transparent');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      const n2x = width * (0.72 + Math.cos(sim.time * 0.14) * 0.15);
      const n2y = height * (0.68 + Math.sin(sim.time * 0.17) * 0.13);
      const g2 = ctx.createRadialGradient(n2x, n2y, 10, n2x, n2y, Math.max(width, height) * 0.56);
      g2.addColorStop(0, pal.nebulaB);
      g2.addColorStop(1, 'transparent');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);

      // Ambient drifting micro-neurons & delicate synaptic filaments
      const amb = sim.ambient;
      for (let i = 0; i < amb.length; i++) {
        const p = amb[i];
        if (!reducedMotion) {
          p.x = (p.x + p.vx + 1) % 1;
          p.y = (p.y + p.vy + 1) % 1;
        }
        const px = p.x * width;
        const py = p.y * height;
        for (let j = i + 1; j < amb.length; j++) {
          const q = amb[j];
          const dx = q.x * width - px;
          const dy = q.y * height - py;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 118) {
            ctx.beginPath();
            ctx.strokeStyle = pal.ambient;
            ctx.globalAlpha = (1 - dist / 118) * 0.22;
            ctx.lineWidth = 0.8;
            ctx.moveTo(px, py);
            ctx.lineTo(q.x * width, q.y * height);
            ctx.stroke();
          }
        }
        ctx.beginPath();
        ctx.fillStyle = pal.ambient;
        ctx.globalAlpha = 0.26 + Math.sin(sim.time * 1.3 + p.phase) * 0.12;
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.save();
      ctx.translate(width / 2 + sim.camX, height / 2 + sim.camY);
      ctx.scale(sim.zoom, sim.zoom);

      // Expanding synaptic pulse wave rings (triggered on Фон toggle / manual pulse / auto tick / 3/3 seal)
      for (let i = sim.waves.length - 1; i >= 0; i--) {
        const w = sim.waves[i];
        if (!reducedMotion) {
          w.r += 5.4;
          w.alpha -= 0.0085;
        } else {
          w.alpha -= 0.05;
        }
        if (w.alpha <= 0) {
          sim.waves.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.strokeStyle = pal.pulseDot;
        ctx.globalAlpha = w.alpha;
        ctx.lineWidth = 2.2;
        ctx.arc(0, 0, w.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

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

      // Edges (organic curved bezier filaments + glowing comet-tail impulses)
      for (let ei = 0; ei < edges.length; ei++) {
        const e = edges[ei];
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

        // Subtle deterministic bend perpendicular to edge
        const bendSign = ei % 2 === 0 ? 1 : -1;
        const bendAmt = Math.min(28, dist * 0.13) * bendSign;
        const cx = (sx + tx) / 2 - uy * bendAmt;
        const cy = (sy + ty) / 2 + ux * bendAmt;

        let stroke = pal.edgeBranch;
        if (e.kind === 'rag') stroke = pal.edgeRag;
        else if (e.kind === 'synapse') stroke = pal.edgeSynapse;
        if (!isFocused || !passesFilter) stroke = pal.edgeDim;

        ctx.beginPath();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = e.kind === 'branch' ? 2.1 : 1.4;
        if (e.kind === 'rag') ctx.setLineDash([5, 4]);
        else ctx.setLineDash([]);
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(cx, cy, tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);

        if (isFocused && passesFilter) {
          // Arrowhead tangent to end of bezier
          const head = 6.5;
          const tax = tx - cx;
          const tay = ty - cy;
          const angle = Math.atan2(tay, tax);
          ctx.beginPath();
          ctx.fillStyle = stroke;
          ctx.moveTo(tx + Math.cos(angle) * 2, ty + Math.sin(angle) * 2);
          ctx.lineTo(tx - Math.cos(angle - 0.5) * head, ty - Math.sin(angle - 0.5) * head);
          ctx.lineTo(tx - Math.cos(angle + 0.5) * head, ty - Math.sin(angle + 0.5) * head);
          ctx.closePath();
          ctx.fill();

          // Traveling impulse dot with fading comet tail along curve
          const phase = (sim.pulsePhase + ei * 0.19 + (e.kind === 'rag' ? 0.35 : 0)) % 1;
          const dotColor = e.kind === 'rag' ? pal.voting : pal.pulseDot;
          for (let tail = 3; tail >= 0; tail--) {
            const tp = (phase - tail * 0.025 + 1) % 1;
            const pt = edgeQuadPoint(sx, sy, cx, cy, tx, ty, tp);
            ctx.beginPath();
            ctx.fillStyle = dotColor;
            ctx.globalAlpha = tail === 0 ? 0.92 : 0.28 * (1 - tail / 4);
            ctx.arc(pt.x, pt.y, tail === 0 ? 2.8 : 2.1 - tail * 0.3, 0, Math.PI * 2);
            ctx.fill();
          }
          const headPt = edgeQuadPoint(sx, sy, cx, cy, tx, ty, phase);
          const ig = ctx.createRadialGradient(headPt.x, headPt.y, 0, headPt.x, headPt.y, 10);
          ig.addColorStop(0, dotColor);
          ig.addColorStop(1, 'transparent');
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = ig;
          ctx.beginPath();
          ctx.arc(headPt.x, headPt.y, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // Nodes (breathing bioluminescent neurons)
      for (let ni = 0; ni < nodes.length; ni++) {
        const n = nodes[ni];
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

        const breathe = reducedMotion ? 1 : 1 + Math.sin(sim.time * 2.1 + ni * 1.1) * 0.055;
        const drawR = n.radius * breathe;

        ctx.globalAlpha = !matches ? 0.16 : !focused ? 0.25 : 1;

        // Soft organic aura scaled by energy for every active/awakened/selected node
        const energyBoost = Math.min(18, Math.sqrt(Math.max(1, c.total_energy || 10)) * 0.9);
        const auraR = drawR + (isSel ? 22 : c.status === 'awakened' ? 18 : 11) + energyBoost * 0.35;
        const grad = ctx.createRadialGradient(n.x, n.y, drawR * 0.25, n.x, n.y, auraR);
        grad.addColorStop(0, baseColor);
        grad.addColorStop(1, 'transparent');
        ctx.save();
        ctx.globalAlpha = !matches
          ? 0.04
          : !focused
            ? 0.06
            : isSel
              ? 0.42
              : c.status === 'awakened'
                ? 0.28
                : c.status === 'dormant'
                  ? 0.1
                  : 0.2;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(n.x, n.y, auraR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Orbiting micro-sparks around awakened nodes
        if (c.status === 'awakened' && matches && focused && !reducedMotion) {
          for (let oi = 0; oi < 2; oi++) {
            const oa = sim.time * (0.9 + oi * 0.25) + oi * Math.PI + ni;
            const ox = n.x + Math.cos(oa) * (drawR + 7);
            const oy = n.y + Math.sin(oa) * (drawR + 7);
            ctx.beginPath();
            ctx.fillStyle = pal.voting;
            ctx.globalAlpha = 0.72;
            ctx.arc(ox, oy, 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        // Core circle
        ctx.beginPath();
        ctx.fillStyle = baseColor;
        ctx.arc(n.x, n.y, drawR, 0, Math.PI * 2);
        ctx.fill();

        // Inner organic nucleus
        ctx.beginPath();
        ctx.fillStyle = pal.halo;
        ctx.arc(n.x - drawR * 0.2, n.y - drawR * 0.2, drawR * 0.3, 0, Math.PI * 2);
        ctx.fill();

        if (isSel) {
          ctx.beginPath();
          ctx.strokeStyle = pal.selectedRing;
          ctx.lineWidth = 2.4;
          ctx.arc(n.x, n.y, drawR + 4.5, 0, Math.PI * 2);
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

        const label = shortTitle(c.title, width < 500 ? 14 : 18);
        ctx.font = `${isSel ? '600' : '500'} 11px "Plus Jakarta Sans", system-ui, sans-serif`;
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
  const spheres = world?.spheres || [];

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
            id="pulse-toggle-btn"
            type="button"
            className={`pulse-toggle ${pulse?.enabled ? 'is-on' : 'is-off'}`}
            disabled={togglingPulse}
            aria-pressed={Boolean(pulse?.enabled)}
            onClick={onTogglePulse}
            title="Включить или приостановить фоновый рост нейросети"
          >
            <span className={`pulse-dot ${pulse?.enabled ? 'live' : ''}`} />
            <span>{pulse?.enabled ? 'Фон: ВКЛ' : 'Фон: ПАУЗА'}</span>
          </button>
          <button
            id="pulse-trigger-btn"
            type="button"
            className="icon-btn"
            style={{ width: 32, height: 32 }}
            onClick={onTriggerPulse}
            disabled={pulsing}
            title="Запустить один фоновый такт сети"
            aria-label="Запустить один фоновый такт сети"
          >
            <RefreshCw size={14} className={pulsing ? 'spin' : ''} />
          </button>
        </div>
      </div>

      <div className="graph-filter-strip" aria-label="Фильтры графа">
        <div className="filter-mode-toggle" role="tablist" aria-label="Тип фильтра">
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'spheres'}
            className={`filter-mode-btn ${filterTab === 'spheres' ? 'active' : ''}`}
            onClick={() => setFilterTab('spheres')}
          >
            Сферы{sphereFilter !== 'all' ? ' •' : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'chars'}
            className={`filter-mode-btn ${filterTab === 'chars' ? 'active' : ''}`}
            onClick={() => setFilterTab('chars')}
          >
            Участники{charFilter !== 'all' ? ' •' : ''}
          </button>
        </div>

        {filterTab === 'spheres' ? (
          <div className="sphere-bar" role="tablist" aria-label="Сферы интересов">
            <button
              type="button"
              role="tab"
              aria-selected={sphereFilter === 'all'}
              className={`filter-pill ${sphereFilter === 'all' ? 'active' : ''}`}
              onClick={() => setSphereFilter('all')}
            >
              <span>Все</span>
              <span className="filter-count">{world?.chains?.length ?? 0}</span>
            </button>
            {spheres.map((s) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={!s.coming_soon && sphereFilter === s.id}
                className={`filter-pill ${s.coming_soon ? 'coming-soon' : sphereFilter === s.id ? 'active' : ''}`}
                title={s.coming_soon ? `${s.tagline} (скоро)` : s.tagline}
                onClick={() => {
                  if (s.coming_soon) {
                    onToast?.(`Сфера «${s.label}»: ${s.tagline} (модуль Фазы 2)`, 'info');
                  } else if (s.id === 'aid' && onOpenEcho) {
                    onOpenEcho();
                  } else {
                    setSphereFilter((prev) => (prev === s.id ? 'all' : s.id));
                  }
                }}
              >
                <span>{s.label}</span>
                <span className="filter-count">{s.coming_soon ? 'скоро' : s.count}</span>
              </button>
            ))}
          </div>
        ) : (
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
        )}

        {(sphereFilter !== 'all' || charFilter !== 'all' || search.trim()) && (
          <button
            type="button"
            className="filter-pill"
            onClick={() => {
              setSphereFilter('all');
              setCharFilter('all');
              setSearch('');
            }}
            title="Сбросить все фильтры"
          >
            Сброс ✕
          </button>
        )}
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
          <span className="awakening-pill" title={stats?.awakening_goal_label || 'Пробуждение сети'}>
            <span>Пробуждение: {stats?.awakening_pct ?? 0}%</span>
            <span className="awakening-mini-track">
              <span
                className="awakening-mini-fill"
                style={{ width: `${stats?.awakening_pct ?? 0}%` }}
              />
            </span>
          </span>
          <span>Связей: {stats?.total_chains ?? 0}</span>
          <span>RAG: {stats?.rag_branches ?? 0}</span>
          <span>Такт: #{pulse?.ticks ?? 0}</span>
        </div>
      </footer>
    </section>
  );
}
