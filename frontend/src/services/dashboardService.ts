import { getAllActiveAvailabilities } from './availabilityService';
import { DEMO_LOTE_ITENS, DEMO_PAGAMENTOS } from './demoData';
import type { Disponibilidade } from '@/types/domain';

export interface DashboardSnapshot {
  kpis: {
    total: number;
    pendentes: number;
    emAnalise: number;
    aprovadas: number;
    reprovadas: number;
    valorSolicitado: number;
    valorAprovado: number;
    valorEmLotes: number;
    valorPago: number;
    saldoPendente: number;
  };
  byMonth: Array<{ mes: string; solicitado: number; aprovado: number }>;
  byEmpresa: Array<{ empresa: string; valor: number; quantidade: number }>;
  byStatus: Array<{ status: string; quantidade: number }>;
  byObra: Array<{ obra: string; valor: number }>;
  filterOptions: {
    empresas: string[];
    contratos: string[];
  };
}

export async function loadDashboardSnapshot(filters?: {
  empresa?: string;
  contrato?: string;
  status?: string;
}): Promise<DashboardSnapshot> {
  const all = await getAllActiveAvailabilities();
  const empresas = Array.from(new Set(all.map((i) => i.empresa))).sort();
  const contratos = Array.from(new Set(all.map((i) => i.contrato))).sort();

  const items: Disponibilidade[] = all.filter((i) => {
    if (filters?.empresa && i.empresa !== filters.empresa) return false;
    if (filters?.contrato && i.contrato !== filters.contrato) return false;
    if (filters?.status && i.status !== filters.status) return false;
    return true;
  });

  const spIds = new Set(items.map((i) => i.sharepoint_item_id));
  const valorSolicitado = items.reduce((sum, i) => sum + i.valor_solicitado, 0);
  const valorAprovado = items.reduce((sum, i) => sum + (i.valor_aprovado ?? 0), 0);
  const valorEmLotes = DEMO_LOTE_ITENS.filter((li) => spIds.has(li.sharepoint_item_id)).reduce(
    (sum, li) => sum + li.valor_incluido,
    0,
  );
  const valorPago = DEMO_PAGAMENTOS.filter(
    (p) => spIds.has(p.sharepoint_item_id) && p.status === 'Pago',
  ).reduce((sum, p) => sum + p.valor_pago, 0);

  const monthMap = new Map<string, { solicitado: number; aprovado: number }>();
  const empresaMap = new Map<string, { valor: number; quantidade: number }>();
  const statusMap = new Map<string, number>();
  const obraMap = new Map<string, number>();

  for (const item of items) {
    const mes = item.data_inicio.slice(0, 7);
    const m = monthMap.get(mes) ?? { solicitado: 0, aprovado: 0 };
    m.solicitado += item.valor_solicitado;
    m.aprovado += item.valor_aprovado ?? 0;
    monthMap.set(mes, m);

    const e = empresaMap.get(item.empresa) ?? { valor: 0, quantidade: 0 };
    e.valor += item.valor_solicitado;
    e.quantidade += 1;
    empresaMap.set(item.empresa, e);

    statusMap.set(item.status, (statusMap.get(item.status) ?? 0) + 1);

    const obraKey = item.obra_codigo ?? 'Sem obra';
    obraMap.set(obraKey, (obraMap.get(obraKey) ?? 0) + item.valor_solicitado);
  }

  return {
    kpis: {
      total: items.length,
      pendentes: items.filter((i) => i.status === 'Pendente').length,
      emAnalise: items.filter((i) => i.status === 'Em análise').length,
      aprovadas: items.filter((i) => i.status === 'Aprovada').length,
      reprovadas: items.filter((i) => i.status === 'Reprovada').length,
      valorSolicitado,
      valorAprovado,
      valorEmLotes,
      valorPago,
      saldoPendente: Math.max(0, valorAprovado - valorPago),
    },
    byMonth: Array.from(monthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mes, vals]) => ({ mes, ...vals })),
    byEmpresa: Array.from(empresaMap.entries()).map(([empresa, vals]) => ({ empresa, ...vals })),
    byStatus: Array.from(statusMap.entries()).map(([status, quantidade]) => ({ status, quantidade })),
    byObra: Array.from(obraMap.entries()).map(([obra, valor]) => ({ obra, valor })),
    filterOptions: { empresas, contratos },
  };
}
