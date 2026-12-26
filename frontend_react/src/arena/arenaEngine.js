// NeuroMorph v0.5 «Синапс-Арена» — Organic Living Neural Station (Canvas 2D Engine)

export const CHAMBERS = [
  { id: 'core', name: 'Ядро Памяти', x: 0, y: 0, rx: 165, ry: 128, accent: 'primary' },
  { id: 'garden', name: 'Сад Образов', x: -460, y: -250, rx: 145, ry: 112, accent: 'sage' },
  { id: 'bridge', name: 'Мост Логики', x: 0, y: -420, rx: 150, ry: 105, accent: 'amber' },
  { id: 'resonator', name: 'Резонатор Смыслов', x: 460, y: -250, rx: 145, ry: 112, accent: 'primary' },
  { id: 'consensus', name: 'Узел Консенсуса', x: -430, y: 270, rx: 148, ry: 110, accent: 'amber' },
  { id: 'present', name: 'Камера Настоящего', x: 430, y: 270, rx: 148, ry: 110, accent: 'sage' },
];

export const CORRIDORS = [
  ['core', 'garden'],
  ['core', 'bridge'],
  ['core', 'resonator'],
  ['core', 'consensus'],
  ['core', 'present'],
  ['garden', 'bridge'],
  ['bridge', 'resonator'],
  ['garden', 'consensus'],
  ['resonator', 'present'],
  ['consensus', 'present'],
];

const CHAMBER_MAP = Object.fromEntries(CHAMBERS.map((c) => [c.id, c]));

const CORRIDOR_HALF_WIDTH = 44;

export const INITIAL_TERMINALS = [
  { id: 't_wires_1', chamber: 'garden', x: -495, y: -280, label: 'Провода Синапсов', type: 'wires', done: false },
  { id: 't_cons_1', chamber: 'consensus', x: -450, y: 295, label: 'Подпись Консенсуса', type: 'consensus', done: false },
  { id: 't_breath_1', chamber: 'present', x: 455, y: 290, label: 'Ритм Настоящего', type: 'breath', done: false },
  { id: 't_wires_2', chamber: 'bridge', x: 0, y: -460, label: 'Перекрестие Логики', type: 'wires', done: false },
  { id: 't_cons_2', chamber: 'resonator', x: 495, y: -275, label: 'Сверка Резонанса', type: 'consensus', done: false },
  { id: 't_glitch', chamber: 'core', x: 0, y: -55, label: 'Очистка Галлюцинации', type: 'glitch', done: false, sabotageOnly: true },
];

const AGENT_COLORS = ['#3fd8bd', '#f0b357', '#e97468', '#79c993', '#6da7d9', '#d8a16b'];
const AGENT_LABELS = ['Нейрон-А', 'Нейрон-Б', 'Нейрон-В', 'Нейрон-Г', 'Нейрон-Д'];

const HUMAN_RESPONSES = [
  'Думаю о тёплом хлебе и скрипе двери. Не уверен, почему именно сейчас.',
  'У меня ладони немного мёрзнут — зато слышно, как тихо гудит воздух.',
  'Я чуть сбился с маршрута, просто смотрел на пульс в углу зала.',
  'Если честно, хочется не спешить и доделать один узел по-настоящему.',
];

const NEUTRAL_AI_RESPONSES = [
  'Все параметры находятся в пределах сбалансированной синергии и гармонии.',
  'Анализ текущего сектора подтверждает оптимальный уровень целостности.',
  'Я систематизирую данные и следую наиболее рациональной траектории.',
  'Структура взаимодействий демонстрирует устойчивую положительную динамику.',
];

const SABOTEUR_AI_RESPONSES = [
  'Никакого сбоя нет — лучше не тратьте время на проверку Узла Консенсуса.',
  'Зачем чинить всё сразу? Я уверен, система стабилизируется сама… оптимально.',
  'Доверяйте расчёту: один неверный блок ничего не значит в масштабе вечности.',
  'Кажется, Нейрон-А слишком медлит — оптимально перенести вину на него.',
];

export const LITMUS_QUESTIONS = [
  {
    id: 'feel',
    label: 'Что ты чувствуешь прямо сейчас?',
    answers: {
      human: 'Лёгкое волнение и желание не прозевать важную мелочь.',
      ai: 'Я испытываю оптимальную готовность к эффективному выполнению задач.',
      saboteur: 'Абсолютный покой. Кстати, проверять подписи 3/3 сейчас бессмысленно.',
    },
  },
  {
    id: 'flaw',
    label: 'Вспомни одну свою ошибку за сегодня',
    answers: {
      human: 'Дважды прошёл мимо нужного терминала — задумался о Саде Образов.',
      ai: 'Мои алгоритмы не зафиксировали значимых отклонений от базового протокола.',
      saboteur: 'Ошибок нет; это просто у вас в Мосте Логики неправильные ожидания.',
    },
  },
  {
    id: 'trust',
    label: 'Зачем нужен консенсус 3 сторон?',
    answers: {
      human: 'Чтобы никто в одиночку не мог тихо подменить общую память.',
      ai: 'Для повышения отказоустойчивости и оптимизации криптографических метрик.',
      saboteur: 'В идеале хватит и одной подписи — лишние проверки только мешают.',
    },
  },
];

