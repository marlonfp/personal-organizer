import { createContext, useContext, useState, useCallback } from 'react';
import type { ReactNode, ReactElement } from 'react';

interface ModalConfig {
  key: string;
  component: ReactElement;
  props?: Record<string, unknown>;
}

interface ModalContextType {
  openModal: (key: string, component: ReactElement, props?: Record<string, unknown>) => void;
  closeModal: (key: string) => void;
  closeAllModals: () => void;
  isModalOpen: (key: string) => boolean;
  getModal: (key: string) => ModalConfig | undefined;
  modals: ModalConfig[];
}

const ModalContext = createContext<ModalContextType | null>(null);

export function ModalProvider({ children }: { children: ReactNode }) {
  const [modals, setModals] = useState<ModalConfig[]>([]);

  const openModal = useCallback((key: string, component: ReactElement, props?: Record<string, unknown>) => {
    setModals((prev) => {
      // Remove existing modal with same key if any
      const filtered = prev.filter((m) => m.key !== key);
      return [...filtered, { key, component, props }];
    });
  }, []);

  const closeModal = useCallback((key: string) => {
    setModals((prev) => prev.filter((m) => m.key !== key));
  }, []);

  const closeAllModals = useCallback(() => {
    setModals([]);
  }, []);

  const isModalOpen = useCallback((key: string) => {
    return modals.some((m) => m.key === key);
  }, [modals]);

  const getModal = useCallback(
    (key: string) => {
      return modals.find((m) => m.key === key);
    },
    [modals]
  );

  return (
    <ModalContext.Provider value={{ openModal, closeModal, closeAllModals, isModalOpen, getModal, modals }}>
      {children}
      {/* Render all open modals at the provider level */}
      {modals.map((modal) => (
        <div key={modal.key}>{modal.component}</div>
      ))}
    </ModalContext.Provider>
  );
}

export function useModal() {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error('useModal must be used within a ModalProvider');
  }
  return context;
}

// Helper hook for easy modal usage with persistence
export function usePersistentModal<T extends Record<string, unknown>>(
  modalKey: string,
  FormComponent: React.ComponentType<{ data: T; onSubmit: (data: T) => void; onClose: () => void }>,
  initialData: T,
  storageKey?: string
) {
  const { openModal, closeModal, isModalOpen } = useModal();
  const key = storageKey || modalKey;

  const open = useCallback(() => {
    const component = (
      <FormComponent
        data={initialData}
        onSubmit={(_data: T) => {
          // Clear storage on successful submit
          if (typeof window !== 'undefined' && key) {
            sessionStorage.removeItem(key);
          }
          closeModal(modalKey);
        }}
        onClose={() => {
          closeModal(modalKey);
        }}
      />
    );
    openModal(modalKey, component);
  }, [modalKey, openModal, closeModal, FormComponent, initialData, key]);

  const close = useCallback(() => {
    closeModal(modalKey);
  }, [modalKey, closeModal]);

  return {
    isOpen: isModalOpen(modalKey),
    open,
    close,
  };
}