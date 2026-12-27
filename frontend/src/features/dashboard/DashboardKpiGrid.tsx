import { Card, CardContent } from '@/components/ui/card';
import { formatCurrency } from '@/lib/utils';
import type { DashboardSnapshot } from '@/services/dashboardService';

export function DashboardKpiGrid({ kpis }: { kpis: DashboardSnapshot['kpis'] }) {
  const countCards = [
    {
      label: 'Total de disponibilidades',
      value: kpis.total,
      accent: 'text-slate-900 dark:text-slate-100',
    },
    { label: 'Pendentes', value: kpis.pendentes, accent: 'text-amber-700 dark:text-amber-400' },
    { label: 'Aprovadas', value: kpis.aprovadas, accent: 'text-emerald-700 dark:text-emerald-400' },
    { label: 'Reprovadas', value: kpis.reprovadas, accent: 'text-red-700 dark:text-red-400' },
    { label: 'Pagas', value: kpis.pagas, accent: 'text-brand-700 dark:text-blue-400' },
  ];

  const valueCards = [
    {
      label: 'Valor solicitado',
      value: formatCurrency(kpis.valorSolicitado),
      accent: 'text-slate-900 dark:text-slate-100',
    },
    {
      label: 'Valor aprovado',
      value: formatCurrency(kpis.valorAprovado),
      accent: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      label: 'Valor em lotes',
      value: formatCurrency(kpis.valorEmLotes),
      accent: 'text-brand-700 dark:text-blue-400',
    },
    {
      label: 'Valor pago',
      value: formatCurrency(kpis.valorPago),
      accent: 'text-emerald-800 dark:text-emerald-300',
    },
    {
      label: 'Saldo pendente',
      value: formatCurrency(kpis.saldoPendente),
      accent: 'text-amber-700 dark:text-amber-400',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {countCards.map((c) => (
          <Card key={c.label}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{c.label}</p>
              <p className={`mt-1.5 text-2xl font-bold ${c.accent}`}>{c.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {valueCards.map((c) => (
          <Card key={c.label}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{c.label}</p>
              <p className={`mt-1.5 text-lg font-bold ${c.accent}`}>{c.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
