import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Lightbulb, Anchor, DollarSign, LogOut, Menu, X, FileText } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const navigation = [
  { name: 'Dashboard', href: '/', icon: LayoutDashboard },
  { name: 'SaaS & Ideias', href: '/saas', icon: Lightbulb },
  { name: 'Drakkar CRM', href: '/drakkar', icon: Anchor },
  { name: 'Financeiro Pessoal', href: '/financeiro', icon: DollarSign },
  { name: 'GED - Documentos', href: '/ged', icon: FileText },
];

export function Sidebar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { signOut } = useAuth();

  const handleSignOut = async () => {
    await signOut();
    setMobileOpen(false);
  };

  return (
    <>
      <button
        className="lg:hidden fixed top-4 left-4 z-50 btn-secondary"
        onClick={() => setMobileOpen(true)}
        aria-label="Abrir menu"
      >
        <Menu className="w-5 h-5" />
      </button>

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-zinc-900 border-r border-zinc-950 transform transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Navegação principal"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between px-4 border-b border-zinc-950">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-100">Command Center</h1>
            <button
              className="lg:hidden p-1 text-zinc-400 hover:text-zinc-200"
              onClick={() => setMobileOpen(false)}
              aria-label="Fechar menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex-1 p-4 space-y-1 overflow-y-auto scrollbar-thin" aria-label="Menu principal">
            {navigation.map((item) => {
              const isActive = location.pathname === item.href;
              return (
                <NavLink
                  key={item.name}
                  to={item.href}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                    isActive
                      ? 'sidebar-link-active'
                      : 'text-zinc-400 hover:text-zinc-50 hover:bg-zinc-800/60'
                  }`}
                  onClick={() => setMobileOpen(false)}
                >
                  <item.icon className={`w-5 h-5 flex-shrink-0 ${
                    /* Active icon color */
                    isActive ? 'text-indigo-400' : 'text-zinc-400 hover:text-zinc-50'
                  }`} strokeWidth={1.75} aria-hidden="true" />
                  {item.name}
                </NavLink>
              );
            })}
          </nav>

          <div className="p-4 border-t border-zinc-950">
            <button
              onClick={handleSignOut}
              className="flex items-center gap-3 w-full px-3 py-2.5 rounded-md text-sm font-medium text-zinc-400 hover:bg-zinc-800/60 hover:text-rose-400 transition-colors"
            >
              <LogOut className="w-5 h-5 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
              Sair
            </button>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 zinc-950/80 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}
    </>
  );
}