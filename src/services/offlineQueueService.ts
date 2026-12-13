import type { PendingOfflineClaim } from '../types/ecofleet';

const OFFLINE_QUEUE_KEY = 'fleetpulso_offline_queue_v1';

export function loadOfflineQueue(): PendingOfflineClaim[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PendingOfflineClaim[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(items: PendingOfflineClaim[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors in offline mode
  }
}

export function enqueueOfflineClaim(item: PendingOfflineClaim): PendingOfflineClaim[] {
  const current = loadOfflineQueue();
  const next = [item, ...current];
  saveOfflineQueue(next);
  return next;
}

export function removeOfflineClaim(id: string): PendingOfflineClaim[] {
  const next = loadOfflineQueue().filter((item) => item.id !== id);
  saveOfflineQueue(next);
  return next;
}

export function clearOfflineQueue(): void {
  saveOfflineQueue([]);
}
