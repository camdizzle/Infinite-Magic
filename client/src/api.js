async function request(path, { body, signal } = {}) {
  const response = await fetch(`/api${path}`, body && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  } || { signal });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.error ?? 'request failed'), { status: response.status });
  }
  return data;
}

export const getStatus = () => request('/status');
export const suggest = (text, signal) => request(`/cards/suggest?q=${encodeURIComponent(text)}`, { signal });
export const getCard = (id, signal) => request(`/cards/${encodeURIComponent(id)}`, { signal });
export const getCombos = (id, view, signal) =>
  request(`/cards/${encodeURIComponent(id)}/combos`, { body: view, signal });
export const matchCards = (text) => request('/cards/match', { body: { text } });
export const getOwnedCombos = (view, signal) => request('/owned/combos', { body: view, signal });
