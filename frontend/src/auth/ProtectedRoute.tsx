import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function ProtectedRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600 dark:bg-slate-950 dark:text-slate-300">
        Verificando sessão corporativa…
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/gestao/login" replace />;
  }

  return <Outlet />;
}
