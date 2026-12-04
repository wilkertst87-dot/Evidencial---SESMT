import type { PendingUploadItem } from '../types';

const QUEUE_KEY = 'css_campo_pending_uploads_v1';

export function loadPendingQueue(): PendingUploadItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingUploadItem[]) : [];
  } catch {
    return [];
  }
}

export function savePendingQueue(items: PendingUploadItem[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    // If localStorage quota is tight, drop rawImageDataUrl from older queued items
    try {
      const trimmed = items.map((item) => ({ ...item, rawImageDataUrl: undefined }));
      localStorage.setItem(QUEUE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore if storage is completely full
    }
  }
}

export function enqueuePendingUpload(item: PendingUploadItem): PendingUploadItem[] {
  const current = loadPendingQueue();
  const next = [item, ...current.filter((x) => x.id !== item.id)];
  savePendingQueue(next);
  return next;
}

export function removePendingUpload(id: string): PendingUploadItem[] {
  const current = loadPendingQueue();
  const next = current.filter((x) => x.id !== id);
  savePendingQueue(next);
  return next;
}