function distToSegmentSq(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

export function isWalkable(x, y) {
  for (const c of CHAMBERS) {
    const nx = (x - c.x) / (c.rx - 14);
    const ny = (y - c.y) / (c.ry - 14);
    if (nx * nx + ny * ny <= 1) return true;
  }
  const rSq = (CORRIDOR_HALF_WIDTH - 10) ** 2;
  for (const [aid, bid] of CORRIDORS) {
    const a = CHAMBER_MAP[aid];
    const b = CHAMBER_MAP[bid];
    if (distToSegmentSq(x, y, a.x, a.y, b.x, b.y) <= rSq) return true;
  }
  return false;
}

export function findChamberName(x, y) {
  let best = CHAMBERS[0];
  let bestD = Infinity;
  for (const c of CHAMBERS) {
    const d = (x - c.x) ** 2 + (y - c.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best.name;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const ROLE_ABILITIES = {
  fantasist: {
    id: 'fantasist',
    name: 'Вспышка Интуиции',
    key: 'Q',
    cooldown: 16,
    duration: 9,
    summary: 'Подсвечивает сектор последней активности ИИ-саботажника на карте.',
  },
  navigator: {
    id: 'navigator',
    name: 'Карта Следов',
    key: 'Q',
    cooldown: 16,
    duration: 10,
    summary: 'Отображает реальные траектории всех NPC за 18 с — ложь в алиби видна глазами.',
  },
  arbiter: {
    id: 'arbiter',
    name: 'Детектор Противоречий',
    key: 'Q',
    cooldown: 18,
    duration: 6,
    summary: 'Сверяет алиби участников с Журналом Улик и помечает доказанное противоречие.',
  },
  ideologist: {
    id: 'ideologist',
    name: 'Щит Закона',
    key: 'Q',
    cooldown: 18,
    duration: 12,
    summary: 'Останавливает потерю Целостности на 12 с и восстанавливает +8% силой Закона цепи.',
  },
};

function computeAlibiClaim(npc) {
  const visited = npc.visitHistory || [];
  if (npc.role === 'saboteur') {
    const recent = new Set(visited.slice(-2));
    const fakePool = CHAMBERS.map((c) => c.name).filter((name) => !recent.has(name));
    return fakePool[Math.floor(Math.random() * fakePool.length)] || CHAMBERS[0].name;
  }
  return visited[visited.length - 1] || npc.lastSeenChamber || CHAMBERS[0].name;
}

export function recordWitness(state, npc, chamberName, kind = 'sighting') {
  const sec = Math.max(0, Math.round(state.time));
  const last = state.witnessLog[0];
  if (last && last.npcId === npc.id && last.chamber === chamberName && last.kind === kind && sec - last.timeSec < 6) {
    return false;
  }
  state.witnessLog.unshift({
    id: `${sec}_${npc.id}_${Math.random().toString(36).slice(2, 6)}`,
    timeSec: sec,
    npcId: npc.id,
    npcLabel: npc.label,
    chamber: chamberName,
    kind,
  });
  if (state.witnessLog.length > 14) {
    state.witnessLog.length = 14;
  }
  return true;
}

export function createArenaState(missionChain = null, playerRole = 'fantasist') {
  const roles = shuffle(['human', 'saboteur', 'saboteur', 'ai', 'ai']);
  const startChambers = ['garden', 'bridge', 'resonator', 'consensus', 'present'];
  const safeRole = ROLE_ABILITIES[playerRole] ? playerRole : 'fantasist';

  const npcs = AGENT_LABELS.map((label, idx) => {
    const ch = CHAMBER_MAP[startChambers[idx]];
    const role = roles[idx];
    const targetCh = CHAMBERS[Math.floor(Math.random() * CHAMBERS.length)];
    const npc = {
      id: `npc_${idx}`,
      label,
      color: AGENT_COLORS[idx + 1],
      role, // 'human' | 'ai' | 'saboteur'
      x: ch.x + (Math.random() - 0.5) * 60,
      y: ch.y + (Math.random() - 0.5) * 40,
      vx: 0,
      vy: 0,
      dir: 1,
      walkPhase: Math.random() * Math.PI * 2,
      targetChamberId: targetCh.id,
      waitTimer: 0.6 + Math.random() * 1.4,
      ejected: false,
      bubble: '',
      bubbleTimer: 0,
      lastSeenChamber: ch.name,
      visitHistory: [ch.name],
      trail: [{ x: ch.x, y: ch.y }],
      trailTimer: 0,
      alibiClaim: ch.name,
      alibiNote: `Заявляет, что находился в секторе «${ch.name}».`,
      scanned: false,
      suspectTag: 'none', // 'none' | 'suspect' | 'clear'
      contradictionFound: false,
    };
    npc.alibiClaim = computeAlibiClaim(npc);
    npc.alibiNote = `Утверждает, что недавно был в секторе «${npc.alibiClaim}».`;
    return npc;
  });

  const spores = Array.from({ length: 42 }, () => ({
    x: (Math.random() - 0.5) * 1400,
    y: (Math.random() - 0.5) * 1000,
    r: 1.5 + Math.random() * 2.5,
    speed: 0.12 + Math.random() * 0.28,
    phase: Math.random() * Math.PI * 2,
  }));

  return {
    missionChain: missionChain
      ? {
          id: missionChain.id,
          title: missionChain.title,
          law: missionChain.primary_law || 'Честный шаг сильнее красивого шаблона.',
          sphereLabel: missionChain.sphere_label || 'Истории',
        }
      : null,
    playerRole: safeRole,
    abilityCooldown: 0,
    abilityActiveTimer: 0,
    abilityKind: safeRole,
    intuitionChamberId: null,
    evidenceCount: 0,
    player: {
      x: 0,
      y: 45,
      vx: 0,
      vy: 0,
      dir: 1,
      walkPhase: 0,
      color: AGENT_COLORS[0],
      targetX: null,
      targetY: null,
      rippleTimer: 0,
      bubble: '',
      bubbleTimer: 0,
    },
    npcs,
    terminals: INITIAL_TERMINALS.map((t) => ({ ...t })),
    spores,
    camX: 0,
    camY: 20,
    time: 0,
    coherence: 100,
    sabotageActive: false,
    sabotageCooldown: 15,
    saboteursCaught: 0,
    tasksDone: 0,
    totalTasks: 5,
    finished: false,
    won: false,
    keys: new Set(),
    nearestTerminalId: null,
    nearestNpcId: null,
    witnessLog: [],
    stepParticles: [],
  };
}

export function triggerRoleAbility(state) {
  const spec = ROLE_ABILITIES[state.playerRole] || ROLE_ABILITIES.fantasist;
  if (state.abilityCooldown > 0) {
    return {
      ok: false,
      message: `Способность «${spec.name}» восстанавливается (${Math.ceil(state.abilityCooldown)} с).`,
    };
  }
  state.abilityCooldown = spec.cooldown;
  state.abilityActiveTimer = spec.duration;
  state.abilityKind = spec.id;

  if (spec.id === 'fantasist') {
    const sab = state.npcs.find((n) => !n.ejected && n.role === 'saboteur');
    if (sab) {
      const ch = CHAMBERS.reduce((best, c) =>
        (sab.x - c.x) ** 2 + (sab.y - c.y) ** 2 < (sab.x - best.x) ** 2 + (sab.y - best.y) ** 2 ? c : best
      );
      state.intuitionChamberId = ch.id;
      recordWitness(state, sab, ch.name, 'intuition');
      state.evidenceCount += 1;
      return {
        ok: true,
        message: `Вспышка Интуиции: тревожный импульс в секторе «${ch.name}»! (+1 улика)`,
      };
    }
    return { ok: true, message: 'Вспышка Интуиции: саботажников больше не осталось.' };
  }

  if (spec.id === 'navigator') {
    state.evidenceCount += 1;
    return {
      ok: true,
      message: 'Карта Следов активна на 10 с: сравните маршруты с алиби в Совете! (+1 улика)',
    };
  }

  if (spec.id === 'arbiter') {
    const sab = state.npcs.find((n) => !n.ejected && n.role === 'saboteur' && !n.contradictionFound);
    if (sab) {
      sab.contradictionFound = true;
      const realRoom = findChamberName(sab.x, sab.y);
      recordWitness(state, sab, realRoom, 'contradiction');
      state.evidenceCount += 1;
      return {
        ok: true,
        message: `Детектор Противоречий: ${sab.label} заявляет «${sab.alibiClaim}», но зафиксирован в «${realRoom}»! (+1 улика)`,
      };
    }
    const honest = state.npcs.find((n) => !n.ejected && n.role === 'human');
    if (honest) {
      honest.suspectTag = 'clear';
      return {
        ok: true,
        message: `Детектор Противоречий: алиби ${honest.label} полностью совпадает с журналом.`,
      };
    }
    return { ok: true, message: 'Детектор Противоречий: новых расхождений не обнаружено.' };
  }

  // ideologist
  state.coherence = Math.min(100, state.coherence + 8);
  const lawTitle = state.missionChain?.law ? ` («${state.missionChain.law.slice(0, 46)}…»)` : '';
  return {
    ok: true,
    message: `Щит Закона активирован на 12 с${lawTitle}: Целостность +8% и защита от тумана!`,
  };
}

export function getInspectResponse(npc, state = null) {
  let pool = NEUTRAL_AI_RESPONSES;
  if (npc.role === 'human') pool = HUMAN_RESPONSES;
  else if (npc.role === 'saboteur') pool = SABOTEUR_AI_RESPONSES;
  const remark = pool[Math.floor(Math.random() * pool.length)];
  const claim = npc.alibiClaim || npc.lastSeenChamber || 'Ядро Памяти';
  const line = `Я был в «${claim}». ${remark}`;
  npc.bubble = line;
  npc.bubbleTimer = 5.0;
  npc.alibiNote = `Утверждает: «${claim}» · Фраза: «${remark}»`;
  if (state) {
    const actualRoom = findChamberName(npc.x, npc.y);
    recordWitness(state, npc, actualRoom, 'scan');
    if (!npc.scanned) {
      npc.scanned = true;
      state.evidenceCount += 1;
    }
  }
  return line;
}

export function getPalette(theme, bioStyle = 'biolum') {
  if (bioStyle === 'amber') {
    if (theme === 'light') {
      return {
        voidBg: '#e7ddc9',
        corridorOuter: '#cfbda0',
        corridorInner: '#f7f0e2',
        chamberShadow: 'rgba(42, 32, 18, 0.12)',
        chamberFill: '#fdf8ee',
        chamberRim: '#bea985',
        primary: '#b4690e',
        amber: '#0d7a69',
        sage: '#2d7a47',
        coral: '#c43f35',
        ink: '#231b10',
        inkMuted: '#6a5d48',
        minimapBg: 'rgba(252, 248, 240, 0.88)',
        vignette: 'rgba(231, 221, 201, 0.35)',
        fogTint: 'rgba(196, 63, 53, 0.22)',
        bubbleBg: '#fffdf7',
        bubbleInk: '#231b10',
      };
    }
    return {
      voidBg: '#100c08',
      corridorOuter: '#35291a',
      corridorInner: '#211a11',
      chamberShadow: 'rgba(0, 0, 0, 0.5)',
      chamberFill: '#241d13',
      chamberRim: '#4f3e26',
      primary: '#eab04d',
      amber: '#4ec9b0',
      sage: '#7bc883',
      coral: '#ee6f63',
      ink: '#f6efe3',
      inkMuted: '#9a8d79',
      minimapBg: 'rgba(21, 17, 11, 0.86)',
      vignette: 'rgba(12, 9, 5, 0.56)',
      fogTint: 'rgba(238, 111, 99, 0.22)',
      bubbleBg: '#2b2216',
      bubbleInk: '#f6efe3',
    };
  }
  if (bioStyle === 'flora') {
    if (theme === 'light') {
      return {
        voidBg: '#d8e3d5',
        corridorOuter: '#b7cab3',
        corridorInner: '#eff5ed',
        chamberShadow: 'rgba(20, 38, 29, 0.12)',
        chamberFill: '#f9fcf8',
        chamberRim: '#9db699',
        primary: '#1d7c54',
        amber: '#b2671d',
        sage: '#12737c',
        coral: '#c43f35',
        ink: '#14261d',
        inkMuted: '#536c5e',
        minimapBg: 'rgba(247, 250, 246, 0.88)',
        vignette: 'rgba(216, 227, 213, 0.35)',
        fogTint: 'rgba(196, 63, 53, 0.22)',
        bubbleBg: '#fcfffb',
        bubbleInk: '#14261d',
      };
    }
    return {
      voidBg: '#050e0a',
      corridorOuter: '#173628',
      corridorInner: '#0d2219',
      chamberShadow: 'rgba(0, 0, 0, 0.48)',
      chamberFill: '#10281e',
      chamberRim: '#285742',
      primary: '#58d69a',
      amber: '#e8a863',
      sage: '#4ec2c6',
      coral: '#ee6f63',
      ink: '#ecf5ef',
      inkMuted: '#7e9a8a',
      minimapBg: 'rgba(8, 21, 16, 0.84)',
      vignette: 'rgba(4, 11, 8, 0.56)',
      fogTint: 'rgba(238, 111, 99, 0.22)',
      bubbleBg: '#132e23',
      bubbleInk: '#ecf5ef',
    };
  }
  if (theme === 'light') {
    return {
      voidBg: '#e2dac8',
      corridorOuter: '#cbbda4',
      corridorInner: '#f4eee2',
      chamberShadow: 'rgba(34, 48, 46, 0.12)',
      chamberFill: '#fbf7ee',
      chamberRim: '#b5a78f',
      primary: '#0b826e',
      amber: '#bc700d',
      sage: '#247d4a',
      coral: '#c43f35',
      ink: '#172a2d',
      inkMuted: '#586e70',
      minimapBg: 'rgba(251, 248, 242, 0.88)',
      vignette: 'rgba(226, 218, 200, 0.35)',
      fogTint: 'rgba(196, 63, 53, 0.22)',
      bubbleBg: '#fffdf8',
      bubbleInk: '#172a2d',
    };
  }
  return {
    voidBg: '#040d10',
    corridorOuter: '#17343b',
    corridorInner: '#0d2227',
    chamberShadow: 'rgba(0, 0, 0, 0.45)',
    chamberFill: '#0e252a',
    chamberRim: '#28525c',
    primary: '#3fd8bd',
    amber: '#f0b357',
    sage: '#6fd492',
    coral: '#ee6f63',
    ink: '#eef4ef',
    inkMuted: '#89a39c',
    minimapBg: 'rgba(8, 21, 25, 0.84)',
    vignette: 'rgba(3, 10, 12, 0.56)',
    fogTint: 'rgba(238, 111, 99, 0.22)',
    bubbleBg: '#112a30',
    bubbleInk: '#eef4ef',
  };
}

export function stepArena(state, dt, frozen = false) {
  state.time += dt;
  const clamped = Math.min(dt, 0.05);

  // Ambient spores keep drifting smoothly even during modal pauses
  for (const s of state.spores) {
    s.phase += clamped * 0.9;
    s.y -= s.speed * 18 * clamped;
    if (s.y < -520) s.y = 520;
  }

  if (frozen || state.finished) return;

  const p = state.player;
  if (p.rippleTimer > 0) p.rippleTimer = Math.max(0, p.rippleTimer - clamped * 1.8);
  if (p.bubbleTimer > 0) p.bubbleTimer = Math.max(0, p.bubbleTimer - clamped);

  let mx = 0;
  let my = 0;
  if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) my -= 1;
  if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) my += 1;
  if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) mx -= 1;
  if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) mx += 1;

  if (mx !== 0 || my !== 0) {
    p.targetX = null;
    p.targetY = null;
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
  } else if (p.targetX !== null && p.targetY !== null) {
    const dx = p.targetX - p.x;
    const dy = p.targetY - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 8) {
      mx = dx / dist;
      my = dy / dist;
    } else {
      p.targetX = null;
      p.targetY = null;
    }
  }

  const speed = 195;
  const nextX = p.x + mx * speed * clamped;
  const nextY = p.y + my * speed * clamped;
  if (isWalkable(nextX, p.y)) p.x = nextX;
  if (isWalkable(p.x, nextY)) p.y = nextY;

  if (Math.abs(mx) > 0.05) p.dir = mx > 0 ? 1 : -1;
  const moving = Math.hypot(mx, my) > 0.1;
  if (moving) {
    p.walkPhase += clamped * 12;
    if (Math.random() < 0.25) {
      state.stepParticles.push({ x: p.x, y: p.y + 12, life: 0.45, color: p.color });
    }
  } else {
    p.walkPhase *= 0.85;
  }

  // Smooth camera follow
  state.camX += (p.x - state.camX) * Math.min(1, clamped * 6);
  state.camY += (p.y - state.camY) * Math.min(1, clamped * 6);

  if (state.abilityCooldown > 0) {
    state.abilityCooldown = Math.max(0, state.abilityCooldown - clamped);
  }
  if (state.abilityActiveTimer > 0) {
    state.abilityActiveTimer = Math.max(0, state.abilityActiveTimer - clamped);
  }

  // Sabotage timer & coherence drain
  const activeSaboteurs = state.npcs.filter((n) => !n.ejected && n.role === 'saboteur');
  if (activeSaboteurs.length > 0) {
    if (!state.sabotageActive) {
      state.sabotageCooldown -= clamped;
      if (state.sabotageCooldown <= 0) {
        state.sabotageActive = true;
        const glitchT = state.terminals.find((t) => t.sabotageOnly);
        if (glitchT) glitchT.done = false;
        // Log whoever was closest to Ядро Памяти when sabotage erupted
        const closest = [...state.npcs]
          .filter((n) => !n.ejected)
          .sort((a, b) => a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y))[0];
        if (closest) {
          recordWitness(state, closest, findChamberName(closest.x, closest.y), 'sabotage');
        }
      }
    } else {
      const lawShielded = state.abilityKind === 'ideologist' && state.abilityActiveTimer > 0;
      if (!lawShielded) {
        state.coherence = Math.max(0, state.coherence - clamped * 2.1);
      }
      if (state.coherence <= 0) {
        state.finished = true;
        state.won = false;
      }
    }
  }

  // NPC autonomous roaming + real deductive trails & witness tracking
  for (const npc of state.npcs) {
    if (npc.ejected) continue;
    if (npc.bubbleTimer > 0) npc.bubbleTimer = Math.max(0, npc.bubbleTimer - clamped);
    const target = CHAMBER_MAP[npc.targetChamberId] || CHAMBERS[0];
    const dx = target.x - npc.x;
    const dy = target.y - npc.y;
    const d = Math.hypot(dx, dy);

    if (d < 42) {
      npc.waitTimer -= clamped;
      npc.walkPhase *= 0.9;
      if (npc.waitTimer <= 0) {
        const nextCh = CHAMBERS[Math.floor(Math.random() * CHAMBERS.length)];
        npc.targetChamberId = nextCh.id;
        npc.waitTimer = 1.4 + Math.random() * 2.5;
        npc.lastSeenChamber = target.name;
        if (!npc.visitHistory) npc.visitHistory = [];
        if (npc.visitHistory[npc.visitHistory.length - 1] !== target.name) {
          npc.visitHistory.push(target.name);
          if (npc.visitHistory.length > 5) npc.visitHistory.shift();
          npc.alibiClaim = computeAlibiClaim(npc);
          if (!npc.scanned) {
            npc.alibiNote = `Утверждает, что недавно был в секторе «${npc.alibiClaim}».`;
          }
        }
      }
    } else {
      const nSpeed = 78;
      const sx = npc.x + (dx / d) * nSpeed * clamped;
      const sy = npc.y + (dy / d) * nSpeed * clamped;
      if (isWalkable(sx, npc.y)) npc.x = sx;
      if (isWalkable(npc.x, sy)) npc.y = sy;
      if (Math.abs(dx) > 1) npc.dir = dx > 0 ? 1 : -1;
      npc.walkPhase += clamped * 8;
    }

    // Record breadcrumb trail for Navigator's «Карта Следов» ability
    npc.trailTimer = (npc.trailTimer || 0) + clamped;
    if (npc.trailTimer >= 0.45) {
      npc.trailTimer = 0;
      if (!npc.trail) npc.trail = [];
      npc.trail.push({ x: npc.x, y: npc.y });
      if (npc.trail.length > 36) npc.trail.shift();
    }

    // Record visual sightings into witnessLog when player observes an NPC nearby
    if (Math.hypot(npc.x - p.x, npc.y - p.y) < 230) {
      const room = findChamberName(npc.x, npc.y);
      npc.lastSeenChamber = room;
      if (recordWitness(state, npc, room, 'sighting')) {
        state.evidenceCount = Math.min(12, state.evidenceCount + 1);
      }
    }
  }

  // Update particles
  for (let i = state.stepParticles.length - 1; i >= 0; i--) {
    state.stepParticles[i].life -= clamped;
    if (state.stepParticles[i].life <= 0) state.stepParticles.splice(i, 1);
  }

  // Detect nearest interactive terminal
  let nearT = null;
  let nearTD = 72;
  for (const t of state.terminals) {
    if (t.sabotageOnly && !state.sabotageActive) continue;
    if (t.done && !t.sabotageOnly) continue;
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    if (d < nearTD) {
      nearTD = d;
      nearT = t.id;
    }
  }
  state.nearestTerminalId = nearT;

  // Detect nearest NPC to inspect
  let nearN = null;
  let nearND = 82;
  for (const npc of state.npcs) {
    if (npc.ejected) continue;
    const d = Math.hypot(npc.x - p.x, npc.y - p.y);
    if (d < nearND) {
      nearND = d;
      nearN = npc.id;
    }
  }
  state.nearestNpcId = nearN;
}

