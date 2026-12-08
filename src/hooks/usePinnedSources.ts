import { useState, useEffect, useCallback } from 'react';
import { SourceDefinition } from '../types';

const PINNED_STORAGE_KEY = 'k_reader_pinned_sources_ids';

export function getStoredPinnedIds(): number[] {
  try {
    const raw = localStorage.getItem(PINNED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((n) => typeof n === 'number');
    }
  } catch (e) {
    console.error('Failed to load pinned sources', e);
  }
  return [];
}

export function saveStoredPinnedIds(ids: number[]) {
  try {
    localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(ids));
    window.dispatchEvent(new CustomEvent('k-reader-pinned-changed', { detail: ids }));
  } catch (e) {
    console.error('Failed to save pinned sources', e);
  }
}

export function sortSourcesWithPinned(sources: SourceDefinition[], pinnedIds: number[]): SourceDefinition[] {
  const pinnedSet = new Set(pinnedIds);
  const pinnedList: SourceDefinition[] = [];
  
  for (const id of pinnedIds) {
    const found = sources.find((s) => s.id === id);
    if (found) {
      pinnedList.push(found);
    }
  }

  const unpinnedList = sources.filter((s) => !pinnedSet.has(s.id));
  return [...pinnedList, ...unpinnedList];
}

export function usePinnedSources() {
  const [pinnedIds, setPinnedIds] = useState<number[]>(() => getStoredPinnedIds());

  useEffect(() => {
    const handleStorage = () => {
      setPinnedIds(getStoredPinnedIds());
    };

    const handleCustom = (e: Event) => {
      const customEvent = e as CustomEvent<number[]>;
      if (customEvent.detail && Array.isArray(customEvent.detail)) {
        setPinnedIds(customEvent.detail);
      } else {
        setPinnedIds(getStoredPinnedIds());
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('k-reader-pinned-changed', handleCustom);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('k-reader-pinned-changed', handleCustom);
    };
  }, []);

  const togglePin = useCallback((sourceId: number) => {
    setPinnedIds((prev) => {
      const isAlreadyPinned = prev.includes(sourceId);
      let updated: number[];
      if (isAlreadyPinned) {
        // Unpin
        updated = prev.filter((id) => id !== sourceId);
      } else {
        // Pin and bring to the very beginning (đem ra đầu tiên)
        updated = [sourceId, ...prev.filter((id) => id !== sourceId)];
      }
      saveStoredPinnedIds(updated);
      return updated;
    });
  }, []);

  const isPinned = useCallback((sourceId: number) => {
    return pinnedIds.includes(sourceId);
  }, [pinnedIds]);

  return {
    pinnedIds,
    togglePin,
    isPinned,
    sortSources: useCallback((sources: SourceDefinition[]) => {
      return sortSourcesWithPinned(sources, pinnedIds);
    }, [pinnedIds])
  };
}
