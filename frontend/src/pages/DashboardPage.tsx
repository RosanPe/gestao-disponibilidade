import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { loadDashboardSnapshot, type DashboardSnapshot } from '@/services/dashboardService';
import { AVAILABILITY_STATUSES, EMPRESAS_PERMITIDAS, REGIONAIS_PERMITIDAS } from '@/types/domain';
import { DashboardKpiGrid } from '@/features/dashboard/DashboardKpiGrid';
import { DashboardCharts } from '@/features/dashboard/DashboardCharts';
import { Select } from '@/components/ui/form-controls';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';

export function DashboardPage() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [empresa, setEmpresa] = useState('');
  const [regional, setRegional] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await loadDashboardSnapshot({ empresa, regional, status });
      setSnapshot(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresa, regional, status]);

  const hasActiveFilters = Boolean(empresa || regional || status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Indicadores consolidados de disponibilidades por empresa, regional e status.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEmpresa('');
                setRegional('');
                setStatus('');
              }}
            >
              Limpar filtros
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>
      </div>

      {/* Filtros globais */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900">
        <Select aria-label="Filtrar por empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
          <option value="">Todas as empresas</option>
          {EMPRESAS_PERMITIDAS.map((emp) => (
            <option key={emp} value={emp}>
              {emp}
            </option>
          ))}
        </Select>

        <Select aria-label="Filtrar por regional" value={regional} onChange={(e) => setRegional(e.target.value)}>
          <option value="">Todas as regionais</option>
          {REGIONAIS_PERMITIDAS.map((reg) => (
            <option key={reg} value={reg}>
              {reg}
            </option>
          ))}
        </Select>

        <Select aria-label="Filtrar por status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todos os status</option>
          {AVAILABILITY_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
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