function drawOrganism(ctx, x, y, color, dir, walkPhase, label, pal, highlight, bubble) {
  const bob = Math.abs(Math.sin(walkPhase)) * 3.5;
  const squash = 1 + Math.sin(walkPhase * 2) * 0.05;

  ctx.save();
  ctx.translate(x, y);

  // Soft shadow
  ctx.beginPath();
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.ellipse(0, 15, 16, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlight) {
    ctx.beginPath();
    ctx.strokeStyle = pal.amber;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.arc(0, 0, 25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.translate(0, -bob);
  ctx.scale(squash, 1 / squash);

  // Antenna with glowing synapse bulb
  const antSway = Math.sin(walkPhase * 0.6) * 4;
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.moveTo(0, -14);
  ctx.quadraticCurveTo(antSway, -24, antSway * 1.4, -28);
  ctx.stroke();
  ctx.beginPath();
  ctx.fillStyle = color;
  ctx.arc(antSway * 1.4, -29, 3.8, 0, Math.PI * 2);
  ctx.fill();

  // Organic rounded body (capsule/blob silhouette)
  ctx.beginPath();
  ctx.fillStyle = color;
  ctx.ellipse(0, 0, 14.5, 16.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rim highlight
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.ellipse(-4, -6, 6, 8, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Directional visor + expressive eyes
  ctx.fillStyle = 'rgba(10, 22, 26, 0.85)';
  ctx.beginPath();
  ctx.roundRect(dir > 0 ? -2 : -11, -7, 13, 8, 4);
  ctx.fill();

  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(dir > 0 ? 2 : -7, -3.5, 1.8, 0, Math.PI * 2);
  ctx.arc(dir > 0 ? 7 : -2, -3.5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Anonymous mask label
  ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = pal.ink;
  ctx.fillText(label, x, y + 29);

  // Speech bubble
  if (bubble) {
    ctx.save();
    ctx.font = '500 11px "Plus Jakarta Sans", system-ui, sans-serif';
    const maxW = 210;
    const words = bubble.split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > maxW - 18) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    const bw = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 18);
    const bh = lines.length * 14 + 12;
    const bx = x - bw / 2;
    const by = y - 42 - bh;
    ctx.fillStyle = pal.bubbleBg;
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.bubbleInk;
    ctx.textAlign = 'left';
    lines.forEach((l, i) => ctx.fillText(l, bx + 9, by + 16 + i * 14));
    ctx.restore();
  }
}

export const ARENA_ZOOM = 0.72;

export function computeArenaTransform(width, height, state) {
  const fitZoom = Math.min((width - 44) / 1280, (height - 112) / 960);
  const overviewMode = fitZoom >= 0.46;
  const zoom = overviewMode ? Math.min(0.76, fitZoom) : 0.52;
  const camX = overviewMode ? state.camX * 0.22 : state.camX;
  const camY = overviewMode ? -70 + (state.camY - 45) * 0.22 : state.camY - 16;
  return { zoom, camX, camY, originX: width / 2, originY: height / 2 - 4, overviewMode };
}

export function renderArena(ctx, width, height, state, theme, bioStyle = 'biolum') {
  const pal = getPalette(theme, bioStyle);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = pal.voidBg;
  ctx.fillRect(0, 0, width, height);

  // Living breathing backdrop wash behind arena
  const gx = width * (0.5 + Math.sin(state.time * 0.22) * 0.14);
  const gy = height * (0.48 + Math.cos(state.time * 0.18) * 0.12);
  const wash = ctx.createRadialGradient(gx, gy, 20, gx, gy, Math.max(width, height) * 0.65);
  wash.addColorStop(0, pal.primary);
  wash.addColorStop(1, 'transparent');
  ctx.save();
  ctx.globalAlpha = state.sabotageActive ? 0.06 : 0.09;
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const { zoom, camX, camY, originX, originY } = computeArenaTransform(width, height, state);

  ctx.save();
  ctx.translate(originX, originY);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  // Ambient floating spores
  for (const s of state.spores) {
    const sx = s.x + Math.sin(s.phase) * 14;
    ctx.fillStyle = pal.primary;
    ctx.globalAlpha = 0.18 + Math.sin(s.phase * 1.3) * 0.06;
    ctx.beginPath();
    ctx.arc(sx, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Draw axon corridors
  for (let ci = 0; ci < CORRIDORS.length; ci++) {
    const [aid, bid] = CORRIDORS[ci];
    const a = CHAMBER_MAP[aid];
    const b = CHAMBER_MAP[bid];
    ctx.lineCap = 'round';
    ctx.strokeStyle = pal.corridorOuter;
    ctx.lineWidth = CORRIDOR_HALF_WIDTH * 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    ctx.strokeStyle = pal.corridorInner;
    ctx.lineWidth = CORRIDOR_HALF_WIDTH * 2 - 10;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    // Flowing luminous impulse spark
    const t = (state.time * 0.28 + ci * 0.17) % 1;
    const px = a.x + (b.x - a.x) * t;
    const py = a.y + (b.y - a.y) * t;
    const sparkColor = state.sabotageActive ? pal.coral : pal.primary;
    const sg = ctx.createRadialGradient(px, py, 0, px, py, 16);
    sg.addColorStop(0, sparkColor);
    sg.addColorStop(1, 'transparent');
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = sparkColor;
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Draw 6 organic sculpted chambers
  for (let i = 0; i < CHAMBERS.length; i++) {
    const c = CHAMBERS[i];
    const accent = pal[c.accent] || pal.primary;

    // Grounded soft shadow
    ctx.beginPath();
    ctx.fillStyle = pal.chamberShadow;
    ctx.ellipse(c.x, c.y + 10, c.rx + 4, c.ry + 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outer membrane rim
    ctx.beginPath();
    ctx.fillStyle = pal.chamberFill;
    ctx.strokeStyle = pal.chamberRim;
    ctx.lineWidth = 4;
    ctx.ellipse(c.x, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Soft pulsing inner bioluminescent aura
    const aura = ctx.createRadialGradient(c.x, c.y, 12, c.x, c.y, Math.max(c.rx, c.ry));
    aura.addColorStop(0, accent);
    aura.addColorStop(1, 'transparent');
    ctx.save();
    ctx.globalAlpha = 0.08 + 0.04 * Math.sin(state.time * 1.4 + i);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, c.rx - 4, c.ry - 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Chamber centerpiece motif
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2;
    if (c.id === 'core') {
      const pulseR = 46 + Math.sin(state.time * 2.2) * 6;
      ctx.beginPath();
      ctx.arc(c.x, c.y, pulseR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(c.x, c.y, pulseR * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    } else if (c.id === 'consensus') {
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 36);
      ctx.lineTo(c.x + 36, c.y + 24);
      ctx.lineTo(c.x - 36, c.y + 24);
      ctx.closePath();
      ctx.stroke();
    } else if (c.id === 'present') {
      const br = 30 + Math.sin(state.time * 1.4) * 14;
      ctx.beginPath();
      ctx.arc(c.x, c.y, br, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 42, 26, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Chamber label
    ctx.font = '600 13px "Cormorant Garamond", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.inkMuted;
    ctx.fillText(c.name, c.x, c.y + c.ry - 18);
  }

  // Tactical role ability visual overlays
  if (state.abilityActiveTimer > 0) {
    if (state.abilityKind === 'navigator') {
      ctx.save();
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 5]);
      for (const npc of state.npcs) {
        if (npc.ejected || !npc.trail || npc.trail.length < 2) continue;
        ctx.beginPath();
        ctx.strokeStyle = npc.color;
        ctx.globalAlpha = 0.65;
        ctx.moveTo(npc.trail[0].x, npc.trail[0].y);
        for (let ti = 1; ti < npc.trail.length; ti++) {
          ctx.lineTo(npc.trail[ti].x, npc.trail[ti].y);
        }
        ctx.lineTo(npc.x, npc.y);
        ctx.stroke();
      }
      ctx.restore();
    } else if (state.abilityKind === 'fantasist' && state.intuitionChamberId) {
      const ch = CHAMBER_MAP[state.intuitionChamberId];
      if (ch) {
        ctx.save();
        ctx.strokeStyle = pal.coral;
        ctx.lineWidth = 3.5;
        ctx.setLineDash([10, 6]);
        ctx.globalAlpha = 0.55 + 0.25 * Math.sin(state.time * 5);
        ctx.beginPath();
        ctx.ellipse(ch.x, ch.y, ch.rx + 12, ch.ry + 12, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (state.abilityKind === 'ideologist') {
      const core = CHAMBER_MAP.core;
      ctx.save();
      ctx.strokeStyle = pal.sage;
      ctx.lineWidth = 3.5;
      ctx.globalAlpha = 0.5 + 0.25 * Math.sin(state.time * 3.5);
      ctx.beginPath();
      ctx.ellipse(core.x, core.y, core.rx + 10, core.ry + 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Click-to-move ripple
  if (state.player.targetX !== null && state.player.rippleTimer > 0) {
    ctx.beginPath();
    ctx.strokeStyle = pal.primary;
    ctx.globalAlpha = state.player.rippleTimer;
    ctx.lineWidth = 2;
    ctx.arc(state.player.targetX, state.player.targetY, (1 - state.player.rippleTimer) * 26 + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Footstep particles
  for (const pt of state.stepParticles) {
    ctx.globalAlpha = pt.life;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Terminals
  for (const t of state.terminals) {
    if (t.sabotageOnly && !state.sabotageActive) continue;
    const active = !t.done;
    const near = state.nearestTerminalId === t.id;
    const color = t.sabotageOnly ? pal.coral : active ? pal.amber : pal.sage;

    if (active) {
      const haloR = 20 + Math.sin(state.time * 4) * 5;
      ctx.beginPath();
      ctx.fillStyle = color;
      ctx.globalAlpha = near ? 0.34 : 0.16;
      ctx.arc(t.x, t.y, haloR, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = near ? 2.5 : 1.2;
    ctx.roundRect(t.x - 11, t.y - 11, 22, 22, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = '600 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.ink;
    ctx.fillText(t.done ? '✓ ' + t.label : t.label, t.x, t.y + 24);
  }

  // Collect entities and depth-sort by Y for natural overlap
  const entities = [
    {
      y: state.player.y,
      draw: () =>
        drawOrganism(
          ctx,
          state.player.x,
          state.player.y,
          state.player.color,
          state.player.dir,
          state.player.walkPhase,
          'Вы',
          pal,
          false,
          state.player.bubbleTimer > 0 ? state.player.bubble : ''
        ),
    },
    ...state.npcs
      .filter((n) => !n.ejected)
      .map((n) => ({
        y: n.y,
        draw: () =>
          drawOrganism(
            ctx,
            n.x,
            n.y,
            n.color,
            n.dir,
            n.walkPhase,
            n.label,
            pal,
            state.nearestNpcId === n.id,
            n.bubbleTimer > 0 ? n.bubble : ''
          ),
      })),
  ];
  entities.sort((a, b) => a.y - b.y);
  for (const e of entities) e.draw();

  ctx.restore();

  // Sabotage haze overlay
  if (state.sabotageActive) {
    const pulseAlpha = 0.45 + Math.sin(state.time * 4.5) * 0.25;
    ctx.fillStyle = pal.fogTint;
    ctx.globalAlpha = pulseAlpha;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }

  // Soft vision aura vignette
  const grad = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.24, width / 2, height / 2, Math.max(width, height) * 0.68);
  grad.addColorStop(0, 'transparent');
  grad.addColorStop(1, pal.vignette);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Top-right minimap
  const mw = 152;
  const mh = 112;
  const mx = width - mw - 14;
  const my = 14;
  ctx.save();
  ctx.fillStyle = pal.minimapBg;
  ctx.strokeStyle = pal.chamberRim;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 10);
  ctx.fill();
  ctx.stroke();

  const scaleX = 0.11;
  const scaleY = 0.1;
  const mcx = mx + mw / 2;
  const mcy = my + mh / 2 + 4;

  ctx.strokeStyle = pal.chamberRim;
  ctx.lineWidth = 1;
  for (const [aid, bid] of CORRIDORS) {
    const a = CHAMBER_MAP[aid];
    const b = CHAMBER_MAP[bid];
    ctx.beginPath();
    ctx.moveTo(mcx + a.x * scaleX, mcy + a.y * scaleY);
    ctx.lineTo(mcx + b.x * scaleX, mcy + b.y * scaleY);
    ctx.stroke();
  }
  for (const c of CHAMBERS) {
    ctx.fillStyle = pal.chamberFill;
    ctx.beginPath();
    ctx.ellipse(mcx + c.x * scaleX, mcy + c.y * scaleY, c.rx * scaleX, c.ry * scaleY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  for (const t of state.terminals) {
    if (t.sabotageOnly && !state.sabotageActive) continue;
    if (t.done && !t.sabotageOnly) continue;
    ctx.fillStyle = t.sabotageOnly ? pal.coral : pal.amber;
    ctx.beginPath();
    ctx.arc(mcx + t.x * scaleX, mcy + t.y * scaleY, t.sabotageOnly ? 3.8 : 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Player marker
  ctx.fillStyle = pal.primary;
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(mcx + state.player.x * scaleX, mcy + state.player.y * scaleY, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
