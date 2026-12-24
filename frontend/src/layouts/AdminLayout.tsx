import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Building2,
  CalendarDays,
  CreditCard,
  FileSpreadsheet,
  FolderKanban,
  HardHat,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import { DemoBanner } from '@/components/DemoBanner';
import { useAuth } from '@/auth/AuthContext';
import { Select } from '@/components/ui/form-controls';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { AppRole } from '@/types/domain';

const NAV_ITEMS = [
  { to: '/gestao', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/gestao/disponibilidades', label: 'Disponibilidades', icon: FileSpreadsheet, end: false },
  { to: '/gestao/calendario', label: 'Calendário', icon: CalendarDays, end: false },
  { to: '/gestao/lotes', label: 'Lotes', icon: FolderKanban, end: false },
  { to: '/gestao/pagamentos', label: 'Pagamentos', icon: CreditCard, end: false },
  { to: '/gestao/obras', label: 'Obras', icon: HardHat, end: false },
  { to: '/gestao/auditoria', label: 'Auditoria', icon: History, end: false },
  { to: '/gestao/configuracoes', label: 'Configurações', icon: Settings, end: false },
];

const ALL_ROLES: AppRole[] = ['ADMIN', 'GESTOR', 'ANALISTA', 'FINANCEIRO', 'CONSULTA'];

export function AdminLayout() {
  const { user, isDemoMode, switchDemoRole, signOut } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await signOut();
    navigate('/gestao/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <DemoBanner />
      <div className="flex flex-1">
        {/* Overlay mobile */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-hidden
          />
        )}

        {/* Sidebar */}
        <aside
          className={cn(
            'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0',
            sidebarOpen ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
            <Link to="/gestao" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700 text-white">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold leading-tight text-slate-900">Disponibilidades</p>
                <p className="text-[11px] text-slate-500">Portal Administrativo</p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="rounded-md p-1 text-slate-500 lg:hidden"
              aria-label="Fechar menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 p-3">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-brand-50 text-brand-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )
                }
              >
                <item.icon className="h-4 w-4 shrink-0" />
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="border-t border-slate-200 p-3">
            <Link
              to="/solicitar"
              className="mb-2 flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Abrir Portal Público
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              Sair
            </button>
          </div>
        </aside>

        {/* Main */}
        <div className="flex flex-1 flex-col min-w-0">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 lg:hidden"
                aria-label="Abrir menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="hidden sm:block text-xs text-slate-500">
                Fonte de consulta: <span className="font-mono text-slate-700">disponibilidades_mirror</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {isDemoMode && user && (
                <div className="hidden md:flex items-center gap-2">
                  <span className="text-xs text-slate-500">Simular perfil:</span>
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

              <div className="text-right">
                <p className="text-xs font-semibold text-slate-900 leading-tight">{user?.email}</p>
                <div className="mt-0.5 flex items-center justify-end gap-1.5">
                  <Badge variant="blue" className="text-[10px] py-0">
                    {user?.role}
                  </Badge>
                </div>
              </div>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
