import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/auth/AuthContext';
import { ProtectedRoute } from '@/auth/ProtectedRoute';
import { PublicLayout } from '@/layouts/PublicLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { SolicitarPage } from '@/pages/SolicitarPage';
import { ConfirmacaoPage } from '@/pages/ConfirmacaoPage';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { DisponibilidadesListPage } from '@/pages/DisponibilidadesListPage';
import { DisponibilidadeDetailPage } from '@/pages/DisponibilidadeDetailPage';
import { CalendarioPage } from '@/pages/CalendarioPage';
import { LotesPage } from '@/pages/LotesPage';
import { PagamentosPage } from '@/pages/PagamentosPage';
import { ObrasPage } from '@/pages/ObrasPage';
import { AuditoriaPage } from '@/pages/AuditoriaPage';
import { ConfiguracoesPage } from '@/pages/ConfiguracoesPage';

export function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/solicitar" replace />} />

          {/* Portal Público */}
          <Route element={<PublicLayout />}>
            <Route path="/solicitar" element={<SolicitarPage />} />
            <Route path="/confirmacao" element={<ConfirmacaoPage />} />
          </Route>

          {/* Login Administrativo */}
          <Route path="/gestao/login" element={<LoginPage />} />

          {/* Portal Administrativo Protegido */}
          <Route element={<ProtectedRoute />}>
            <Route path="/gestao" element={<AdminLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="disponibilidades" element={<DisponibilidadesListPage />} />
              <Route path="disponibilidades/:id" element={<DisponibilidadeDetailPage />} />
              <Route path="calendario" element={<CalendarioPage />} />
              <Route path="lotes" element={<LotesPage />} />
              <Route path="pagamentos" element={<PagamentosPage />} />
              <Route path="obras" element={<ObrasPage />} />
              <Route path="auditoria" element={<AuditoriaPage />} />
              <Route path="configuracoes" element={<ConfiguracoesPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/solicitar" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}

export default App;
