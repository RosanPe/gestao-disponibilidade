import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RotateCcw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/form-controls';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/theme/ThemeContext';
import { formatCurrency } from '@/lib/utils';
import type { DashboardSnapshot } from '@/services/dashboardService';

const STATUS_COLORS: Record<string, string> = {
  Pendente: '#d97706',
  Aprovada: '#059669',
  Reprovada: '#dc2626',
  Paga: '#2563eb',
};

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

type PeriodFilter = 'ALL' | 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'S1' | 'S2';
type ChartMetric = 'valor' | 'quantidade';

function matchesPeriod(mesNum: number, period: PeriodFilter): boolean {
  switch (period) {
    case 'Q1':
      return mesNum >= 1 && mesNum <= 3;
    case 'Q2':
      return mesNum >= 4 && mesNum <= 6;
    case 'Q3':
      return mesNum >= 7 && mesNum <= 9;
    case 'Q4':
      return mesNum >= 10 && mesNum <= 12;
    case 'S1':
      return mesNum >= 1 && mesNum <= 6;
    case 'S2':
      return mesNum >= 7 && mesNum <= 12;
    default:
      return true;
  }
}

export function DashboardCharts({ snapshot }: { snapshot: DashboardSnapshot }) {
  const { isDark } = useTheme();
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [period, setPeriod] = useState<PeriodFilter>('ALL');
  const [metric, setMetric] = useState<ChartMetric>('valor');

  const gridStroke = isDark ? '#334155' : '#e2e8f0';
  const tickFill = isDark ? '#cbd5e1' : '#475569';
  const tooltipStyle = isDark
    ? {
        backgroundColor: '#0f172a',
        border: '1px solid #334155',
        borderRadius: '8px',
        color: '#f1f5f9',
      }
    : {
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '8px',
        color: '#0f172a',
      };

  const monthlyFiltered = useMemo(() => {
    const filtered = snapshot.monthlyRows.filter((row) => {
      if (selectedYear !== 'ALL' && row.ano !== selectedYear) return false;
      if (!matchesPeriod(row.mesNum, period)) return false;
      return true;
    });

    return filtered.map((row) => ({
      ...row,
      label:
        selectedYear === 'ALL'
          ? `${MONTH_LABELS[row.mesNum - 1]}/${row.ano.slice(-2)}`
          : MONTH_LABELS[row.mesNum - 1],
    }));
  }, [snapshot.monthlyRows, selectedYear, period]);

  const periodSummary = useMemo(() => {
    const solicitado = monthlyFiltered.reduce((sum, r) => sum + r.solicitado, 0);
    const aprovado = monthlyFiltered.reduce((sum, r) => sum + r.aprovado, 0);
    const qtdTotal = monthlyFiltered.reduce((sum, r) => sum + r.quantidade, 0);
    const qtdAprovada = monthlyFiltered.reduce((sum, r) => sum + r.quantidadeAprovada, 0);
    const taxaAprovacao = solicitado > 0 ? Math.round((aprovado / solicitado) * 100) : 0;
    return { solicitado, aprovado, qtdTotal, qtdAprovada, taxaAprovacao };
  }, [monthlyFiltered]);

  const isFiltered = selectedYear !== 'ALL' || period !== 'ALL' || metric !== 'valor';

  return (
    <div className="space-y-4">
      {/* Gráfico principal em destaque com filtros profissionais */}
      <Card>
        <CardHeader className="gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle>Solicitado × Aprovado por Mês</CardTitle>
            <CardDescription>
              Comparativo mensal com recorte por ano, trimestre/semestre e métrica.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filtrar gráfico por ano"
              className="h-9 w-36 text-xs"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
            >
              <option value="ALL">Todos os anos</option>
              {snapshot.availableYears.map((year) => (
                <option key={year} value={year}>
                  Ano {year}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filtrar gráfico por período"
              className="h-9 w-48 text-xs"
              value={period}
              onChange={(e) => setPeriod(e.target.value as PeriodFilter)}
            >
              <option value="ALL">Ano completo</option>
              <option value="Q1">1º Trimestre (Jan–Mar)</option>
              <option value="Q2">2º Trimestre (Abr–Jun)</option>
              <option value="Q3">3º Trimestre (Jul–Set)</option>
              <option value="Q4">4º Trimestre (Out–Dez)</option>
              <option value="S1">1º Semestre (Jan–Jun)</option>
              <option value="S2">2º Semestre (Jul–Dez)</option>
            </Select>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setMetric('valor')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  metric === 'valor'
                    ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-900 dark:text-blue-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                }`}
              >
                Valores (R$)
              </button>
              <button
                type="button"
                onClick={() => setMetric('quantidade')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  metric === 'quantidade'
                    ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-900 dark:text-blue-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                }`}
              >
                Quantidade
              </button>
            </div>

            {isFiltered && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedYear('ALL');
                  setPeriod('ALL');
                  setMetric('valor');
                }}
                aria-label="Limpar filtros do gráfico"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Resetar
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Mini-resumo do período filtrado */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {metric === 'valor' ? 'Total solicitado no recorte' : 'Solicitações no recorte'}
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                {metric === 'valor' ? formatCurrency(periodSummary.solicitado) : periodSummary.qtdTotal}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {metric === 'valor' ? 'Total aprovado no recorte' : 'Aprovadas / Pagas no recorte'}
              </p>
              <p className="mt-0.5 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                {metric === 'valor' ? formatCurrency(periodSummary.aprovado) : periodSummary.qtdAprovada}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Taxa de aprovação (valor)
              </p>
              <p className="mt-0.5 text-sm font-bold text-brand-700 dark:text-blue-400">
                {periodSummary.taxaAprovacao}%
              </p>
            </div>
          </div>

          <div className="h-80">
            {monthlyFiltered.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Nenhum registro encontrado para o período selecionado.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyFiltered} barGap={6}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: tickFill }} />
                  <YAxis tick={{ fontSize: 12, fill: tickFill }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number) => (metric === 'valor' ? formatCurrency(val) : `${val} reg.`)}
                  />
                  <Legend />
                  {metric === 'valor' ? (
                    <>
                      <Bar dataKey="solicitado" name="Solicitado (R$)" fill="#2563eb" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="aprovado" name="Aprovado (R$)" fill="#059669" radius={[4, 4, 0, 0]} />
                    </>
                  ) : (
                    <>
                      <Bar dataKey="quantidade" name="Solicitações" fill="#2563eb" radius={[4, 4, 0, 0]} />
                      <Bar
                        dataKey="quantidadeAprovada"
                        name="Aprovadas / Pagas"
                        fill="#059669"
                        radius={[4, 4, 0, 0]}
                      />
                    </>
                  )}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Gráficos secundários */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Distribuição por Status</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={snapshot.byStatus}
                  dataKey="quantidade"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  outerRadius={82}
                  label
                >
                  {snapshot.byStatus.map((entry) => (
                    <Cell key={entry.status} fill={STATUS_COLORS[entry.status] ?? '#64748b'} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Valor Solicitado por Empresa</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={snapshot.byEmpresa} layout="vertical" margin={{ left: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis type="number" tick={{ fontSize: 11, fill: tickFill }} />
                <YAxis type="category" dataKey="empresa" width={110} tick={{ fontSize: 11, fill: tickFill }} />
                <Tooltip contentStyle={tooltipStyle} formatter={(val: number) => formatCurrency(val)} />
                <Bar dataKey="valor" name="Valor" fill="#1d4ed8" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Valor Solicitado por Regional</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={snapshot.byRegional}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="regional" tick={{ fontSize: 12, fill: tickFill }} />
                <YAxis tick={{ fontSize: 11, fill: tickFill }} />
                <Tooltip contentStyle={tooltipStyle} formatter={(val: number) => formatCurrency(val)} />
                <Bar dataKey="valor" name="Valor" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
