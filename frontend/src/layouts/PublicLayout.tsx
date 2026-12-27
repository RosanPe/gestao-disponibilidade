import { Link, Outlet } from 'react-router-dom';
import { Building2, ShieldCheck } from 'lucide-react';
import { DemoBanner } from '@/components/DemoBanner';
import { ThemeToggleButton } from '@/theme/ThemeContext';

export function PublicLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <DemoBanner />
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/solicitar" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 text-white dark:bg-brand-600">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold leading-tight text-slate-900 dark:text-slate-100">
                Portal de Disponibilidades
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Registro Externo de Solicitações
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <ThemeToggleButton />
            <Link
              to="/gestao"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ShieldCheck className="h-4 w-4 text-brand-700 dark:text-blue-400" />
              Acesso Administrativo
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-5xl px-4 text-center text-xs text-slate-500 dark:text-slate-400 sm:px-6">
          Plataforma de Gestão de Disponibilidades
        </div>
      </footer>
    </div>
  );
}
