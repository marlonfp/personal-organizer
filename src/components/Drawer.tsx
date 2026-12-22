import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';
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
  md: 'sm:w-96',
  lg: 'sm:w-[480px]',
  xl: 'sm:w-[640px]',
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
  const bodyRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    previousActiveElement.current = document.activeElement as HTMLElement;
    document.body.style.overflow = 'hidden';

    // Focus first focusable element in the BODY (not header)
    const focusTimer = setTimeout(() => {
      const focusable = bodyRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      focusable?.focus();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
      previousActiveElement.current?.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div
        className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm animate-in fade-in-100 duration-150"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`fixed z-50 flex flex-col bg-zinc-900 shadow-2xl overflow-hidden animate-in duration-200
          inset-x-0 bottom-0 max-h-[85vh] w-full max-w-full rounded-t-2xl border-t border-zinc-800 slide-in-from-bottom-4
          sm:inset-y-0 sm:bottom-auto sm:h-full sm:max-h-none sm:rounded-none sm:border-t-0
          ${position === 'right'
            ? 'sm:left-auto sm:right-0 sm:border-l sm:slide-in-from-right-full'
            : 'sm:right-auto sm:left-0 sm:border-r sm:slide-in-from-left-full'}
          ${sizes[size]}
        `}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:py-3 border-b border-zinc-800/50 bg-zinc-900 flex-shrink-0">
          <h2 id={titleId} className="text-base font-semibold text-zinc-100 truncate">{title}</h2>
          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-zinc-400 hover:text-zinc-100 rounded-full hover:bg-zinc-800 transition-colors flex-shrink-0"
              aria-label="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        <div
          ref={bodyRef}
          className="flex-1 overflow-y-auto p-4 sm:p-6 bg-zinc-900 scrollbar-thin"
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}