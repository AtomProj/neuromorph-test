/**
 * ObsidianGraph — физический граф связей (Force-Directed) в духе Obsidian Graph View.
 * Поддерживает:
 * - пружинную физику (отталкивание узлов, притяжение к центру, упругость рёбер)
 * - drag узлов, pan пустого поля, zoom колесом мыши + кнопки + / − / ⌖
 * - Hover Focus: подсветка соседей и направленных импульсов с мягким затемнением остальных
 * - фильтрацию по участию персонажа и поиску (подсветка или полная изоляция)
 * - Retina DPR-масштабирование и плавный focusNode(id) для [[ссылок]]
 */
(function () {
  const STATUS_COLORS = {
    awakened: "#f0b44a",
    active: "#3ec1a8",
    voting: "#e59942",
    dormant: "#7c91a3",
  };

  class ObsidianGraph {
    constructor(canvas, tooltipEl, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.tooltip = tooltipEl;
      this.onSelect = callbacks.onSelect || (() => {});

      this.nodes = [];
      this.nodeMap = new Map();
      this.edges = [];
      this.selectedId = null;
      this.hoveredId = null;
      this.matchingIds = null; // Set<string> | null
      this.isolateMode = false;

      // Камера (pan / zoom)
      this.cam = { x: 0, y: 0, zoom: 1, targetX: 0, targetY: 0, targetZoom: 1 };
      this.panningToTarget = false;

      // Перетаскивание
      this.draggingNode = null;
      this.isPanning = false;
      this.pointerStart = { x: 0, y: 0 };
      this.lastPointer = { x: 0, y: 0 };
      this.movedDist = 0;

      this.width = 600;
      this.height = 420;
      this.time = 0;
      this.rafId = null;

      this._bindEvents();
      this._handleResize();
      window.addEventListener("resize", () => this._handleResize());
      if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
        this._ro = new ResizeObserver(() => this._handleResize());
        this._ro.observe(canvas.parentElement);
      }

      this._loop(0);
    }

    _handleResize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const w = Math.max(260, Math.floor(rect.width));
      const h = Math.max(300, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
        this.width = w;
        this.height = h;
        this.canvas.width = w * dpr;
        this.canvas.height = h * dpr;
        this.canvas.style.width = `${w}px`;
        this.canvas.style.height = `${h}px`;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }

    setData(chains, edges) {
      const oldMap = this.nodeMap;
      const nextMap = new Map();
      const nextNodes = [];

      chains.forEach((c, idx) => {
        const existing = oldMap.get(c.id);
        const angle = (idx / Math.max(1, chains.length)) * Math.PI * 2;
        const seedX = existing ? existing.x : ((c.pos_x - 500) * 0.55) + Math.cos(angle) * 40;
        const seedY = existing ? existing.y : ((c.pos_y - 260) * 0.55) + Math.sin(angle) * 35;

        const node = {
          id: c.id,
          data: c,
          x: seedX,
          y: seedY,
          vx: existing ? existing.vx : 0,
          vy: existing ? existing.vy : 0,
          degree: 0,
          phase: (c.pos_x + c.pos_y) * 0.017 + idx,
        };
        nextNodes.push(node);
        nextMap.set(c.id, node);
      });

      this.edges = (edges || []).filter((e) => nextMap.has(e.source) && nextMap.has(e.target));
      this.edges.forEach((e) => {
        nextMap.get(e.source).degree += 1;
        nextMap.get(e.target).degree += 1;
      });

      this.nodes = nextNodes;
      this.nodeMap = nextMap;
    }

    setSelected(chainId) {
      this.selectedId = chainId;
    }

    setFilter(matchingSet, isolateMode) {
      this.matchingIds = matchingSet;
      this.isolateMode = Boolean(isolateMode);
    }

    zoomBy(factor) {
      this.panningToTarget = false;
      this.cam.zoom = Math.max(0.45, Math.min(2.6, this.cam.zoom * factor));
    }

    resetView() {
      this.cam.targetX = 0;
      this.cam.targetY = 0;
      this.cam.targetZoom = 1;
      this.panningToTarget = true;
    }

    focusNode(chainId) {
      const node = this.nodeMap.get(chainId);
      if (!node) return;
      this.selectedId = chainId;
      this.cam.targetX = -node.x;
      this.cam.targetY = -node.y;
      this.cam.targetZoom = Math.max(1.05, Math.min(1.45, this.cam.zoom));
      this.panningToTarget = true;
    }

    _screenToWorld(sx, sy) {
      return {
        x: (sx - this.width / 2) / this.cam.zoom - this.cam.x,
        y: (sy - this.height / 2) / this.cam.zoom - this.cam.y,
      };
    }

    _worldToScreen(wx, wy) {
      return {
        x: (wx + this.cam.x) * this.cam.zoom + this.width / 2,
        y: (wy + this.cam.y) * this.cam.zoom + this.height / 2,
      };
    }

    _nodeRadius(node) {
      const base = node.data.status === "awakened" ? 11.5 : 8.5;
      return Math.min(18, base + Math.min(4, node.degree * 1.15) + Math.min(3, (node.data.total_energy || 0) / 55));
    }

    _isNodeVisible(node) {
      if (!this.isolateMode || !this.matchingIds) return true;
      return this.matchingIds.has(node.id);
    }

    _hitTest(sx, sy) {
      const wpt = this._screenToWorld(sx, sy);
      for (let i = this.nodes.length - 1; i >= 0; i--) {
        const n = this.nodes[i];
        if (!this._isNodeVisible(n)) continue;
        const hitR = this._nodeRadius(n) + 12 / this.cam.zoom;
        if (Math.hypot(wpt.x - n.x, wpt.y - n.y) <= hitR) return n;
      }
      return null;
    }

    _localCoords(evt) {
      const rect = this.canvas.getBoundingClientRect();
      return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
    }

    _bindEvents() {
      this.canvas.addEventListener("pointerdown", (evt) => {
        const pt = this._localCoords(evt);
        this.pointerStart = pt;
        this.lastPointer = pt;
        this.movedDist = 0;
        this.panningToTarget = false;

        const hit = this._hitTest(pt.x, pt.y);
        if (hit) {
          this.draggingNode = hit;
          this.canvas.setPointerCapture(evt.pointerId);
          this.canvas.style.cursor = "grabbing";
        } else {
          this.isPanning = true;
          this.canvas.setPointerCapture(evt.pointerId);
          this.canvas.style.cursor = "grabbing";
        }
      });

      this.canvas.addEventListener("pointermove", (evt) => {
        const pt = this._localCoords(evt);
        const dx = pt.x - this.lastPointer.x;
        const dy = pt.y - this.lastPointer.y;
        this.movedDist += Math.hypot(dx, dy);
        this.lastPointer = pt;

        if (this.draggingNode) {
          const wpt = this._screenToWorld(pt.x, pt.y);
          this.draggingNode.x = wpt.x;
          this.draggingNode.y = wpt.y;
          this.draggingNode.vx = 0;
          this.draggingNode.vy = 0;
          this._hideTooltip();
          return;
        }

        if (this.isPanning) {
          this.cam.x += dx / this.cam.zoom;
          this.cam.y += dy / this.cam.zoom;
          this._hideTooltip();
          return;
        }

        const hit = this._hitTest(pt.x, pt.y);
        this.hoveredId = hit ? hit.id : null;
        this.canvas.style.cursor = hit ? "pointer" : "grab";
        if (hit) {
          this._showTooltip(hit, pt.x, pt.y);
        } else {
          this._hideTooltip();
        }
      });

      const endPointer = (evt) => {
        if (this.draggingNode && this.movedDist < 6) {
          this.selectedId = this.draggingNode.id;
          this.onSelect(this.draggingNode.id);
        }
        if (this.draggingNode || this.isPanning) {
          try {
            this.canvas.releasePointerCapture(evt.pointerId);
          } catch (_) {}
        }
        this.draggingNode = null;
        this.isPanning = false;
        this.canvas.style.cursor = this.hoveredId ? "pointer" : "grab";
      };

      this.canvas.addEventListener("pointerup", endPointer);
      this.canvas.addEventListener("pointercancel", endPointer);
      this.canvas.addEventListener("pointerleave", () => {
        if (!this.draggingNode) {
          this.hoveredId = null;
          this._hideTooltip();
        }
      });

      this.canvas.addEventListener(
        "wheel",
        (evt) => {
          evt.preventDefault();
          const pt = this._localCoords(evt);
          const before = this._screenToWorld(pt.x, pt.y);
          const factor = evt.deltaY < 0 ? 1.12 : 0.89;
          this.panningToTarget = false;
          this.cam.zoom = Math.max(0.45, Math.min(2.6, this.cam.zoom * factor));
          const after = this._screenToWorld(pt.x, pt.y);
          this.cam.x += after.x - before.x;
          this.cam.y += after.y - before.y;
        },
        { passive: false }
      );
    }

    _showTooltip(node, sx, sy) {
      if (!this.tooltip) return;
      const d = node.data;
      const tag = d.status === "awakened"
        ? "Пробуждена"
        : d.status === "dormant"
        ? "Спящий узел"
        : d.joined_by_player
        ? "В игре"
        : d.entry_condition_label || "Открыта";

      const safeTitle = String(d.title || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      this.tooltip.innerHTML = `<strong>${safeTitle}</strong><div class="tt-meta">${tag} · ★ ${d.curator.score.toFixed(1)} · ${d.total_energy} эл.</div>`;
      this.tooltip.classList.remove("hidden");

      const ttW = Math.min(230, this.tooltip.offsetWidth || 200);
      const ttH = this.tooltip.offsetHeight || 48;
      const left = Math.max(8, Math.min(this.width - ttW - 8, sx + 14));
      const top = Math.max(8, Math.min(this.height - ttH - 8, sy - ttH - 10));
      this.tooltip.style.left = `${left}px`;
      this.tooltip.style.top = `${top}px`;
    }

    _hideTooltip() {
      if (this.tooltip) this.tooltip.classList.add("hidden");
    }

    _stepPhysics() {
      const nodes = this.nodes;
      const n = nodes.length;
      if (!n) return;

      // Мягкая пружинная стабилизация (Force-Directed как в Obsidian)
      const repulsion = 5600;
      const centerGravity = 0.008;
      const springLen = 138;
      const springK = 0.026;
      const damping = 0.84;

      for (let i = 0; i < n; i++) {
        const a = nodes[i];
        if (!this._isNodeVisible(a) || a === this.draggingNode) continue;

        // Притяжение к центру
        a.vx += -a.x * centerGravity;
        a.vy += -a.y * centerGravity;

        // Отталкивание пар узлов
        for (let j = i + 1; j < n; j++) {
          const b = nodes[j];
          if (!this._isNodeVisible(b)) continue;
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          let distSq = dx * dx + dy * dy;
          if (distSq < 1) {
            dx = (Math.random() - 0.5) * 4;
            dy = (Math.random() - 0.5) * 4;
            distSq = dx * dx + dy * dy;
          }
          const dist = Math.sqrt(distSq);
          const force = repulsion / Math.max(600, distSq);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          a.vx += fx;
          a.vy += fy;
          if (b !== this.draggingNode) {
            b.vx -= fx;
            b.vy -= fy;
          }
        }
      }

      // Пружины вдоль ссылок
      for (const e of this.edges) {
        const s = this.nodeMap.get(e.source);
        const t = this.nodeMap.get(e.target);
        if (!s || !t || !this._isNodeVisible(s) || !this._isNodeVisible(t)) continue;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const targetLen = e.kind === "branch" ? springLen : springLen * 1.18;
        const delta = (dist - targetLen) * springK;
        const fx = (dx / dist) * delta;
        const fy = (dy / dist) * delta;
        if (s !== this.draggingNode) {
          s.vx += fx;
          s.vy += fy;
        }
        if (t !== this.draggingNode) {
          t.vx -= fx;
          t.vy -= fy;
        }
      }

      for (const a of nodes) {
        if (a === this.draggingNode) continue;
        a.vx *= damping;
        a.vy *= damping;
        // Ограничение скорости против рывков
        a.x += Math.max(-9, Math.min(9, a.vx));
        a.y += Math.max(-9, Math.min(9, a.vy));
      }

      if (this.panningToTarget) {
        this.cam.x += (this.cam.targetX - this.cam.x) * 0.14;
        this.cam.y += (this.cam.targetY - this.cam.y) * 0.14;
        this.cam.zoom += (this.cam.targetZoom - this.cam.zoom) * 0.14;
        if (
          Math.abs(this.cam.targetX - this.cam.x) < 0.5 &&
          Math.abs(this.cam.targetY - this.cam.y) < 0.5 &&
          Math.abs(this.cam.targetZoom - this.cam.zoom) < 0.005
        ) {
          this.panningToTarget = false;
        }
      }
    }

    _neighborSet(nodeId) {
      const s = new Set([nodeId]);
      for (const e of this.edges) {
        if (e.source === nodeId) s.add(e.target);
        if (e.target === nodeId) s.add(e.source);
      }
      return s;
    }

    _drawArrow(x1, y1, x2, y2, radiusEnd, color, alpha) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      if (dist < radiusEnd + 10) return;
      const ux = dx / dist;
      const uy = dy / dist;
      const tipX = x2 - ux * (radiusEnd + 5);
      const tipY = y2 - uy * (radiusEnd + 5);
      const size = 6;

      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      this.ctx.fillStyle = color;
      this.ctx.beginPath();
      this.ctx.moveTo(tipX, tipY);
      this.ctx.lineTo(tipX - ux * size - uy * size * 0.55, tipY - uy * size + ux * size * 0.55);
      this.ctx.lineTo(tipX - ux * size + uy * size * 0.55, tipY - uy * size - ux * size * 0.55);
      this.ctx.closePath();
      this.ctx.fill();
      this.ctx.restore();
    }

    _render() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      ctx.clearRect(0, 0, w, h);

      // Лёгкая точка-сетка глубины (еле заметная, как в Obsidian)
      const step = 36 * this.cam.zoom;
      if (step >= 18) {
        const offX = ((this.cam.x * this.cam.zoom + w / 2) % step + step) % step;
        const offY = ((this.cam.y * this.cam.zoom + h / 2) % step + step) % step;
        ctx.fillStyle = "hsla(185, 24%, 72%, 0.055)";
        for (let gx = offX; gx < w; gx += step) {
          for (let gy = offY; gy < h; gy += step) {
            ctx.fillRect(gx, gy, 1.5, 1.5);
          }
        }
      }

      const focusId = this.hoveredId;
      const focusNeighbors = focusId ? this._neighborSet(focusId) : null;

      // 1. Рёбра графа
      for (const e of this.edges) {
        const s = this.nodeMap.get(e.source);
        const t = this.nodeMap.get(e.target);
        if (!s || !t || !this._isNodeVisible(s) || !this._isNodeVisible(t)) continue;

        const p1 = this._worldToScreen(s.x, s.y);
        const p2 = this._worldToScreen(t.x, t.y);

        const isFocusEdge = focusId && (e.source === focusId || e.target === focusId);
        const matchesFilter = !this.matchingIds || (this.matchingIds.has(s.id) && this.matchingIds.has(t.id));

        let alpha = e.kind === "branch" ? 0.45 : e.kind === "rag" ? 0.34 : 0.22;
        if (focusId) alpha = isFocusEdge ? 0.88 : 0.08;
        else if (!matchesFilter) alpha *= 0.22;

        const edgeColor =
          e.kind === "branch" ? "#e9b34d" : e.kind === "rag" ? "#3ec1a8" : "#7c91a3";

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = edgeColor;
        ctx.lineWidth = isFocusEdge ? 2.1 : e.kind === "branch" ? 1.65 : 1.1;
        if (e.kind === "synapse") ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.restore();

        // Стрелка направления связи
        this._drawArrow(p1.x, p1.y, p2.x, p2.y, this._nodeRadius(t) * this.cam.zoom, edgeColor, alpha);

        // Живой бегущий импульс вдоль активных / подсвеченных связей
        if (e.kind === "branch" || isFocusEdge) {
          const u = (this.time * (isFocusEdge ? 0.48 : 0.22) + (s.phase % 1)) % 1;
          const px = p1.x + (p2.x - p1.x) * u;
          const py = p1.y + (p2.y - p1.y) * u;
          ctx.save();
          ctx.globalAlpha = isFocusEdge ? 0.95 : alpha * 1.1;
          ctx.fillStyle = e.kind === "branch" ? "#f7ce7b" : "#66e2ca";
          ctx.beginPath();
          ctx.arc(px, py, isFocusEdge ? 3.2 : 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 2. Узлы графа
      for (const n of this.nodes) {
        if (!this._isNodeVisible(n)) continue;
        const p = this._worldToScreen(n.x, n.y);
        const r = this._nodeRadius(n) * this.cam.zoom;
        const isSelected = n.id === this.selectedId;
        const isHovered = n.id === this.hoveredId;
        const isConnectedToHover = focusNeighbors ? focusNeighbors.has(n.id) : false;
        const matchesFilter = !this.matchingIds || this.matchingIds.has(n.id);

        let alpha = 1.0;
        if (focusId && !isConnectedToHover) alpha = 0.2;
        else if (!matchesFilter) alpha = 0.18;

        const baseColor = STATUS_COLORS[n.data.status] || "#3ec1a8";
        const breath = 1 + Math.sin(this.time * 1.8 + n.phase) * 0.06;

        ctx.save();
        ctx.globalAlpha = alpha;

        // Энергетическое поле (для пробуждённых / усиленных людьми / наведённых)
        if (n.data.status === "awakened" || (n.data.human_energy_boost || 0) > 0 || isHovered) {
          const haloR = r * (n.data.status === "awakened" ? 3.1 : 2.3) * breath;
          const grad = ctx.createRadialGradient(p.x, p.y, r * 0.4, p.x, p.y, haloR);
          grad.addColorStop(0, n.data.status === "awakened" ? "hsla(38, 92%, 62%, 0.42)" : "hsla(172, 65%, 52%, 0.34)");
          grad.addColorStop(1, "hsla(38, 92%, 62%, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Кольцо «закрытого входа» (приглашает подключиться!)
        if (n.data.status === "active" && !n.data.joined_by_player) {
          ctx.save();
          ctx.strokeStyle = "hsla(38, 86%, 62%, 0.7)";
          ctx.lineWidth = 1.4;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Ядро узла
        ctx.fillStyle = baseColor;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();

        // Ободок выбора
        if (isSelected || isHovered) {
          ctx.strokeStyle = isSelected ? "hsla(42, 42%, 94%, 0.92)" : "hsla(172, 70%, 72%, 0.75)";
          ctx.lineWidth = isSelected ? 2 : 1.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Компактная подпись (Obsidian-стиль — короткая и чистая, без перекрытий)
        const showLabel = this.cam.zoom >= 0.72 || isSelected || isHovered || isConnectedToHover;
        if (showLabel) {
          const title = String(n.data.title || "");
          const label = isHovered || isSelected
            ? (title.length > 34 ? `${title.slice(0, 33)}…` : title)
            : (title.length > 22 ? `${title.slice(0, 21)}…` : title);
          ctx.font = `${isSelected || isHovered ? 600 : 500} ${Math.max(10.5, Math.min(13.5, 11.8 * this.cam.zoom))}px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = "center";
          ctx.fillStyle = isSelected || isHovered ? "hsla(42, 36%, 96%, 0.98)" : "hsla(42, 24%, 88%, 0.78)";
          const yOff = r + 17 + (n.data.status === "active" && !n.data.joined_by_player ? 4 : 0);
          ctx.fillText(label, p.x, p.y + yOff);
        }

        ctx.restore();
      }
    }

    _loop(ts) {
      this.time = ts * 0.001;
      this._stepPhysics();
      this._render();
      this.rafId = requestAnimationFrame((t) => this._loop(t));
    }
  }

  window.ObsidianGraph = ObsidianGraph;
})();
