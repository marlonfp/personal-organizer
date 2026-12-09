import type { ReactNode } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';

interface LayoutProps {
  children?: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-screen surface-1 flex">
      <Sidebar />
      <main className="flex-1 lg:ml-60 min-w-0">
        <div className="p-4 lg:p-6">
          {children || <Outlet />}
        </div>
      </main>
    </div>
  );
}