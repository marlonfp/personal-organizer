import type { ReactNode } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { ModalProvider } from '../context/ModalContext';

interface LayoutProps {
  children?: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <ModalProvider>
      <div className="min-h-screen bg-zinc-950 flex">
        <Sidebar />
        <main className="flex-1 lg:ml-64 min-w-0">
          <div className="p-4 lg:p-6">
            {children || <Outlet />}
          </div>
        </main>
      </div>
    </ModalProvider>
  );
}