import { randomBytes } from 'node:crypto';

export const GENRES = ['Synthwave', 'Ambient', 'Techno', 'Lo-fi', 'Cinematic', 'House', 'Drum & Bass'];
export const MOODS = ['Energetic', 'Dark', 'Dreamy', 'Uplifting', 'Calm'];
export const DURATIONS = [15, 24, 30, 45, 60, 90];

export function validateSpecs(specs) {
  if (!Array.isArray(specs) || specs.length < 1 || specs.length > 96) {
    throw new Error('A batch must contain 1..96 tracks');
  }
  return specs.map((raw, index) => {
    const spec = raw && typeof raw === 'object' ? raw : {};
    const prompt = String(spec.prompt || '').trim();
    if (!prompt || prompt.length > 1200) throw new Error(`spec ${index}: prompt must be 1..1200 chars`);
    if (!GENRES.includes(spec.genre)) throw new Error(`spec ${index}: invalid genre`);
    if (spec.mood !== undefined && !MOODS.includes(spec.mood)) throw new Error(`spec ${index}: invalid mood`);
    const mood = MOODS.includes(spec.mood) ? spec.mood : 'Energetic';
    const duration = Number(spec.duration);
    if (!DURATIONS.includes(duration)) throw new Error(`spec ${index}: invalid duration`);
    const bpm = Number.isInteger(Number(spec.bpm)) && Number(spec.bpm) >= 55 && Number(spec.bpm) <= 190
      ? Number(spec.bpm) : null;
    return { prompt, genre: spec.genre, mood, duration, bpm };
  });
}

export function priceCents(specs) {
  const clean = validateSpecs(specs);
  return clean.length * 10;
}

export function createOrder(data, userId, rawSpecs, name) {
  const specs = validateSpecs(rawSpecs);
  const order = {
    id: `ord_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`,
    userId,
    name: String(name || 'Batch').trim().slice(0, 80) || 'Batch',
    created: Date.now(),
    status: 'pending_payment',
    priceCents: priceCents(specs),
    specs,
    walletId: null,
    paidAt: null
  };
  data.orders.unshift(order);
  return order;
}

export function publicOrder(order) {
  return {
    id: order.id,
    name: order.name,
    created: order.created,
    status: order.status,
    priceCents: order.priceCents,
    trackCount: order.specs.length,
    paidAt: order.paidAt
  };
}
