(() => {
  const state = {
    world: null,
    selectedChainId: null,
    activeChain: null,
    selectedBlockStep: null,
    activeTab: "play",
    selectedMoveType: "custom",
    sortBy: "curator",
    filterCharacterId: "all",
    filterIsolate: false,
    searchQuery: "",
    tamperReport: null,
    verifiedSteps: new Set(),
    openStrikeStep: null,
    currentPresence: null,
    currentMinigame: null,
    graph: null,
  };

  const els = {
    btnOpenProfile: document.getElementById("btn-open-profile"),
    chipRole: document.getElementById("chip-role"),
    chipImpulse: document.getElementById("chip-impulse"),
    chipResonance: document.getElementById("chip-resonance"),
    btnOpenPresence: document.getElementById("btn-open-presence"),
    btnOpenSpark: document.getElementById("btn-open-spark"),

    characterFilter: document.getElementById("character-filter"),
    filterIsolate: document.getElementById("filter-isolate"),
    graphSearch: document.getElementById("graph-search"),
    sortSelect: document.getElementById("sort-select"),
    bgPulseDot: document.getElementById("bg-pulse-dot"),
    btnBgToggle: document.getElementById("btn-bg-toggle"),
    btnBgPulseNow: document.getElementById("btn-bg-pulse-now"),
    canvas: document.getElementById("neural-canvas"),
    tooltip: document.getElementById("canvas-tooltip"),
    btnZoomIn: document.getElementById("btn-zoom-in"),
    btnZoomOut: document.getElementById("btn-zoom-out"),
    btnZoomReset: document.getElementById("btn-zoom-reset"),
    chainStrip: document.getElementById("chain-strip"),

    chamberEmpty: document.getElementById("chamber-empty"),
    chamberContent: document.getElementById("chamber-content"),
    chainFormat: document.getElementById("chain-format"),
    chainStatus: document.getElementById("chain-status"),
    chainEnergy: document.getElementById("chain-energy"),
    chainEntryPill: document.getElementById("chain-entry-pill"),
    chainTitle: document.getElementById("chain-title"),
    chainRange: document.getElementById("chain-range"),
    stepDots: document.getElementById("step-dots"),
    coherenceFill: document.getElementById("coherence-fill"),
    coherenceValue: document.getElementById("coherence-value"),

    entryGateCard: document.getElementById("entry-gate-card"),
    entryLabel: document.getElementById("entry-label"),
    entryQuestion: document.getElementById("entry-question"),
    entryOptions: document.getElementById("entry-options"),
    linksFeed: document.getElementById("links-feed"),
    verdictPanel: document.getElementById("verdict-panel"),
    linkForm: document.getElementById("link-form"),
    moveCards: document.getElementById("move-cards"),
    inputLinkContent: document.getElementById("input-link-content"),
    inputLinkLaw: document.getElementById("input-link-law"),
    inputLinkRelay: document.getElementById("input-link-relay"),
    inputLinkParallel: document.getElementById("input-link-parallel"),
    btnAdvanceStep: document.getElementById("btn-advance-step"),
    btnEnterResonance: document.getElementById("btn-enter-resonance"),
    resonanceForm: document.getElementById("resonance-form"),
    resonanceOptions: document.getElementById("resonance-options"),
    inputResonanceNote: document.getElementById("input-resonance-note"),

    curatorTotal: document.getElementById("curator-total"),
    curOrig: document.getElementById("cur-orig"),
    curLogic: document.getElementById("cur-logic"),
    curEng: document.getElementById("cur-eng"),
    curatorNote: document.getElementById("curator-note"),
    btnBoostEnergy: document.getElementById("btn-boost-energy"),
    boostMeta: document.getElementById("boost-meta"),
    wikilinksOutgoing: document.getElementById("wikilinks-outgoing"),
    wikilinksIncoming: document.getElementById("wikilinks-incoming"),
    lawsBox: document.getElementById("laws-box"),
    lawsList: document.getElementById("laws-list"),
    mgTitle: document.getElementById("mg-title"),
    mgCounter: document.getElementById("mg-counter"),
    mgInstruction: document.getElementById("mg-instruction"),
    mgOptions: document.getElementById("mg-options"),
    btnLoadMinigame: document.getElementById("btn-load-minigame"),

    btnVerifyWave: document.getElementById("btn-verify-wave"),
    btnTamperLab: document.getElementById("btn-tamper-lab"),
    btnTamperReset: document.getElementById("btn-tamper-reset"),
    blockStrip: document.getElementById("block-strip"),
    blockchainStatusBar: document.getElementById("blockchain-status-bar"),
    blockDetailCard: document.getElementById("block-detail-card"),

    profileBackdrop: document.getElementById("profile-backdrop"),
    profileDrawer: document.getElementById("profile-drawer"),
    btnCloseProfile: document.getElementById("btn-close-profile"),
    radarSvg: document.getElementById("radar-svg"),
    profImpulse: document.getElementById("prof-impulse"),
    profResonance: document.getElementById("prof-resonance"),
    profAwakened: document.getElementById("prof-awakened"),
    profPresence: document.getElementById("prof-presence"),
    profEphemeral: document.getElementById("prof-ephemeral"),
    roleGrid: document.getElementById("role-grid"),
    tacticsCount: document.getElementById("tactics-count"),
    tacticsList: document.getElementById("tactics-list"),

    presenceModal: document.getElementById("presence-modal"),
    btnClosePresence: document.getElementById("btn-close-presence"),
    presenceCategory: document.getElementById("presence-category"),
    presenceTitle: document.getElementById("presence-title"),
    presenceAction: document.getElementById("presence-action"),
    presenceNote: document.getElementById("presence-note"),
    btnPresenceAnother: document.getElementById("btn-presence-another"),
    btnPresenceDone: document.getElementById("btn-presence-done"),
    btnPresenceWeave: document.getElementById("btn-presence-weave"),

    sparkModal: document.getElementById("spark-modal"),
    btnCloseSpark: document.getElementById("btn-close-spark"),
    startersDeck: document.getElementById("starters-deck"),
    btnShuffleStarters: document.getElementById("btn-shuffle-starters"),
    sparkForm: document.getElementById("spark-form"),
    sparkFormat: document.getElementById("spark-format"),
    sparkLength: document.getElementById("spark-length"),
    sparkTitle: document.getElementById("spark-title"),
    sparkRange: document.getElementById("spark-range"),
    sparkContent: document.getElementById("spark-content"),
    sparkLaw: document.getElementById("spark-law"),
    sparkRelay: document.getElementById("spark-relay"),

    forgeOverlay: document.getElementById("forge-overlay"),
    forgeStep1: document.getElementById("forge-step-1"),
    forgeStep2: document.getElementById("forge-step-2"),
    forgeStep3: document.getElementById("forge-step-3"),
    forgeXorSummary: document.getElementById("forge-xor-summary"),
    forgeDna: document.getElementById("forge-dna"),
    toast: document.getElementById("toast"),
  };

  const STATUS_LABELS = {
    active: "Активна",
    voting: "Резонанс",
    awakened: "Пробуждена",
    dormant: "Спящий",
  };

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => els.toast.classList.add("hidden"), 4200);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function sliceToOrganicColor(sliceHex, idx) {
    const val = parseInt((sliceHex || "0000").slice(0, 4), 16) || 0;
    const palettes = [
      `hsl(${165 + (val % 28)}, 58%, ${44 + (val % 14)}%)`,
      `hsl(${32 + (val % 22)}, 78%, ${52 + (val % 12)}%)`,
      `hsl(${140 + (val % 26)}, 48%, ${44 + (val % 14)}%)`,
      `hsl(${192 + (val % 24)}, 50%, ${48 + (val % 12)}%)`,
    ];
    return palettes[idx % palettes.length];
  }

  async function apiFetch(url, options = {}) {
    const headers = options.body ? { "Content-Type": "application/json" } : {};
    const res = await fetch(url, { headers, ...options });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Ошибка сервера");
    }
    return res.json();
  }

  function getMatchingChainIds() {
    if (!state.world) return null;
    const q = state.searchQuery.trim().toLowerCase();
    const charId = state.filterCharacterId;
    if (charId === "all" && !q) return null;

    const matched = new Set();
    for (const c of state.world.chains) {
      let okChar = true;
      if (charId === "open") {
        okChar = c.status === "active" && !c.joined_by_player;
      } else if (charId === state.world.player.id) {
        okChar = Boolean(c.player_participated);
      } else if (charId !== "all") {
        okChar = (c.revealed_participant_ids || []).includes(charId);
      }

      const okQuery = !q || c.title.toLowerCase().includes(q) || c.range_spec.toLowerCase().includes(q);
      if (okChar && okQuery) matched.add(c.id);
    }
    return matched;
  }

  function applyGraphAndListFilters() {
    const matching = getMatchingChainIds();
    if (state.graph) {
      state.graph.setFilter(matching, state.filterIsolate);
    }
    renderChainStrip(matching);
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.getElementById("panel-play").classList.toggle("hidden", tabName !== "play");
    document.getElementById("panel-links").classList.toggle("hidden", tabName !== "links");
    document.getElementById("panel-chain").classList.toggle("hidden", tabName !== "chain");

    if (tabName === "links" && state.activeChain) {
      loadMinigame(state.activeChain.id);
    }
  }

  function renderRadarSvg(rep) {
    const cx = 150;
    const cy = 112;
    const maxR = 62;
    const scaleMax = Math.max(4, rep.architect, rep.visionary, rep.catalyst, rep.guardian) * 1.15;

    const axes = [
      { label: "Архитектор", val: rep.architect, angle: -Math.PI / 2, tx: 0, ty: -12, anchor: "middle" },
      { label: "Визионер", val: rep.visionary, angle: 0, tx: 10, ty: 4, anchor: "start" },
      { label: "Катализатор", val: rep.catalyst, angle: Math.PI / 2, tx: 0, ty: 18, anchor: "middle" },
      { label: "Хранитель", val: rep.guardian, angle: Math.PI, tx: -10, ty: 4, anchor: "end" },
    ];

    const ringPts = (ratio) =>
      axes
        .map((a) => `${(cx + Math.cos(a.angle) * maxR * ratio).toFixed(1)},${(cy + Math.sin(a.angle) * maxR * ratio).toFixed(1)}`)
        .join(" ");

    const dataPts = axes
      .map((a) => {
        const ratio = Math.min(1, a.val / scaleMax);
        return `${(cx + Math.cos(a.angle) * maxR * ratio).toFixed(1)},${(cy + Math.sin(a.angle) * maxR * ratio).toFixed(1)}`;
      })
      .join(" ");

    els.radarSvg.innerHTML = `
      <polygon points="${ringPts(1)}" fill="none" stroke="hsla(185,22%,75%,0.14)" stroke-width="1"/>
      <polygon points="${ringPts(0.66)}" fill="none" stroke="hsla(185,22%,75%,0.1)" stroke-width="1"/>
      <polygon points="${ringPts(0.33)}" fill="none" stroke="hsla(185,22%,75%,0.08)" stroke-width="1"/>
      ${axes
        .map(
          (a) =>
            `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(a.angle) * maxR).toFixed(1)}" y2="${(cy + Math.sin(a.angle) * maxR).toFixed(1)}" stroke="hsla(185,22%,75%,0.14)" stroke-width="1"/>`
        )
        .join("")}
      <polygon points="${dataPts}" fill="hsla(170,56%,50%,0.22)" stroke="hsl(38,86%,60%)" stroke-width="2"/>
      ${axes
        .map((a) => {
          const ratio = Math.min(1, a.val / scaleMax);
          const px = cx + Math.cos(a.angle) * maxR * ratio;
          const py = cy + Math.sin(a.angle) * maxR * ratio;
          const lx = cx + Math.cos(a.angle) * maxR + a.tx;
          const ly = cy + Math.sin(a.angle) * maxR + a.ty;
          return `
            <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3.5" fill="hsl(38,86%,62%)"/>
            <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${a.anchor}" fill="hsl(42,24%,88%)" font-size="11" font-family="Plus Jakarta Sans, sans-serif">${a.label}</text>
          `;
        })
        .join("")}
    `;
  }

  async function playBlockForgeAnimation(link) {
    els.forgeOverlay.classList.remove("hidden");
    [els.forgeStep1, els.forgeStep2, els.forgeStep3].forEach((el) => el.classList.remove("active"));
    const slices = (link && link.crypto && link.crypto.routing_audit && link.crypto.routing_audit.slices) || {};
    const nextXor =
      (link && link.crypto && link.crypto.routing_audit && link.crypto.routing_audit.next_conductor_xor) || {};

    els.forgeXorSummary.textContent = nextXor.xor_distance
      ? `min XOR ${nextXor.xor_distance.slice(0, 10)}… → ${nextXor.chosen_ephemeral}…`
      : "4 среза распределили роли";

    const sliceVals = Object.values(slices);
    els.forgeDna.innerHTML = (sliceVals.length ? sliceVals : ["1a2b", "3c4d", "5e6f", "7a8b"])
      .map((s, i) => `<span class="dna-seg" style="background:${sliceToOrganicColor(s, i)}"></span>`)
      .join("");

    await new Promise((r) => setTimeout(r, 80));
    els.forgeStep1.classList.add("active");
    await new Promise((r) => setTimeout(r, 340));
    els.forgeStep2.classList.add("active");
    await new Promise((r) => setTimeout(r, 360));
    els.forgeStep3.classList.add("active");
    await new Promise((r) => setTimeout(r, 500));
    els.forgeOverlay.classList.add("hidden");
  }

  async function loadWorld(selectId = null) {
    const world = await apiFetch(`/api/world?sort_by=${encodeURIComponent(state.sortBy)}`);
    state.world = world;

    renderTopbarAndProfile();
    renderCharacterFilterOptions();
    renderBackgroundChip();
    populateFormats();
    renderStartersDeck();

    if (state.graph) {
      state.graph.setData(world.chains, world.graph_edges || []);
    }

    const defaultChain =
      world.chains.find((c) => c.status === "active" && !c.joined_by_player) ||
      world.chains.find((c) => c.status === "active") ||
      world.chains[0];
    const targetId = selectId || state.selectedChainId || (defaultChain && defaultChain.id);

    applyGraphAndListFilters();
    if (targetId && world.chains.some((c) => c.id === targetId)) {
      await selectChain(targetId);
    }
  }

  function renderTopbarAndProfile() {
    const { player, human_roles, network_stats, tactics } = state.world;
    const roleObj = human_roles.find((r) => r.id === player.active_role) || human_roles[0];

    els.chipRole.textContent = roleObj ? roleObj.label : "Нейрон";
    els.chipImpulse.textContent = `⚡ ${player.impulse_balance.toFixed(0)}`;
    els.chipResonance.textContent = `✦ ${player.resonance_score.toFixed(0)}`;

    els.profImpulse.textContent = player.impulse_balance.toFixed(1);
    els.profResonance.textContent = player.resonance_score.toFixed(1);
    els.profAwakened.textContent = `${network_stats.awakened_chains} / ${network_stats.total_chains}`;
    els.profPresence.textContent = String(player.presence_moments_count || 0);
    els.profEphemeral.textContent = `${player.ephemeral_hash.slice(0, 14)}…`;

    renderRadarSvg(player.reputation);

    els.roleGrid.innerHTML = "";
    human_roles.forEach((r) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `role-card-btn ${r.id === player.active_role ? "active" : ""}`;
      btn.innerHTML = `<strong>${escapeHtml(r.label)}</strong><span>${escapeHtml(r.tagline)}</span>`;
      btn.addEventListener("click", async () => {
        try {
          await apiFetch("/api/player/role", {
            method: "POST",
            body: JSON.stringify({ role_id: r.id }),
          });
          await loadWorld(state.selectedChainId);
          showToast(`Амплуа: ${r.label}`);
        } catch (err) {
          showToast(err.message);
        }
      });
      els.roleGrid.appendChild(btn);
    });

    const list = tactics || [];
    els.tacticsCount.textContent = String(list.length);
    els.tacticsList.innerHTML = list
      .map(
        (t) => `
      <div class="tactic-item">
        <div class="tactic-head"><span>${escapeHtml(t.pattern_name)}</span><span>×${t.times_observed}</span></div>
        <div>${escapeHtml(t.counter_strategy)}</div>
      </div>`
      )
      .join("");
  }

  function renderCharacterFilterOptions() {
    const options = state.world.filter_characters || [];
    const prev = state.filterCharacterId;
    els.characterFilter.innerHTML = "";
    options.forEach((opt) => {
      const el = document.createElement("option");
      el.value = opt.id;
      el.textContent = `${opt.label} (${opt.count})`;
      els.characterFilter.appendChild(el);
    });
    if (options.some((o) => o.id === prev)) {
      els.characterFilter.value = prev;
    } else {
      state.filterCharacterId = "all";
      els.characterFilter.value = "all";
    }
  }

  function renderBackgroundChip() {
    const bg = state.world.background_pulse || {};
    els.bgPulseDot.classList.toggle("paused", !bg.enabled);
    els.btnBgToggle.title = bg.enabled
      ? `Фон активен (тактов: ${bg.ticks || 0}). Нажмите для паузы.`
      : `Фон на паузе (тактов: ${bg.ticks || 0}). Нажмите для запуска.`;
  }

  function populateFormats() {
    if (els.sparkFormat.options.length > 0) return;
    state.world.formats.forEach((f) => {
      const opt = document.createElement("option");
      opt.value = f.id;
      opt.textContent = f.label;
      els.sparkFormat.appendChild(opt);
    });
  }

  function renderStartersDeck() {
    const starters = state.world.interactive_starters || [];
    els.startersDeck.innerHTML = "";
    starters.forEach((s) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "starter-card";
      card.innerHTML = `<span class="starter-vibe">${escapeHtml(s.vibe)}</span><span class="starter-title">${escapeHtml(s.title)}</span>`;
      card.addEventListener("click", () => applyStarter(s));
      els.startersDeck.appendChild(card);
    });
  }

  function applyStarter(s) {
    els.sparkFormat.value = s.story_format;
    els.sparkTitle.value = s.title;
    els.sparkRange.value = s.range_spec;
    els.sparkContent.value = s.content;
    els.sparkLaw.value = s.logic_law;
    els.sparkRelay.value = s.relay_note;
  }

  function renderChainStrip(matchingSet) {
    els.chainStrip.innerHTML = "";
    state.world.chains.forEach((c) => {
      if (matchingSet && !matchingSet.has(c.id)) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `node-row ${c.id === state.selectedChainId ? "selected" : ""}`;
      const statusText =
        c.status === "active" && !c.joined_by_player
          ? c.entry_condition_label
          : STATUS_LABELS[c.status] || c.status;
      const pillClass =
        c.status === "awakened" || (c.status === "active" && !c.joined_by_player)
          ? "pill pill-gold"
          : c.status === "dormant"
          ? "pill"
          : "pill pill-accent";

      btn.innerHTML = `
        <div>
          <span class="node-row-title">${escapeHtml(c.title)}</span>
          <span class="node-row-sub">${escapeHtml(c.story_format_label)} · ${c.current_length}/${c.target_length}${c.parent_chain_id ? " · Ветвь" : ""}</span>
        </div>
        <div class="node-row-right">
          <span class="score-badge">★ ${c.curator.score.toFixed(1)}</span>
          <span class="${pillClass}">${escapeHtml(statusText)}</span>
        </div>
      `;
      btn.addEventListener("click", () => {
        if (state.graph) state.graph.focusNode(c.id);
        selectChain(c.id);
      });
      els.chainStrip.appendChild(btn);
    });
  }

  async function selectChain(chainId) {
    state.selectedChainId = chainId;
    state.tamperReport = null;
    state.verifiedSteps = new Set();
    state.openStrikeStep = null;
    state.selectedMoveType = "custom";
    els.blockchainStatusBar.classList.add("hidden");
    els.btnTamperReset.classList.add("hidden");

    if (state.graph) state.graph.setSelected(chainId);

    const chain = await apiFetch(`/api/chains/${chainId}`);
    state.activeChain = chain;
    state.selectedBlockStep = chain.links.length ? chain.links[chain.links.length - 1].step_index : null;
    renderChainStrip(getMatchingChainIds());
    renderChamber();

    if (state.activeTab === "links") {
      loadMinigame(chainId);
    }
  }

  function renderChamber() {
    const c = state.activeChain;
    if (!c) {
      els.chamberEmpty.classList.remove("hidden");
      els.chamberContent.classList.add("hidden");
      return;
    }

    els.chamberEmpty.classList.add("hidden");
    els.chamberContent.classList.remove("hidden");

    els.chainFormat.textContent = c.story_format_label;
    els.chainStatus.textContent = STATUS_LABELS[c.status] || c.status;
    els.chainEnergy.textContent = `Поле ${c.total_energy}`;
    if (c.status === "active" && !c.joined_by_player) {
      els.chainEntryPill.classList.remove("hidden");
      els.chainEntryPill.textContent = c.entry_condition_label || "Открыт вход";
    } else {
      els.chainEntryPill.classList.add("hidden");
    }

    els.chainTitle.textContent = c.title;
    els.chainRange.textContent = c.range_spec;

    // Step dots
    els.stepDots.innerHTML = "";
    for (let i = 0; i < c.target_length; i++) {
      const link = c.links[i];
      const dot = document.createElement("span");
      dot.className = "step-dot" + (link ? (link.is_you ? " human" : " filled") : "");
      els.stepDots.appendChild(dot);
    }

    const coh = Math.round(c.coherence_score);
    els.coherenceValue.textContent = `${coh}%`;
    els.coherenceFill.style.width = `${coh}%`;
    els.coherenceFill.classList.toggle("warning", coh < 78);

    renderPlayTab(c);
    renderLinksTab(c);
    renderChainTab(c);
  }

  function renderPlayTab(c) {
    // 1. Условие входа
    if (c.status === "active" && !c.joined_by_player && c.entry_challenge) {
      const ch = c.entry_challenge;
      els.entryGateCard.classList.remove("hidden");
      els.entryLabel.textContent = ch.label;
      els.entryQuestion.textContent = ch.question;
      els.entryOptions.innerHTML = "";

      if (ch.condition_type === "resonance_stake") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "entry-opt-btn";
        btn.textContent = "Внести 1 ⚡ и подключиться";
        btn.addEventListener("click", () => handleJoinChain(c.id, null));
        els.entryOptions.appendChild(btn);
      } else {
        (ch.options || []).forEach((opt) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "entry-opt-btn";
          btn.textContent = opt.text;
          btn.addEventListener("click", () => handleJoinChain(c.id, opt.index));
          els.entryOptions.appendChild(btn);
        });
      }
    } else {
      els.entryGateCard.classList.add("hidden");
    }

    // 2. Лента звеньев
    els.linksFeed.innerHTML = "";
    c.links.forEach((l) => {
      const revealedHuman = l.revealed_author && l.revealed_author.is_human;
      const authorBadge = l.revealed_author
        ? `<span class="pill ${revealedHuman ? "pill-gold" : ""}">${revealedHuman ? "Человек" : "ИИ"}: ${escapeHtml(l.revealed_author.display_name)}</span>`
        : `<span class="pill">${l.author_ephemeral_hash.slice(0, 8)}…</span>`;

      const distBadge = l.revealed_distortion
        ? `<div class="distortion-badge ${l.is_repaired ? "" : "unrepaired"}">
             <strong>${l.revealed_distortion.type === "hallucination" ? "Галлюцинация" : "Разлад"}${l.is_repaired ? " · Починено ✓" : ""}</strong> — ${escapeHtml(l.revealed_distortion.clue)}
           </div>`
        : "";

      const scratchHtml = l.bot_scratchpad
        ? `<div class="bot-scratchpad"><strong>${escapeHtml(l.bot_scratchpad.archetype || "ИИ")}:</strong> ${escapeHtml(l.bot_scratchpad.internal_thought || "")}</div>`
        : "";

      const article = document.createElement("article");
      article.className = `link-entry ${revealedHuman ? "is-human-revealed" : ""} ${l.is_repaired ? "is-repaired" : ""}`;
      article.innerHTML = `
        <div class="link-head">
          <div>
            <span class="link-mask">${escapeHtml(l.mask_label)}</span>
            ${l.is_you ? '<span class="link-tag">Вы</span>' : ""}
            ${l.trust_count > 0 ? `<span class="link-tag">♥ ${l.trust_count}</span>` : ""}
          </div>
          ${authorBadge}
        </div>
        <p class="link-prose">${escapeHtml(l.content)}</p>
        ${l.parallel_content ? `<div class="parallel-whisper">${escapeHtml(l.parallel_content)}</div>` : ""}
        ${l.relay_note ? `<p class="relay-note">«${escapeHtml(l.relay_note)}»</p>` : ""}
        ${distBadge}
        ${scratchHtml}
      `;

      if (!l.is_you && !c.revealed) {
        const actions = document.createElement("div");
        actions.className = "link-actions";

        const trustBtn = document.createElement("button");
        trustBtn.type = "button";
        trustBtn.className = `btn btn-subtle btn-xs btn-trust ${l.trusted_by_player ? "trusted" : ""}`;
        trustBtn.textContent = l.trusted_by_player ? "♥ Доверие ✓" : "♥ Доверие";
        trustBtn.addEventListener("click", async () => {
          try {
            const res = await apiFetch(`/api/chains/${c.id}/links/${l.step_index}/trust`, { method: "POST" });
            showToast(res.message);
            await loadWorld(c.id);
          } catch (err) {
            showToast(err.message);
          }
        });
        actions.appendChild(trustBtn);

        if (!l.is_repaired) {
          const strikeBtn = document.createElement("button");
          strikeBtn.type = "button";
          strikeBtn.className = "btn btn-danger-ghost btn-xs";
          strikeBtn.textContent = state.openStrikeStep === l.step_index ? "Отмена" : "⚡ Поймать ложь";
          strikeBtn.addEventListener("click", () => {
            state.openStrikeStep = state.openStrikeStep === l.step_index ? null : l.step_index;
            renderPlayTab(c);
          });
          actions.appendChild(strikeBtn);
        }

        article.appendChild(actions);

        if (state.openStrikeStep === l.step_index && !l.is_repaired) {
          const row = document.createElement("div");
          row.className = "strike-row";
          [
            { type: "hallucination", label: "Галлюцинация (подмена закона)" },
            { type: "discord", label: "Разлад (саботаж доверия)" },
          ].forEach((opt) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "btn btn-warm btn-xs";
            b.textContent = opt.label;
            b.addEventListener("click", async () => {
              try {
                const res = await apiFetch(`/api/chains/${c.id}/links/${l.step_index}/repair`, {
                  method: "POST",
                  body: JSON.stringify({ claimed_type: opt.type, repair_note: "" }),
                });
                state.openStrikeStep = null;
                showToast(res.message);
                await loadWorld(c.id);
              } catch (err) {
                showToast(err.message);
              }
            });
            row.appendChild(b);
          });
          article.appendChild(row);
        }
      }

      els.linksFeed.appendChild(article);
    });

    // 3. Карточки-развилки и форма хода
    const canPlay = c.status === "active" && c.joined_by_player;
    els.linkForm.classList.toggle("hidden", !canPlay);
    els.btnAdvanceStep.classList.toggle("hidden", !canPlay);
    els.btnEnterResonance.classList.toggle("hidden", !(canPlay && c.links.length >= 3));

    if (canPlay) {
      els.moveCards.innerHTML = "";
      (c.tactical_moves || []).forEach((m) => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = `move-card ${state.selectedMoveType === m.id ? "selected" : ""}`;
        card.innerHTML = `
          <div class="move-card-top">
            <strong>${escapeHtml(m.label)}</strong>
            <span class="move-effect">${escapeHtml(m.effect)}</span>
          </div>
          <span class="move-desc">${escapeHtml(m.summary)}</span>
        `;
        card.addEventListener("click", () => {
          state.selectedMoveType = m.id;
          els.inputLinkContent.value = m.draft;
          els.inputLinkContent.focus();
          els.moveCards.querySelectorAll(".move-card").forEach((el) => el.classList.remove("selected"));
          card.classList.add("selected");
        });
        els.moveCards.appendChild(card);
      });
    }

    // 4. Совет Резонанса
    const isVoting = c.status === "voting";
    els.resonanceForm.classList.toggle("hidden", !isVoting);
    if (isVoting) {
      els.resonanceOptions.innerHTML = c.links
        .map((l, i) => {
          const disabledAi = l.is_you ? "disabled" : "";
          const precheckAi = l.is_repaired && !l.is_you ? "checked" : "";
          return `
            <div class="res-row">
              <div>
                <strong class="link-mask">${escapeHtml(l.mask_label)}</strong>
                ${l.is_you ? '<span class="link-tag">Вы</span>' : ""}
                <div class="res-preview">${escapeHtml(l.content.slice(0, 78))}…</div>
              </div>
              <div class="res-controls">
                <label><input type="checkbox" name="suspected_ai" value="${l.step_index}" ${disabledAi} ${precheckAi} /><span>ИИ</span></label>
                <label><input type="radio" name="best_human" value="${l.step_index}" ${i === 0 ? "checked" : ""} /><span>Живое</span></label>
              </div>
            </div>`;
        })
        .join("");
    }

    // 5. Вердикт
    if (c.revealed) {
      els.verdictPanel.classList.remove("hidden");
      els.verdictPanel.classList.toggle("victory", Boolean(c.human_victory));
      const accPct = Math.round((c.detection_accuracy || 0) * 100);
      els.verdictPanel.innerHTML = `
        <h3>${c.human_victory ? "Связь пробуждена" : "Спящий узел"}</h3>
        <div style="font-size:13px; color:var(--text-muted);">
          Точность детекции: <strong>${accPct}%</strong> · Целостность: <strong>${Math.round(c.coherence_score)}%</strong> · Поле: <strong>${c.total_energy}</strong>
        </div>
      `;
    } else {
      els.verdictPanel.classList.add("hidden");
    }
  }

  function renderLinksTab(c) {
    els.curatorTotal.textContent = `★ ${c.curator.score.toFixed(1)}`;
    els.curOrig.textContent = Math.round(c.curator.originality);
    els.curLogic.textContent = Math.round(c.curator.logic);
    els.curEng.textContent = Math.round(c.curator.engagement);
    els.curatorNote.textContent = c.curator.note || "";
    els.boostMeta.textContent = `Подпитка людей: +${c.human_energy_boost} (×${c.human_boost_count})`;
    els.mgCounter.textContent = `${c.tasks_completed || 0} выполнено`;

    // Исходящие [[ссылки]]
    els.wikilinksOutgoing.innerHTML = "";
    const refs = c.rag_context_refs || [];
    refs.forEach((r) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "wikilink-btn";
      b.innerHTML = `<span>[[${escapeHtml(r.title)}]]</span><span class="wikilink-kind">RAG · ${r.similarity_pct}%</span>`;
      b.addEventListener("click", () => {
        if (state.graph) state.graph.focusNode(r.chain_id);
        selectChain(r.chain_id);
      });
      els.wikilinksOutgoing.appendChild(b);
    });

    // Входящие backlinks
    els.wikilinksIncoming.innerHTML = "";
    const backlinks = c.backlinks || [];
    backlinks.forEach((bl) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "wikilink-btn";
      const labelKind = bl.kind === "branch" ? "← Ветвь" : bl.kind === "rag" ? "← RAG" : "← Связь";
      b.innerHTML = `<span>[[${escapeHtml(bl.title)}]]</span><span class="wikilink-kind">${labelKind}</span>`;
      b.addEventListener("click", () => {
        if (state.graph) state.graph.focusNode(bl.chain_id);
        selectChain(bl.chain_id);
      });
      els.wikilinksIncoming.appendChild(b);
    });

    if (!refs.length && !backlinks.length) {
      els.wikilinksOutgoing.innerHTML = `<div style="font-size:12px; color:var(--text-subtle);">Пока нет перекрёстных ссылок.</div>`;
    }

    const laws = c.all_logic_laws || [];
    if (laws.length) {
      els.lawsBox.classList.remove("hidden");
      els.lawsList.innerHTML = laws.map((l) => `<li>${escapeHtml(l)}</li>`).join("");
    } else {
      els.lawsBox.classList.add("hidden");
    }
  }

  async function loadMinigame(chainId) {
    try {
      const mg = await apiFetch(`/api/chains/${chainId}/minigame`);
      state.currentMinigame = mg;
      els.mgTitle.textContent = mg.title;
      els.mgInstruction.textContent = mg.instruction;
      els.mgCounter.textContent = `${mg.tasks_completed || 0} выполнено`;
      els.mgOptions.innerHTML = "";
      mg.options.forEach((opt) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "mg-option-btn";
        b.textContent = `${opt.index + 1}. ${opt.text}`;
        b.addEventListener("click", async () => {
          try {
            const res = await apiFetch(`/api/chains/${chainId}/minigame/solve`, {
              method: "POST",
              body: JSON.stringify({ selected_index: opt.index }),
            });
            showToast(res.message);
            await loadWorld(res.chain.id);
            await loadMinigame(res.chain.id);
          } catch (err) {
            showToast(err.message);
          }
        });
        els.mgOptions.appendChild(b);
      });
    } catch (_) {}
  }

  function renderChainTab(c) {
    const links = c.links || [];
    els.blockStrip.innerHTML = "";

    links.forEach((l, idx) => {
      if (idx > 0) {
        const conn = document.createElement("div");
        const tamperedStep = state.tamperReport && state.tamperReport.steps[idx];
        conn.className = `block-connector ${tamperedStep && tamperedStep.status !== "intact" ? "broken" : ""}`;
        els.blockStrip.appendChild(conn);
      }

      const slices = (l.crypto.routing_audit && l.crypto.routing_audit.slices) || {};
      const sliceVals = Object.values(slices);
      const tamperedInfo = state.tamperReport && state.tamperReport.steps[idx];
      const isTampered = tamperedInfo && tamperedInfo.status !== "intact";
      const isVerified = !isTampered && state.verifiedSteps.has(l.step_index);

      const cap = document.createElement("button");
      cap.type = "button";
      cap.className = [
        "block-capsule",
        state.selectedBlockStep === l.step_index ? "selected" : "",
        isVerified ? "verified-wave" : "",
        isTampered ? "tampered-block" : "",
      ].filter(Boolean).join(" ");

      const badge = isTampered
        ? (tamperedInfo.status === "tampered" ? "ПОДМЕНА" : "РАЗРЫВ")
        : isVerified
        ? "Ed25519 ✓"
        : l.parallel_role === "seeker"
        ? "Искатель"
        : "Резонатор";

      cap.innerHTML = `
        <div class="block-cap-top"><span>#${l.step_index}</span><span>${badge}</span></div>
        <div class="block-cap-hash">${(isTampered ? tamperedInfo.recomputed_hash : l.crypto.link_hash.slice(0, 14))}…</div>
        <div class="block-dna-bar">
          ${(sliceVals.length ? sliceVals : ["1a2b", "3c4d", "5e6f", "7a8b"])
            .map((s, i) => `<span class="dna-seg" style="background:${isTampered ? "var(--coral-alert)" : sliceToOrganicColor(s, i)}"></span>`)
            .join("")}
        </div>
        <div class="block-cap-foot"><span>${escapeHtml(l.mask_label)}</span><span>P:${l.crypto.parallel_hash.slice(0, 5)}</span></div>
      `;
      cap.addEventListener("click", () => {
        state.selectedBlockStep = l.step_index;
        renderChainTab(c);
      });
      els.blockStrip.appendChild(cap);
    });

    const selectedLink = links.find((l) => l.step_index === state.selectedBlockStep) || links[0];
    if (!selectedLink) {
      els.blockDetailCard.classList.add("hidden");
      return;
    }

    els.blockDetailCard.classList.remove("hidden");
    const nextXor =
      (selectedLink.crypto.routing_audit && selectedLink.crypto.routing_audit.next_conductor_xor) || {};
    const candidatesTable = nextXor.candidates_table || [];
    const tamperStep =
      state.tamperReport &&
      state.tamperReport.steps.find((s) => s.step_index === selectedLink.step_index);

    els.blockDetailCard.innerHTML = `
      ${
        tamperStep && tamperStep.status !== "intact"
          ? `<div class="verify-banner danger" style="margin:0 0 10px;">
               <strong>${tamperStep.status === "tampered" ? "Точка подмены" : "Каскадный разрыв"}</strong> · ${tamperStep.original_hash}… ≠ ${tamperStep.recomputed_hash}…
             </div>`
          : ""
      }
      <div class="block-detail-grid">
        <div><strong>PrevHash:</strong> ${selectedLink.crypto.prev_hash}</div>
        <div><strong>Commit:</strong> ${selectedLink.crypto.content_commit}</div>
        <div><strong>Parallel:</strong> ${selectedLink.crypto.parallel_hash}</div>
        <div><strong>LinkHash:</strong> ${selectedLink.crypto.link_hash}</div>
        <div><strong>Ed25519:</strong> ${selectedLink.crypto.signature_hex.slice(0, 52)}…</div>
      </div>
      ${
        candidatesTable.length
          ? `<table class="xor-table">
               <thead><tr><th>Узел</th><th>Срез</th><th>XOR</th><th>Роль</th></tr></thead>
               <tbody>
                 ${candidatesTable
                   .map(
                     (r) => `<tr class="${r.selected ? "xor-winner" : ""}">
                       <td>${r.ephemeral_short}…</td>
                       <td>${r.candidate_slice}</td>
                       <td>${r.xor_distance}</td>
                       <td>${r.selected ? "Выбран" : "Резерв"}</td>
                     </tr>`
                   )
                   .join("")}
               </tbody>
             </table>`
          : ""
      }
    `;
  }

  async function handleJoinChain(chainId, answerIndex) {
    try {
      const res = await apiFetch(`/api/chains/${chainId}/join`, {
        method: "POST",
        body: JSON.stringify({ answer_index: answerIndex }),
      });
      showToast(res.message);
      if (res.joined) {
        await loadWorld(res.chain.id);
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  // --- Event Wiring ---

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // Profile drawer
  function openProfileDrawer() {
    els.profileBackdrop.classList.remove("hidden");
    els.profileDrawer.classList.remove("hidden");
  }
  function closeProfileDrawer() {
    els.profileBackdrop.classList.add("hidden");
    els.profileDrawer.classList.add("hidden");
  }
  els.btnOpenProfile.addEventListener("click", openProfileDrawer);
  els.btnCloseProfile.addEventListener("click", closeProfileDrawer);
  els.profileBackdrop.addEventListener("click", closeProfileDrawer);
  els.profEphemeral.addEventListener("click", () => {
    if (!state.world) return;
    navigator.clipboard && navigator.clipboard.writeText(state.world.player.ephemeral_hash).catch(() => {});
    showToast("Эфемерный хеш скопирован");
  });

  // Graph controls & filters
  els.characterFilter.addEventListener("change", () => {
    state.filterCharacterId = els.characterFilter.value;
    applyGraphAndListFilters();
  });
  els.filterIsolate.addEventListener("change", () => {
    state.filterIsolate = els.filterIsolate.checked;
    applyGraphAndListFilters();
  });
  els.graphSearch.addEventListener("input", () => {
    state.searchQuery = els.graphSearch.value;
    applyGraphAndListFilters();
  });
  els.sortSelect.addEventListener("change", async () => {
    state.sortBy = els.sortSelect.value;
    await loadWorld(state.selectedChainId);
  });
  els.btnZoomIn.addEventListener("click", () => state.graph && state.graph.zoomBy(1.2));
  els.btnZoomOut.addEventListener("click", () => state.graph && state.graph.zoomBy(0.82));
  els.btnZoomReset.addEventListener("click", () => state.graph && state.graph.resetView());

  // Background pulse
  els.btnBgPulseNow.addEventListener("click", async () => {
    els.btnBgPulseNow.disabled = true;
    try {
      const res = await apiFetch("/api/background/pulse", { method: "POST" });
      await loadWorld(res.chain_id || state.selectedChainId);
      if (res.chain_id && state.graph) state.graph.focusNode(res.chain_id);
      showToast(res.message);
    } catch (err) {
      showToast(err.message);
    } finally {
      els.btnBgPulseNow.disabled = false;
    }
  });
  els.btnBgToggle.addEventListener("click", async () => {
    const enabled = !(state.world && state.world.background_pulse && state.world.background_pulse.enabled);
    try {
      await apiFetch("/api/background/toggle", { method: "POST", body: JSON.stringify({ enabled }) });
      await loadWorld(state.selectedChainId);
    } catch (err) {
      showToast(err.message);
    }
  });

  // Links & Minigame
  els.btnBoostEnergy.addEventListener("click", async () => {
    if (!state.activeChain) return;
    try {
      const res = await apiFetch(`/api/chains/${state.activeChain.id}/boost`, { method: "POST" });
      await loadWorld(res.chain.id);
      showToast(res.message);
    } catch (err) {
      showToast(err.message);
    }
  });
  els.btnLoadMinigame.addEventListener("click", () => state.activeChain && loadMinigame(state.activeChain.id));

  // Verify wave & Tamper Lab
  els.btnVerifyWave.addEventListener("click", async () => {
    if (!state.activeChain) return;
    state.tamperReport = null;
    els.btnTamperReset.classList.add("hidden");
    state.verifiedSteps = new Set();
    renderChainTab(state.activeChain);
    try {
      const report = await apiFetch(`/api/chains/${state.activeChain.id}/verify`);
      for (const item of report.details) {
        if (item.is_valid) {
          state.verifiedSteps.add(item.step_index);
          state.selectedBlockStep = item.step_index;
          renderChainTab(state.activeChain);
          await new Promise((r) => setTimeout(r, 200));
        }
      }
      els.blockchainStatusBar.classList.remove("hidden", "danger");
      els.blockchainStatusBar.textContent = report.all_valid
        ? `✓ Проверено ${report.links_checked} блоков: Commit, ParallelHash, Ed25519`
        : "Обнаружено нарушение целостности";
    } catch (err) {
      showToast(err.message);
    }
  });
  els.btnTamperLab.addEventListener("click", async () => {
    if (!state.activeChain) return;
    try {
      const report = await apiFetch(`/api/chains/${state.activeChain.id}/tamper-test?step_index=0`);
      state.tamperReport = report;
      state.selectedBlockStep = 0;
      els.btnTamperReset.classList.remove("hidden");
      renderChainTab(state.activeChain);
      els.blockchainStatusBar.classList.remove("hidden");
      els.blockchainStatusBar.classList.add("danger");
      els.blockchainStatusBar.textContent = `Подмена в #0 разорвала ${report.broken_blocks_count} блока(ов)`;
    } catch (err) {
      showToast(err.message);
    }
  });
  els.btnTamperReset.addEventListener("click", () => {
    state.tamperReport = null;
    els.btnTamperReset.classList.add("hidden");
    els.blockchainStatusBar.classList.add("hidden");
    renderChainTab(state.activeChain);
  });

  // Gameplay composer
  els.btnAdvanceStep.addEventListener("click", async () => {
    if (!state.activeChain) return;
    els.btnAdvanceStep.disabled = true;
    try {
      const updated = await apiFetch(`/api/chains/${state.activeChain.id}/advance`, { method: "POST" });
      await playBlockForgeAnimation(updated.links[updated.links.length - 1]);
      await loadWorld(updated.id);
    } catch (err) {
      showToast(err.message);
    } finally {
      els.btnAdvanceStep.disabled = false;
    }
  });
  els.btnEnterResonance.addEventListener("click", () => {
    if (!state.activeChain) return;
    state.activeChain.status = "voting";
    renderPlayTab(state.activeChain);
  });
  els.linkForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.activeChain) return;
    const btn = document.getElementById("btn-submit-link");
    btn.disabled = true;
    try {
      const updated = await apiFetch(`/api/chains/${state.activeChain.id}/links`, {
        method: "POST",
        body: JSON.stringify({
          content: els.inputLinkContent.value,
          new_law: els.inputLinkLaw.value || null,
          relay_note: els.inputLinkRelay.value,
          parallel_whisper: els.inputLinkParallel.value || null,
          auto_advance_bots: true,
          move_type: state.selectedMoveType,
        }),
      });
      els.linkForm.reset();
      state.selectedMoveType = "custom";
      await playBlockForgeAnimation(updated.links[updated.links.length - 1]);
      await loadWorld(updated.id);
      showToast("Ход записан в NeuroChain");
    } catch (err) {
      showToast(err.message);
    } finally {
      btn.disabled = false;
    }
  });
  els.resonanceForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.activeChain) return;
    try {
      const suspected = Array.from(
        els.resonanceForm.querySelectorAll('input[name="suspected_ai"]:checked')
      ).map((el) => Number(el.value));
      const bestEl = els.resonanceForm.querySelector('input[name="best_human"]:checked');
      const res = await apiFetch(`/api/chains/${state.activeChain.id}/resonance`, {
        method: "POST",
        body: JSON.stringify({
          suspected_ai_steps: suspected,
          best_human_step: bestEl ? Number(bestEl.value) : 0,
          reasoning_note: els.inputResonanceNote.value,
        }),
      });
      els.inputResonanceNote.value = "";
      await loadWorld(res.chain.id);
      showToast(res.verdict_message);
    } catch (err) {
      showToast(err.message);
    }
  });

  // Presence modal
  async function drawPresence() {
    const ch = await apiFetch("/api/presence/draw");
    state.currentPresence = ch;
    els.presenceCategory.textContent = ch.category;
    els.presenceTitle.textContent = ch.title;
    els.presenceAction.textContent = ch.action_prompt;
    els.presenceNote.value = "";
  }
  els.btnOpenPresence.addEventListener("click", async () => {
    try {
      await drawPresence();
      els.presenceModal.classList.remove("hidden");
    } catch (err) {
      showToast(err.message);
    }
  });
  els.btnClosePresence.addEventListener("click", () => els.presenceModal.classList.add("hidden"));
  els.presenceModal.addEventListener("click", (e) => {
    if (e.target === els.presenceModal) els.presenceModal.classList.add("hidden");
  });
  els.btnPresenceAnother.addEventListener("click", () => drawPresence().catch((e) => showToast(e.message)));

  async function finishPresence(weave) {
    if (!state.currentPresence) return;
    try {
      const res = await apiFetch("/api/presence/complete", {
        method: "POST",
        body: JSON.stringify({
          challenge_id: state.currentPresence.id,
          personal_note: els.presenceNote.value,
        }),
      });
      els.presenceModal.classList.add("hidden");
      await loadWorld(state.selectedChainId);
      if (weave && state.activeChain && state.activeChain.status === "active" && state.activeChain.joined_by_player) {
        switchTab("play");
        els.inputLinkContent.value = res.woven_text;
        els.inputLinkContent.focus();
      }
      showToast("+2 ⚡ · Момент настоящего зафиксирован");
    } catch (err) {
      showToast(err.message);
    }
  }
  els.btnPresenceDone.addEventListener("click", () => finishPresence(false));
  els.btnPresenceWeave.addEventListener("click", () => finishPresence(true));

  // Spark modal
  els.btnOpenSpark.addEventListener("click", () => els.sparkModal.classList.remove("hidden"));
  els.btnCloseSpark.addEventListener("click", () => els.sparkModal.classList.add("hidden"));
  els.sparkModal.addEventListener("click", (e) => {
    if (e.target === els.sparkModal) els.sparkModal.classList.add("hidden");
  });
  els.btnShuffleStarters.addEventListener("click", () => {
    const list = (state.world && state.world.interactive_starters) || [];
    if (list.length) applyStarter(list[Math.floor(Math.random() * list.length)]);
  });
  els.sparkForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btn-create-spark");
    btn.disabled = true;
    try {
      const created = await apiFetch("/api/chains", {
        method: "POST",
        body: JSON.stringify({
          title: els.sparkTitle.value,
          story_format: els.sparkFormat.value,
          range_spec: els.sparkRange.value,
          content: els.sparkContent.value,
          logic_laws: els.sparkLaw.value ? [els.sparkLaw.value] : [],
          relay_note: els.sparkRelay.value,
          target_length: Number(els.sparkLength.value),
          auto_advance_bots: true,
        }),
      });
      els.sparkForm.reset();
      els.sparkModal.classList.add("hidden");
      await playBlockForgeAnimation(created.links[0]);
      await loadWorld(created.id);
      if (state.graph) state.graph.focusNode(created.id);
      switchTab("play");
      showToast(created.parent_chain_id ? `Создана RAG-ветвь (${created.synchronicity_score}%)` : "Новая Искра запущена");
    } catch (err) {
      showToast(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // Boot Obsidian graph & load world
  state.graph = new window.ObsidianGraph(els.canvas, els.tooltip, {
    onSelect: (chainId) => selectChain(chainId),
  });

  loadWorld().catch((err) => showToast(err.message));

  setInterval(() => {
    if (
      document.visibilityState === "visible" &&
      state.world &&
      state.world.background_pulse &&
      state.world.background_pulse.enabled
    ) {
      apiFetch(`/api/world?sort_by=${encodeURIComponent(state.sortBy)}`)
        .then((fresh) => {
          state.world = fresh;
          renderTopbarAndProfile();
          renderCharacterFilterOptions();
          renderBackgroundChip();
          if (state.graph) state.graph.setData(fresh.chains, fresh.graph_edges || []);
          applyGraphAndListFilters();
        })
        .catch(() => {});
    }
  }, 25000);
})();
