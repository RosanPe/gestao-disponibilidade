import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Plus, RotateCcw, Search } from 'lucide-react';
import { listAvailabilities } from '@/services/availabilityService';
import { getSharePointBaseUrl } from '@/services/settingsService';
import { resolveSharePointLinks } from '@/lib/sharepointLink';
import {
  AVAILABILITY_STATUSES,
  EMPRESAS_PERMITIDAS,
  REGIONAIS_PERMITIDAS,
  type Disponibilidade,
} from '@/types/domain';
import { cn, formatCurrency, formatDateBR, formatDateTimeBR } from '@/lib/utils';
import { DisponibilidadeActionModal } from '@/features/disponibilidades/DisponibilidadeActionModal';
import { Input, Select } from '@/components/ui/form-controls';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function DisponibilidadesListPage() {
  const [items, setItems] = useState<Disponibilidade[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [sharepointBaseUrl, setSharepointBaseUrl] = useState('');
  const [selectedItem, setSelectedItem] = useState<Disponibilidade | null>(null);
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [regional, setRegional] = useState('');
  const [obra, setObra] = useState('');
  const [status, setStatus] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');

  useEffect(() => {
    void getSharePointBaseUrl().then((url) => setSharepointBaseUrl(url));
  }, []);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listAvailabilities({
        search,
        empresa,
        regional,
        obra,
        status,
        dataInicio,
        dataFim,
        page,
        pageSize,
      });
      setItems(res.items);
      setTotal(res.total);
      setSelectedItem((current) => {
        if (!current) return null;
        return res.items.find((r) => r.sharepoint_item_id === current.sharepoint_item_id) ?? current;
      });
    } finally {
      setLoading(false);
    }
  }, [search, empresa, regional, obra, status, dataInicio, dataFim, page, pageSize]);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  const hasFilters = Boolean(search || empresa || regional || obra || status || dataInicio || dataFim);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const totals = useMemo(() => {
    const solicitado = items.reduce((acc, row) => acc + row.valor_solicitado, 0);
    const aprovado = items.reduce((acc, row) => acc + (row.valor_aprovado ?? 0), 0);
    return { solicitado, aprovado };
  }, [items]);

  const clearFilters = () => {
    setSearch('');
    setEmpresa('');
    setRegional('');
    setObra('');
    setStatus('');
    setDataInicio('');
    setDataFim('');
    setPage(1);
  };

  return (
    <div className="flex flex-col gap-3 w-full">
      {/* Cabeçalho compacto */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Disponibilidades
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Planilha de gestão ({total} registro{total === 1 ? '' : 's'}) — clique em qualquer linha para abrir o
            card de decisão (aprovar, reprovar, pagar ou ver o anexo no SharePoint).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Limpar filtros
            </Button>
          )}
          <Link to="/solicitar">
            <Button size="sm">
              <Plus className="h-3.5 w-3.5" />
              Nova solicitação pública
            </Button>
          </Link>
        </div>
      </div>

      {/* Container estilo Excel full-width */}
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        {/* Barra de filtros e busca */}
        <div className="grid grid-cols-1 gap-2 border-b border-slate-300 bg-slate-50 p-2.5 sm:grid-cols-2 lg:grid-cols-12 dark:border-slate-700 dark:bg-slate-800/80">
          <div className="relative lg:col-span-3">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Buscar protocolo, solicitante, obra, descritivo…"
              className="h-9 pl-8 text-xs"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <Select
            aria-label="Empresa"
            className="h-9 text-xs lg:col-span-2"
            value={empresa}
            onChange={(e) => {
              setEmpresa(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todas empresas</option>
            {EMPRESAS_PERMITIDAS.map((emp) => (
              <option key={emp} value={emp}>
                {emp}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Regional"
            className="h-9 text-xs lg:col-span-1"
            value={regional}
            onChange={(e) => {
              setRegional(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Regional</option>
            {REGIONAIS_PERMITIDAS.map((reg) => (
              <option key={reg} value={reg}>
                {reg}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Status"
            className="h-9 text-xs lg:col-span-1"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Status</option>
            {AVAILABILITY_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </Select>

          <Input
            placeholder="Obra (nº)"
            aria-label="Obra"
            className="h-9 text-xs lg:col-span-2"
            value={obra}
            inputMode="numeric"
            onChange={(e) => {
              setObra(e.target.value.replace(/\D/g, ''));
              setPage(1);
            }}
          />

          <div className="flex gap-1.5 sm:col-span-2 lg:col-span-3">
            <Input
              type="date"
              aria-label="Data inicial"
              className="h-9 text-xs"
              value={dataInicio}
              onChange={(e) => {
                setDataInicio(e.target.value);
                setPage(1);
              }}
            />
            <Input
              type="date"
              aria-label="Data final"
              className="h-9 text-xs"
              value={dataFim}
              onChange={(e) => {
                setDataFim(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        {/* Grade estilo Excel */}
        <div className="max-h-[calc(100vh-260px)] min-h-[420px] w-full overflow-auto">
          <table className="w-full min-w-[1260px] border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <tr>
                <th className="w-10 border-b border-r border-slate-300 px-2 py-2 text-center dark:border-slate-700">
                  #
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2 whitespace-nowrap dark:border-slate-700">
                  Protocolo
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2 whitespace-nowrap dark:border-slate-700">
                  Status
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2 whitespace-nowrap dark:border-slate-700">
                  Solicitante
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2 whitespace-nowrap dark:border-slate-700">
                  Empresa
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2 whitespace-nowrap dark:border-slate-700">
                  Regional
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2 whitespace-nowrap dark:border-slate-700">
                  Obra
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2 whitespace-nowrap dark:border-slate-700">
                  Data
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2 text-right whitespace-nowrap dark:border-slate-700">
                  Valor Solicitado
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2 text-right whitespace-nowrap dark:border-slate-700">
                  Valor Aprovado
                </th>
                <th className="min-w-[240px] max-w-[340px] border-b border-r border-slate-300 px-2.5 py-2 dark:border-slate-700">
                  Descritivo / Justificativa
                </th>
                <th className="border-b border-r border-slate-300 px-2.5 py-2 whitespace-nowrap dark:border-slate-700">
                  Envio
                </th>
                <th className="w-20 border-b border-slate-300 px-2 py-2 text-center whitespace-nowrap dark:border-slate-700">
                  Anexo
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td
                    colSpan={13}
                    className="py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    Carregando disponibilidades…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={13}
                    className="py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    Nenhum registro encontrado com os filtros aplicados.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => {
                  const rowNum = (page - 1) * pageSize + idx + 1;
                  const isSelected = selectedItem?.sharepoint_item_id === item.sharepoint_item_id;
                  const files = resolveSharePointLinks(item, sharepointBaseUrl);
                  const primaryFile = files[0];

                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedItem(item)}
                      className={cn(
                        'cursor-pointer transition-colors',
                        isSelected
                          ? 'bg-brand-50 dark:bg-blue-950/60'
                          : idx % 2 === 1
                            ? 'bg-slate-50/70 hover:bg-blue-50/70 dark:bg-slate-800/30 dark:hover:bg-slate-800/80'
                            : 'bg-white hover:bg-blue-50/70 dark:bg-slate-900 dark:hover:bg-slate-800/80',
                      )}
                    >
                      <td className="border-b border-r border-slate-200 bg-slate-50/80 px-2 py-1.5 text-center font-mono text-[11px] text-slate-400 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-500">
                        {rowNum}
                      </td>
                      <td className="border-b border-r border-slate-200 px-2.5 py-1.5 font-mono font-semibold text-slate-900 whitespace-nowrap dark:border-slate-800 dark:text-slate-100">
                        {item.protocolo}
                      </td>
                      <td className="border-b border-r border-slate-200 px-2.5 py-1.5 whitespace-nowrap dark:border-slate-800">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="border-b border-r border-slate-200 px-2.5 py-1.5 font-medium text-slate-900 whitespace-nowrap dark:border-slate-800 dark:text-slate-100">
                        {item.solicitante}
                      </td>
                      <td className="border-b border-r border-slate-200 px-2.5 py-1.5 text-slate-700 whitespace-nowrap dark:border-slate-800 dark:text-slate-300">
                        {item.empresa}
                      </td>
                      <td className="border-b border-r border-slate-200 px-2.5 py-1.5 text-slate-700 whitespace-nowrap dark:border-slate-800 dark:text-slate-300">
                        {item.regional}
                      </td>
                      <td className="border-b border-r border-slate-200 px-2.5 py-1.5 font-mono text-slate-700 whitespace-nowrap dark:border-slate-800 dark:text-slate-300">
                        {item.obra}
                      </td>
                      <td className="border-b border-r border-slate-200 px-2.5 py-1.5 text-slate-700 whitespace-nowrap dark:border-slate-800 dark:text-slate-300">
                        {formatDateBR(item.data_inicio)}
                      </td>
                      <td className="border-b border-r border-slate-200 px-2.5 py-1.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap dark:border-slate-800 dark:text-slate-100">
                        {formatCurrency(item.valor_solicitado)}
                      </td>
                      <td className="border-b border-r border-slate-200 px-2.5 py-1.5 text-right font-mono font-semibold text-emerald-700 whitespace-nowrap dark:border-slate-800 dark:text-emerald-400">
                        {item.valor_aprovado !== null ? formatCurrency(item.valor_aprovado) : '—'}
                      </td>
                      <td
                        className="max-w-[340px] truncate border-b border-r border-slate-200 px-2.5 py-1.5 text-slate-600 dark:border-slate-800 dark:text-slate-300"
                        title={item.justificativa}
                      >
                        {item.justificativa}
                      </td>
                      <td className="border-b border-r border-slate-200 px-2.5 py-1.5 text-slate-500 whitespace-nowrap dark:border-slate-800 dark:text-slate-400">
                        {formatDateTimeBR(item.created_at)}
                      </td>
                      <td className="border-b border-slate-200 px-2 py-1 text-center dark:border-slate-800">
                        {primaryFile && files.length === 1 ? (
                          <a
                            href={primaryFile.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title={`Abrir ${primaryFile.nome} no SharePoint`}
                            aria-label={`Ver anexo de ${item.protocolo} no SharePoint`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-brand-200 bg-brand-50 text-brand-700 transition-colors hover:bg-brand-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </a>
                        ) : files.length > 1 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedItem(item);
                            }}
                            title={`${files.length} anexos no SharePoint — clique para escolher`}
                            aria-label={`Ver ${files.length} anexos de ${item.protocolo}`}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-brand-200 bg-brand-50 px-1.5 text-[11px] font-semibold text-brand-700 transition-colors hover:bg-brand-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            {files.length}
                          </button>
                        ) : (
                          <span
                            title="Sem link direto configurado"
                            className="inline-flex h-7 w-7 items-center justify-center text-slate-300 dark:text-slate-600"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Barra de status estilo Excel */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-300 bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Exibindo <strong className="text-slate-900 dark:text-slate-100">{items.length}</strong> de{' '}
              <strong className="text-slate-900 dark:text-slate-100">{total}</strong>
            </span>
            <span>
              Soma solicitada:{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {formatCurrency(totals.solicitado)}
              </strong>
            </span>
            <span>
              Soma aprovada:{' '}
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                {formatCurrency(totals.aprovado)}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="disp-page-size" className="hidden sm:inline text-slate-500 dark:text-slate-400">
              Linhas:
            </label>
            <Select
              id="disp-page-size"
              className="h-7 w-20 py-0 text-xs"
              value={String(pageSize)}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="100">100</option>
            </Select>

            <span className="px-1">
              Página {page} / {totalPages}
            </span>

            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2.5"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2.5"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Próxima
            </Button>
          </div>
        </div>
      </div>

      {/* Card modal de ação */}
      <DisponibilidadeActionModal
        item={selectedItem}
        sharepointBaseUrl={sharepointBaseUrl}
        onClose={() => setSelectedItem(null)}
        onUpdated={() => {
          void fetchItems();
        }}
        onDeleted={() => {
          setSelectedItem(null);
          void fetchItems();
        }}
      />
    </div>
  );
}
