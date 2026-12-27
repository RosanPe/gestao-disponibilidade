import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  ExternalLink,
  FileSpreadsheet,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  X,
} from 'lucide-react';
import { DemoBanner } from '@/components/DemoBanner';
import { useAuth } from '@/auth/AuthContext';
import { Select } from '@/components/ui/form-controls';
import { Badge } from '@/components/ui/badge';
import { ThemeToggleButton } from '@/theme/ThemeContext';
import { cn } from '@/lib/utils';
import { canAccessSettings, type AppRole } from '@/types/domain';

const SIDEBAR_COLLAPSED_KEY = 'gestao-disp-sidebar-collapsed';

interface NavItem {
  to: string;
  label: string;
  icon: React.ElementType;
  end: boolean;
  ownerOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/gestao', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/gestao/disponibilidades', label: 'Disponibilidades', icon: FileSpreadsheet, end: false },
  { to: '/gestao/lotes', label: 'Lotes', icon: FolderKanban, end: false },
  { to: '/gestao/configuracoes', label: 'Configurações', icon: Settings, end: false, ownerOnly: true },
];

const ALL_ROLES: AppRole[] = ['ADMIN', 'GESTOR', 'ANALISTA', 'FINANCEIRO', 'CONSULTA'];

function readInitialCollapsed(): boolean {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function') {
      const saved = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    }
  } catch {
    // ignore storage errors
  }
  return true;
}

export function AdminLayout() {
  const { user, isDemoMode, switchDemoRole, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readInitialCollapsed);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed));
      }
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  const showSettings = canAccessSettings(user?.email);
  const visibleNavItems = NAV_ITEMS.filter((item) => !item.ownerOnly || showSettings);
  const isFullWidthSpreadsheet = location.pathname.startsWith('/gestao/disponibilidades');

  const handleLogout = async () => {
    await signOut();
    navigate('/gestao/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <DemoBanner />
      <div className="flex flex-1 min-h-0">
        {/* Overlay mobile */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/40 dark:bg-slate-950/70 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-hidden
          />
        )}

        {/* Sidebar */}
        <aside
          className={cn(
            'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white transition-all duration-200 dark:border-slate-800 dark:bg-slate-900 lg:static lg:translate-x-0 shrink-0',
            sidebarOpen ? 'translate-x-0 w-64' : '-translate-x-full w-64',
            sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-64',
          )}
        >
          <div
            className={cn(
              'flex h-16 items-center border-b border-slate-200 dark:border-slate-800',
              sidebarCollapsed ? 'justify-between px-4 lg:justify-center lg:px-2' : 'justify-between px-5',
            )}
          >
            <Link to="/gestao" className="flex items-center gap-2.5 min-w-0" title="Disponibilidades">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-700 text-white dark:bg-brand-600">
                <Building2 className="h-4 w-4" />
              </div>
              <div className={cn('min-w-0', sidebarCollapsed && 'lg:hidden')}>
                <p className="truncate text-sm font-semibold leading-tight text-slate-900 dark:text-slate-100">
                  Disponibilidades
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  Portal Administrativo
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Fechar menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 p-3">
            {visibleNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={item.label}
                aria-label={item.label}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    sidebarCollapsed && 'lg:justify-center lg:px-0',
                    isActive
                      ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-blue-300'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100',
                  )
                }
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span className={cn('truncate', sidebarCollapsed && 'lg:hidden')}>{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="border-t border-slate-200 p-3 space-y-2 dark:border-slate-800">
            <Link
              to="/solicitar"
              title="Abrir Portal Público"
              aria-label="Abrir Portal Público"
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
                sidebarCollapsed && 'lg:px-0',
              )}
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              <span className={cn(sidebarCollapsed && 'lg:hidden')}>Abrir Portal Público</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              title="Sair"
              aria-label="Sair"
              className={cn(
                'flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50',
                sidebarCollapsed && 'lg:px-0',
              )}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span className={cn(sidebarCollapsed && 'lg:hidden')}>Sair</span>
            </button>
          </div>
        </aside>

        {/* Main */}
        <div className="flex flex-1 flex-col min-w-0">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
                aria-label="Abrir menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => setSidebarCollapsed((prev) => !prev)}
                className="hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                aria-label={sidebarCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
                title={sidebarCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>

              <div className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
                Fonte de consulta:{' '}
                <span className="font-mono text-slate-700 dark:text-slate-300">disponibilidades_mirror</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {isDemoMode && user && (
                <div className="hidden md:flex items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Simular perfil:</span>
                  <Select
                    aria-label="Simular perfil de acesso"
                    className="h-8 w-36 text-xs"
                    value={user.role}
                    onChange={(e) => switchDemoRole(e.target.value as AppRole)}
                  >
                    {ALL_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <ThemeToggleButton />

              <div className="text-right hidden sm:block">
                <p className="text-xs font-semibold text-slate-900 leading-tight dark:text-slate-100">
                  {user?.email}
                </p>
                <div className="mt-0.5 flex items-center justify-end gap-1.5">
                  <Badge variant="blue" className="text-[10px] py-0">
                    {user?.role}
                  </Badge>
                </div>
              </div>
            </div>
          </header>

          <main
            className={cn(
              'flex-1 w-full',
              isFullWidthSpreadsheet ? 'max-w-none p-3 sm:p-4' : 'max-w-7xl mx-auto p-4 sm:p-6',
            )}
          >
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
