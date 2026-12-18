import { useEffect, useRef, useCallback, useState, useMemo } from 'react';

interface UseFormPersistenceOptions<T> {
  storageKey: string;
  initialData: T;
  onRestore?: (data: T) => void;
  debounceMs?: number;
}

export function useFormPersistence<T>({
  storageKey,
  initialData,
  onRestore,
  debounceMs = 300,
}: UseFormPersistenceOptions<T>) {
  // Memoize initialData to prevent new object on each render
  const memoizedInitialData = useMemo(() => initialData, []);

  // Always use initialData for SSR - consistent between server and client
  const [formData, setFormData] = useState<T>(memoizedInitialData);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isInitialized = useRef(false);

  // Restore from sessionStorage on client mount only
  useEffect(() => {
    if (isInitialized.current) return;
    isInitialized.current = true;

    if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem(storageKey);
        if (stored) {
          const parsed = JSON.parse(stored);
          const merged = { ...memoizedInitialData, ...parsed };
          setFormData(merged);
          onRestore?.(merged);
        }
      } catch {
        // Ignore parsing errors
      }
    }
  }, [storageKey, memoizedInitialData, onRestore]);

  const updateField = useCallback(
    (field: keyof T, value: unknown) => {
      setFormData((prev) => {
        const next = { ...prev, [field]: value };

        // Debounced save to sessionStorage
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
          if (typeof window !== 'undefined') {
            sessionStorage.setItem(storageKey, JSON.stringify(next));
          }
        }, debounceMs);

        return next;
      });
    },
    [storageKey, debounceMs]
  );

  const updateMultiple = useCallback(
    (updates: Partial<T>) => {
      setFormData((prev) => {
        const next = { ...prev, ...updates };

        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
          if (typeof window !== 'undefined') {
            sessionStorage.setItem(storageKey, JSON.stringify(next));
          }
        }, debounceMs);

        return next;
      });
    },
    [storageKey, debounceMs]
  );

  const clear = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(storageKey);
    }
    setFormData(memoizedInitialData);
  }, [storageKey, memoizedInitialData]);

  const reset = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(storageKey);
    }
    setFormData(memoizedInitialData);
  }, [storageKey, memoizedInitialData]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  return {
    formData,
    updateField,
    updateMultiple,
    clear,
    reset,
    setFormData,
  };
}

// Helper to create storage key
export function createFormStorageKey(route: string, modalKey: string): string {
  return `form:${route}:${modalKey}`;
}