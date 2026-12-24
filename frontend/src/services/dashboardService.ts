import { getAllActiveAvailabilities } from './availabilityService';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { DEMO_LOTE_ITENS, DEMO_PAGAMENTOS } from './demoData';
import { EMPRESAS_PERMITIDAS, REGIONAIS_PERMITIDAS, type Disponibilidade } from '@/types/domain';

export interface MonthlyMetricRow {
  chave: string; // YYYY-MM
  ano: string; // YYYY
  mesNum: number; // 1..12
  solicitado: number;
  aprovado: number;
  quantidade: number;
  quantidadeAprovada: number;
}

export interface DashboardSnapshot {
  kpis: {
    total: number;
    pendentes: number;
    aprovadas: number;
    reprovadas: number;
    pagas: number;
    valorSolicitado: number;
    valorAprovado: number;
    valorEmLotes: number;
    valorPago: number;
    saldoPendente: number;
  };
  monthlyRows: MonthlyMetricRow[];
  availableYears: string[];
  byEmpresa: Array<{ empresa: string; valor: number; quantidade: number }>;
  byStatus: Array<{ status: string; quantidade: number }>;
  byRegional: Array<{ regional: string; valor: number; quantidade: number }>;
  filterOptions: {
    empresas: string[];
    regionais: string[];
  };
}

export async function loadDashboardSnapshot(filters?: {
  empresa?: string;
  regional?: string;
  status?: string;
}): Promise<DashboardSnapshot> {
  const all = await getAllActiveAvailabilities();
  const availableYears = Array.from(new Set(all.map((i) => i.data_inicio.slice(0, 4)))).sort((a, b) =>
    b.localeCompare(a),
  );

  const items: Disponibilidade[] = all.filter((i) => {
    if (filters?.empresa && i.empresa !== filters.empresa) return false;
    if (filters?.regional && i.regional !== filters.regional) return false;
    if (filters?.status && i.status !== filters.status) return false;
    return true;
  });

  const spIds = new Set(items.map((i) => i.sharepoint_item_id));
  const valorSolicitado = items.reduce((sum, i) => sum + i.valor_solicitado, 0);
  const valorAprovado = items.reduce((sum, i) => sum + (i.valor_aprovado ?? 0), 0);

  let valorEmLotes = 0;
  let valorPago = 0;

  if (!isSupabaseConfigured || !supabase) {
    valorEmLotes = DEMO_LOTE_ITENS.filter((li) => spIds.has(li.sharepoint_item_id)).reduce(
      (sum, li) => sum + li.valor_incluido,
      0,
    );
    valorPago = DEMO_PAGAMENTOS.filter(
      (p) => spIds.has(p.sharepoint_item_id) && p.status === 'Pago',
    ).reduce((sum, p) => sum + p.valor_pago, 0);
  } else {
    const [{ data: loteItens }, { data: pagamentos }] = await Promise.all([
      supabase.from('lote_itens').select('sharepoint_item_id, valor_incluido'),
      supabase.from('pagamentos').select('sharepoint_item_id, valor_pago, status'),
    ]);
    valorEmLotes = (loteItens ?? [])
      .filter((li) => spIds.has(String(li.sharepoint_item_id)))
      .reduce((sum, li) => sum + Number(li.valor_incluido ?? 0), 0);
    valorPago = (pagamentos ?? [])
      .filter((p) => spIds.has(String(p.sharepoint_item_id)) && p.status === 'Pago')
      .reduce((sum, p) => sum + Number(p.valor_pago ?? 0), 0);
  }

  const monthMap = new Map<string, MonthlyMetricRow>();
  const empresaMap = new Map<string, { valor: number; quantidade: number }>();
  const statusMap = new Map<string, number>();
  const regionalMap = new Map<string, { valor: number; quantidade: number }>();

  for (const item of items) {
    const chave = item.data_inicio.slice(0, 7);
    const ano = item.data_inicio.slice(0, 4);
    const mesNum = Number(item.data_inicio.slice(5, 7));

    const m = monthMap.get(chave) ?? {
      chave,
      ano,
      mesNum,
      solicitado: 0,
      aprovado: 0,
      quantidade: 0,
      quantidadeAprovada: 0,
    };
    m.solicitado += item.valor_solicitado;
    m.aprovado += item.valor_aprovado ?? 0;
    m.quantidade += 1;
    if (item.status === 'Aprovada' || item.status === 'Paga') {
      m.quantidadeAprovada += 1;
    }
    monthMap.set(chave, m);

    const e = empresaMap.get(item.empresa) ?? { valor: 0, quantidade: 0 };
    e.valor += item.valor_solicitado;
    e.quantidade += 1;
    empresaMap.set(item.empresa, e);

    statusMap.set(item.status, (statusMap.get(item.status) ?? 0) + 1);

    const r = regionalMap.get(item.regional) ?? { valor: 0, quantidade: 0 };
    r.valor += item.valor_solicitado;
    r.quantidade += 1;
    regionalMap.set(item.regional, r);
  }

  return {
    kpis: {
      total: items.length,
      pendentes: items.filter((i) => i.status === 'Pendente').length,
      aprovadas: items.filter((i) => i.status === 'Aprovada').length,
      reprovadas: items.filter((i) => i.status === 'Reprovada').length,
      pagas: items.filter((i) => i.status === 'Paga').length,
      valorSolicitado,
      valorAprovado,
      valorEmLotes,
      valorPago,
      saldoPendente: Math.max(0, valorAprovado - valorPago),
    },
    monthlyRows: Array.from(monthMap.values()).sort((a, b) => a.chave.localeCompare(b.chave)),
    availableYears,
    byEmpresa: Array.from(empresaMap.entries()).map(([empresa, vals]) => ({ empresa, ...vals })),
    byStatus: Array.from(statusMap.entries()).map(([status, quantidade]) => ({ status, quantidade })),
    byRegional: Array.from(regionalMap.entries()).map(([regional, vals]) => ({ regional, ...vals })),
    filterOptions: {
      empresas: [...EMPRESAS_PERMITIDAS],
      regionais: [...REGIONAIS_PERMITIDAS],
    },
  };
}
