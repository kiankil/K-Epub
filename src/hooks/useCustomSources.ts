import { useState, useEffect, useCallback } from 'react';
import { SourceDefinition, EngineType, SourceStatus } from '../types';
import { SOURCES_REGISTRY } from '../engines/sourcesRegistry';

export interface CustomSource extends SourceDefinition {
  isCustom: true;
  createdAt: number;
  chapterSelector?: string;
  contentSelector?: string;
}

const CUSTOM_SOURCES_STORAGE_KEY = 'k_reader_user_custom_sources_v1';

export function getStoredCustomSources(): CustomSource[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SOURCES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch (err) {
    console.error('Failed to load custom sources from localStorage', err);
  }
  return [];
}

export function saveStoredCustomSources(sources: CustomSource[]) {
  try {
    localStorage.setItem(CUSTOM_SOURCES_STORAGE_KEY, JSON.stringify(sources));
    window.dispatchEvent(new CustomEvent('k-reader-custom-sources-changed', { detail: sources }));
  } catch (err) {
    console.error('Failed to save custom sources to localStorage', err);
  }
}

export function useCustomSources() {
  const [customSources, setCustomSources] = useState<CustomSource[]>(() => getStoredCustomSources());

  useEffect(() => {
    const handleStorage = () => {
      setCustomSources(getStoredCustomSources());
    };

    const handleCustom = (e: Event) => {
      const customEvent = e as CustomEvent<CustomSource[]>;
      if (customEvent.detail && Array.isArray(customEvent.detail)) {
        setCustomSources(customEvent.detail);
      } else {
        setCustomSources(getStoredCustomSources());
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('k-reader-custom-sources-changed', handleCustom);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('k-reader-custom-sources-changed', handleCustom);
    };
  }, []);

  const addCustomSource = useCallback((params: {
    name: string;
    domain: string;
    engine?: EngineType;
    description?: string;
    chapterSelector?: string;
    contentSelector?: string;
  }): CustomSource => {
    // Normalize domain
    let cleanDomain = params.domain.trim().toLowerCase();
    cleanDomain = cleanDomain.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];

    const newId = 100 + Math.floor(Date.now() % 9000);
    const newSource: CustomSource = {
      id: newId,
      name: params.name.trim() || cleanDomain,
      domain: cleanDomain,
      domains: [cleanDomain],
      engine: params.engine || 'unified',
      status: 'DISCOVERED' as SourceStatus,
      description: params.description?.trim() || `Nguồn tự nhập: ${cleanDomain}`,
      chapterSelector: params.chapterSelector?.trim() || undefined,
      contentSelector: params.contentSelector?.trim() || undefined,
      isCustom: true,
      createdAt: Date.now()
    };

    setCustomSources((prev) => {
      // Remove any existing custom source with same domain
      const filtered = prev.filter((s) => s.domain !== cleanDomain);
      const updated = [newSource, ...filtered];
      saveStoredCustomSources(updated);
      return updated;
    });

    return newSource;
  }, []);

  const removeCustomSource = useCallback((id: number) => {
    setCustomSources((prev) => {
      const updated = prev.filter((s) => s.id !== id);
      saveStoredCustomSources(updated);
      return updated;
    });
  }, []);

  // Combined full list of sources: Default 41 + User Custom Sources
  const allSources: SourceDefinition[] = [
    ...customSources,
    ...SOURCES_REGISTRY
  ];

  return {
    customSources,
    allSources,
    addCustomSource,
    removeCustomSource
  };
}
