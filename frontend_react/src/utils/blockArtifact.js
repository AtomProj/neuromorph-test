// Deterministic generative art & WebAudio melody derived from a NeuroChain block link_hash.

const ARTIFACT_PREFIXES = [
  'Эхо',
  'Синапс',
  'Дыхание',
  'Соцветие',
  'Узор',
  'Пульс',
  'Свет',
  'Нить',
];

const ARTIFACT_CORES = [
  'памяти',
  'тишины',
  'рассвета',
  'отклика',
  'резонанса',
  'корня',
  'моста',
  'звезда',
];

const SCALES = [
  { name: 'Ре-минор пентатоника', freqs: [293.66, 349.23, 392.0, 440.0, 523.25, 587.33] },
  { name: 'Фа-мажор пентатоника', freqs: [261.63, 293.66, 349.23, 392.0, 440.0, 523.25] },
  { name: 'До-мажор пентатоника', freqs: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25] },
];

// Organic bioluminescent hue bands (teal, emerald, jade, ochre/amber, coral-sand) — no generic neon purple
const HUE_BANDS = [164, 152, 182, 42, 30, 14, 194, 134];

function hashToSeed(hashStr) {
  const s = String(hashStr || 'neuromorph-seed-00000000');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildArtifactSpec(linkHash, title = '', storyFormat = '') {
  const seed = hashToSeed(`${linkHash || ''}|${storyFormat || ''}`);
  const rng = mulberry32(seed);
  const seedHex = String(linkHash || seed.toString(16)).slice(0, 8).toUpperCase();

  const hueBase = HUE_BANDS[Math.floor(rng() * HUE_BANDS.length)] + Math.floor((rng() - 0.5) * 14);
  const hue2 = HUE_BANDS[Math.floor(rng() * HUE_BANDS.length)] + Math.floor((rng() - 0.5) * 12);
  const hue3 = (hueBase + 38 + Math.floor(rng() * 34)) % 360;
  const safeHue3 = hue3 > 250 && hue3 < 310 ? 36 : hue3;

  const c1 = `hsl(${hueBase}, 68%, 58%)`;
  const c2 = `hsl(${hue2}, 62%, 56%)`;
  const c3 = `hsl(${safeHue3}, 74%, 64%)`;

  const prefix = ARTIFACT_PREFIXES[Math.floor(rng() * ARTIFACT_PREFIXES.length)];
  const core = ARTIFACT_CORES[Math.floor(rng() * ARTIFACT_CORES.length)];
  const name = `${prefix} ${core}`;

  const rarityRoll = rng();
  const rarity =
    rarityRoll > 0.86 ? 'Резонансный' : rarityRoll > 0.56 ? 'Живой' : 'Органический';

  const cx = 160;
  const cy = 90;
  const ringCount = 3 + Math.floor(rng() * 2);
  const rings = Array.from({ length: ringCount }, (_, i) => ({
    r: 20 + i * (18 + Math.floor(rng() * 6)),
    dash: i % 2 === 1 ? `${4 + Math.floor(rng() * 5)} ${4 + Math.floor(rng() * 5)}` : '',
    opacity: Number((0.28 - i * 0.045).toFixed(2)),
    color: i % 2 === 0 ? c1 : c2,
  }));

  const dendriteCount = 6 + Math.floor(rng() * 4);
  const dendrites = Array.from({ length: dendriteCount }, (_, i) => {
    const baseAngle = (i / dendriteCount) * Math.PI * 2 + (rng() - 0.5) * 0.4;
    const len = 50 + rng() * 66;
    const bend = (rng() - 0.5) * 34;
    const ex = cx + Math.cos(baseAngle) * len;
    const ey = cy + Math.sin(baseAngle) * (len * 0.72);
    const ctrlX = cx + Math.cos(baseAngle) * (len * 0.52) - Math.sin(baseAngle) * bend;
    const ctrlY = cy + Math.sin(baseAngle) * (len * 0.38) + Math.cos(baseAngle) * bend * 0.7;
    const subAngle = baseAngle + (rng() > 0.5 ? 0.5 : -0.5);
    const sx = ctrlX + Math.cos(subAngle) * (16 + rng() * 14);
    const sy = ctrlY + Math.sin(subAngle) * (12 + rng() * 10);
    return {
      d: `M ${cx.toFixed(1)} ${cy.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
      subD: `M ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} L ${sx.toFixed(1)} ${sy.toFixed(1)}`,
      ex: Number(ex.toFixed(1)),
      ey: Number(ey.toFixed(1)),
      sx: Number(sx.toFixed(1)),
      sy: Number(sy.toFixed(1)),
      nodeR: Number((2.6 + rng() * 3.4).toFixed(1)),
      color: i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3,
    };
  });

  const spores = Array.from({ length: 18 }, () => ({
    x: Number((18 + rng() * 284).toFixed(1)),
    y: Number((12 + rng() * 156).toFixed(1)),
    r: Number((1.0 + rng() * 2.1).toFixed(1)),
    opacity: Number((0.18 + rng() * 0.36).toFixed(2)),
    color: rng() > 0.45 ? c1 : c3,
  }));

  const scale = SCALES[Math.floor(rng() * SCALES.length)];
  const notes = Array.from({ length: 8 }, (_, i) => {
    const fIdx = Math.floor(rng() * scale.freqs.length);
    const freq = scale.freqs[fIdx];
    const duration = 0.28 + (i === 7 ? 0.42 : rng() * 0.16);
    const delay = i * 0.34;
    return {
      freq,
      duration: Number(duration.toFixed(2)),
      delay: Number(delay.toFixed(2)),
      heightPct: Math.round(((fIdx + 1) / scale.freqs.length) * 100),
    };
  });

  return {
    seedHex,
    name,
    subtitle: title || storyFormat || 'NeuroChain 3/3',
    rarity,
    scaleName: scale.name,
    colors: [c1, c2, c3],
    rings,
    dendrites,
    spores,
    notes,
    cx,
    cy,
  };
}

export function buildArtifactSvgMarkup(spec, theme = 'dark') {
  const bg = theme === 'light' ? '#ebe5d8' : '#061317';
  const ringMarkup = spec.rings
    .map(
      (r) =>
        `<circle cx="${spec.cx}" cy="${spec.cy}" r="${r.r}" fill="none" stroke="${r.color}" stroke-opacity="${r.opacity}" stroke-width="1.2"${r.dash ? ` stroke-dasharray="${r.dash}"` : ''} />`
    )
    .join('\n  ');
  const dendriteMarkup = spec.dendrites
    .map(
      (d) =>
        `<path d="${d.d}" fill="none" stroke="${d.color}" stroke-opacity="0.72" stroke-width="1.7" stroke-linecap="round" />` +
        `<path d="${d.subD}" fill="none" stroke="${d.color}" stroke-opacity="0.4" stroke-width="1" stroke-linecap="round" />` +
        `<circle cx="${d.ex}" cy="${d.ey}" r="${d.nodeR}" fill="${d.color}" />` +
        `<circle cx="${d.sx}" cy="${d.sy}" r="1.8" fill="${d.color}" fill-opacity="0.85" />`
    )
    .join('\n  ');
  const sporeMarkup = spec.spores
    .map(
      (sp) =>
        `<circle cx="${sp.x}" cy="${sp.y}" r="${sp.r}" fill="${sp.color}" fill-opacity="${sp.opacity}" />`
    )
    .join('\n  ');
  const labelInk = theme === 'light' ? '#172a2d' : '#eef4ef';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="640" height="360">
  <defs>
    <radialGradient id="ag1" cx="35%" cy="35%" r="65%">
      <stop offset="0%" stop-color="${spec.colors[0]}" stop-opacity="0.32" />
      <stop offset="100%" stop-color="${bg}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="ag2" cx="72%" cy="68%" r="55%">
      <stop offset="0%" stop-color="${spec.colors[1]}" stop-opacity="0.28" />
      <stop offset="100%" stop-color="${bg}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="320" height="180" fill="${bg}" />
  <rect width="320" height="180" fill="url(#ag1)" />
  <rect width="320" height="180" fill="url(#ag2)" />
  ${sporeMarkup}
  ${ringMarkup}
  ${dendriteMarkup}
  <circle cx="${spec.cx}" cy="${spec.cy}" r="14" fill="${spec.colors[0]}" fill-opacity="0.28" />
  <circle cx="${spec.cx}" cy="${spec.cy}" r="7.5" fill="${spec.colors[2]}" />
  <circle cx="${spec.cx - 2}" cy="${spec.cy - 2}" r="2.5" fill="${bg}" fill-opacity="0.7" />
  <text x="12" y="168" font-family="monospace" font-size="9" fill="${labelInk}" fill-opacity="0.7">NEUROMORPH #${spec.seedHex} · ${spec.rarity}</text>
</svg>`;
}

export function playArtifactMelody(spec, { onNote, onEnd } = {}) {
  let stopped = false;
  const timers = [];
  let ctx = null;

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      onEnd?.();
      return () => {};
    }
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const master = ctx.createGain();
    master.gain.value = 0.22;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;
    filter.connect(master);
    master.connect(ctx.destination);

    const baseTime = ctx.currentTime + 0.04;
    let maxEnd = 0;

    spec.notes.forEach((n, idx) => {
      const start = baseTime + n.delay;
      const stopAt = start + n.duration + 0.22;
      if (n.delay + n.duration + 0.22 > maxEnd) maxEnd = n.delay + n.duration + 0.22;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(n.freq, start);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(n.freq * 1.002, start);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(0.75, start + 0.035);
      env.gain.exponentialRampToValueAtTime(0.0001, stopAt);

      const g2 = ctx.createGain();
      g2.gain.value = 0.24;

      osc1.connect(env);
      osc2.connect(g2);
      g2.connect(env);
      env.connect(filter);

      osc1.start(start);
      osc2.start(start);
      osc1.stop(stopAt + 0.02);
      osc2.stop(stopAt + 0.02);

      timers.push(
        window.setTimeout(() => {
          if (!stopped) onNote?.(idx);
        }, Math.round(n.delay * 1000))
      );
    });

    timers.push(
      window.setTimeout(() => {
        if (!stopped) {
          onNote?.(-1);
          onEnd?.();
        }
        ctx?.close?.().catch(() => {});
      }, Math.round(maxEnd * 1000) + 120)
    );
  } catch {
    onEnd?.();
  }

  return () => {
    stopped = true;
    timers.forEach((id) => window.clearTimeout(id));
    onNote?.(-1);
    ctx?.close?.().catch(() => {});
  };
}
