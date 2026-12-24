import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { loadDashboardSnapshot, type DashboardSnapshot } from '@/services/dashboardService';
import { DashboardKpiGrid } from '@/features/dashboard/DashboardKpiGrid';
import { DashboardCharts } from '@/features/dashboard/DashboardCharts';
import { Select } from '@/components/ui/form-controls';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';

export function DashboardPage() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [empresa, setEmpresa] = useState('');
  const [contrato, setContrato] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await loadDashboardSnapshot({ empresa, contrato, status });
      setSnapshot(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresa, contrato, status]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">
            Indicadores consolidados a partir de <code className="font-mono">disponibilidades_mirror</code> (sem
            chamadas diretas ao SharePoint).
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </Button>
      </div>

      {/* Filtros globais */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <Select aria-label="Filtrar por empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
          <option value="">Todas as empresas</option>
          {snapshot?.filterOptions.empresas.map((emp) => (
            <option key={emp} value={emp}>
              {emp}
            </option>
          ))}
        </Select>

        <Select aria-label="Filtrar por contrato" value={contrato} onChange={(e) => setContrato(e.target.value)}>
          <option value="">Todos os contratos</option>
          {snapshot?.filterOptions.contratos.map((ct) => (
            <option key={ct} value={ct}>
              {ct}
            </option>
          ))}
        </Select>

        <Select aria-label="Filtrar por status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todos os status</option>
          <option value="Pendente">Pendente</option>
          <option value="Em análise">Em análise</option>
          <option value="Aprovada">Aprovada</option>
          <option value="Reprovada">Reprovada</option>
          <option value="Complementação solicitada">Complementação solicitada</option>
        </Select>
      </div>

      {!snapshot ? (
        <Alert variant="info">Carregando indicadores…</Alert>
      ) : (
        <>
          <DashboardKpiGrid kpis={snapshot.kpis} />
          <DashboardCharts snapshot={snapshot} />
        </>
      )}
    </div>
  );
}
