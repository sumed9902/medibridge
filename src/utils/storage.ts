import { AppState } from '../types';
import { createSeedData } from '../data/seedData';

const STORAGE_KEY = 'medibridge_ai_demo_state_v1';

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (
      !parsed ||
      !Array.isArray(parsed.facilities) ||
      !Array.isArray(parsed.batches) ||
      !Array.isArray(parsed.transfers)
    ) {
      const seed = createSeedData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const defaults = createSeedData();
    return {
      ...defaults,
      ...parsed,
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : defaults.alerts,
      activities: Array.isArray(parsed.activities) ? parsed.activities : defaults.activities,
      historicalImpact: Array.isArray(parsed.historicalImpact)
        ? parsed.historicalImpact
        : defaults.historicalImpact,
    };
  } catch {
    return createSeedData();
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in restricted sandboxes
  }
}

export function resetAppState(keepEntered = true): AppState {
  const seed = createSeedData();
  seed.hasEnteredDemo = keepEntered;
  saveAppState(seed);
  return seed;
}
