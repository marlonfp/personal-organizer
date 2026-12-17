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
  const desktopPanelRef = useRef<HTMLDivElement>(null);
  const mobilePanelRef = useRef<HTMLDivElement>(null);
  const desktopBodyRef = useRef<HTMLDivElement>(null);
  const mobileBodyRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    previousActiveElement.current = document.activeElement as HTMLElement;
    document.body.style.overflow = 'hidden';

    // Focus first focusable element in the BODY (not header)
    const focusDesktop = desktopBodyRef.current?.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const focusMobile = mobileBodyRef.current?.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    setTimeout(() => {
      focusDesktop?.focus();
      focusMobile?.focus();
    }, 0);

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
      <div className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm pointer-events-auto animate-in fade-in-100 duration-150" />
      <div
        ref={desktopPanelRef}
        className={`fixed inset-y-0 ${position === 'right' ? 'right-0' : 'left-0'} pointer-events-auto z-50 flex flex-col overflow-hidden animate-in duration-200
          hidden sm:block
          ${position === 'right' ? 'slide-in-from-right-full' : 'slide-in-from-left-full'}
        `}
        style={{ width: sizes[size] }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
      >
        <div className="flex items-center justify-between px-4 py-4 sm:py-3 border-b border-zinc-800/50 flex-shrink-0">
          <h2 id="drawer-title" className="text-base font-semibold text-zinc-100">{title}</h2>
          {showCloseButton && (
            <button
              onClick={onClose}
              className="p-2 text-zinc-500 hover:text-zinc-300 rounded-full hover:bg-zinc-800 transition-colors"
              aria-label="Fechar"
              tabIndex={-1}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        <div
          ref={desktopBodyRef}
          className="flex-1 overflow-y-auto p-4 sm:p-6 scrollbar-thin"
        >
          {children}
        </div>
      </div>

      {/* Mobile Bottom Sheet */}
      <div
        ref={mobilePanelRef}
        className={`fixed inset-x-0 bottom-0 z-50 flex flex-col overflow-hidden animate-in duration-200 slide-in-from-bottom-4 sm:hidden`}
        style={{ maxHeight: '85vh' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
      >
        <div className="flex items-center justify-between px-4 py-4 border-b border-zinc-800/50 flex-shrink-0 bg-zinc-900 sticky top-0 z-10">
          <h2 id="drawer-title" className="text-base font-semibold text-zinc-100">{title}</h2>
          {showCloseButton && (
            <button
              onClick={onClose}
              className="p-2 text-zinc-500 hover:text-zinc-300 rounded-full hover:bg-zinc-800 transition-colors"
              aria-label="Fechar"
              tabIndex={-1}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        <div
          ref={mobileBodyRef}
          className="flex-1 overflow-y-auto p-4 bg-zinc-900 scrollbar-thin"
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}