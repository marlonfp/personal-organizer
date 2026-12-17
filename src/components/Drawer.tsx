import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: 'md' | 'lg' | 'xl';
  showCloseButton?: boolean;
  position?: 'right' | 'left';
}

const sizes = {
  md: 'w-96',
  lg: 'w-[480px]',
  xl: 'w-[640px]',
};

export function Drawer({
  isOpen,
  onClose,
  title,
  children,
  size = 'lg',
  showCloseButton = true,
  position = 'right',
}: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    previousActiveElement.current = document.activeElement as HTMLElement;
    document.body.style.overflow = 'hidden';

    const focusable = panelRef.current?.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    setTimeout(() => focusable?.focus(), 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
      previousActiveElement.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 pointer-events-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="fixed inset-0 bg-zinc-950/80 pointer-events-auto animate-in fade-in-100 duration-150" />
      <div
        ref={panelRef}
        className={`fixed inset-y-0 ${position === 'right' ? 'right-0' : 'left-0'} pointer-events-auto z-50 flex flex-col overflow-hidden animate-in slide-in-from-right-full duration-200`}
        style={{ width: sizes[size] }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800 flex-shrink-0">
          <h2 id="drawer-title" className="text-sm font-semibold text-zinc-100">{title}</h2>
          {showCloseButton && (
            <button
              onClick={onClose}
              className="p-1 text-zinc-500 hover:text-zinc-300 rounded-md hover:bg-zinc-800 transition-colors"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}