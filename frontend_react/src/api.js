async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  let data = null;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }
  if (!res.ok) {
    const err = new Error(data?.detail || `Ошибка HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  getWorld: (sortBy = 'curator') => request(`/api/world?sort_by=${encodeURIComponent(sortBy)}`),
  getChain: (chainId) => request(`/api/chains/${encodeURIComponent(chainId)}`),
  setRole: (roleId) => request('/api/player/role', { method: 'POST', body: JSON.stringify({ role_id: roleId }) }),
  createSpark: (payload) => request('/api/chains', { method: 'POST', body: JSON.stringify(payload) }),
  joinChain: (chainId, answerIndex) =>
    request(`/api/chains/${encodeURIComponent(chainId)}/join`, {
      method: 'POST',
      body: JSON.stringify({ answer_index: answerIndex }),
    }),
  submitLink: (chainId, payload) =>
    request(`/api/chains/${encodeURIComponent(chainId)}/links`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  trustLink: (chainId, stepIndex) =>
    request(`/api/chains/${encodeURIComponent(chainId)}/links/${stepIndex}/trust`, { method: 'POST' }),
  repairLink: (chainId, stepIndex, payload) =>
    request(`/api/chains/${encodeURIComponent(chainId)}/links/${stepIndex}/repair`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  attestConsensus: (chainId, stepIndex, verdict, note = '') =>
    request(`/api/chains/${encodeURIComponent(chainId)}/links/${stepIndex}/consensus`, {
      method: 'POST',
      body: JSON.stringify({ verdict, note }),
    }),
  advanceStep: (chainId) =>
    request(`/api/chains/${encodeURIComponent(chainId)}/advance`, { method: 'POST' }),
  submitResonance: (chainId, payload) =>
    request(`/api/chains/${encodeURIComponent(chainId)}/resonance`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  boostChain: (chainId) =>
    request(`/api/chains/${encodeURIComponent(chainId)}/boost`, { method: 'POST' }),
  getMinigame: (chainId) => request(`/api/chains/${encodeURIComponent(chainId)}/minigame`),
  solveMinigame: (chainId, selectedIndex) =>
    request(`/api/chains/${encodeURIComponent(chainId)}/minigame/solve`, {
      method: 'POST',
      body: JSON.stringify({ selected_index: selectedIndex }),
    }),
  verifyChain: (chainId) => request(`/api/chains/${encodeURIComponent(chainId)}/verify`),
  tamperTest: (chainId, stepIndex = 0) =>
    request(`/api/chains/${encodeURIComponent(chainId)}/tamper-test?step_index=${stepIndex}`),
  triggerPulse: () => request('/api/background/pulse', { method: 'POST' }),
  togglePulse: (enabled) =>
    request('/api/background/toggle', { method: 'POST', body: JSON.stringify({ enabled }) }),
  drawPresence: () => request('/api/presence/draw'),
  completePresence: (challengeId, personalNote = '') =>
    request('/api/presence/complete', {
      method: 'POST',
      body: JSON.stringify({ challenge_id: challengeId, personal_note: personalNote }),
    }),
  completeArena: (payload) =>
    request('/api/arena/complete', { method: 'POST', body: JSON.stringify(payload) }),
  getEchoState: () => request('/api/echo/capsules'),
  createEchoCapsule: (payload) =>
    request('/api/echo/capsules', { method: 'POST', body: JSON.stringify(payload) }),
  respondEchoCapsule: (capsuleId, payload) =>
    request(`/api/echo/capsules/${encodeURIComponent(capsuleId)}/respond`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  resolveEchoCapsule: (capsuleId, payload) =>
    request(`/api/echo/capsules/${encodeURIComponent(capsuleId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  forgeParadoxBridge: (payload) =>
    request('/api/echo/paradox-bridge', { method: 'POST', body: JSON.stringify(payload) }),
  futureEchoCapsule: (capsuleId, reflection) =>
    request(`/api/echo/capsules/${encodeURIComponent(capsuleId)}/future-echo`, {
      method: 'POST',
      body: JSON.stringify({ reflection }),
    }),
};
