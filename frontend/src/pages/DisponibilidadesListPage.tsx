import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Search } from 'lucide-react';
import { listAvailabilities } from '@/services/availabilityService';
import {
  AVAILABILITY_STATUSES,
  EMPRESAS_PERMITIDAS,
  REGIONAIS_PERMITIDAS,
  type Disponibilidade,
} from '@/types/domain';
import { formatCurrency, formatDateBR, formatDateTimeBR } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/form-controls';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableWrapper, Td, Th, THead } from '@/components/ui/table';

export function DisponibilidadesListPage() {
  const [items, setItems] = useState<Disponibilidade[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [search, setSearch] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [regional, setRegional] = useState('');
  const [obra, setObra] = useState('');
  const [status, setStatus] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');

  useEffect(() => {
    void listAvailabilities({
      search,
      empresa,
      regional,
      obra,
      status,
      dataInicio,
      dataFim,
      page,
      pageSize,
    }).then((res) => {
      setItems(res.items);
      setTotal(res.total);
    });
  }, [search, empresa, regional, obra, status, dataInicio, dataFim, page]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Disponibilidades</h1>
          <p className="text-sm text-slate-500">
            Consulta rápida no banco espelho ({total} registro{total === 1 ? '' : 's'} ativo{total === 1 ? '' : 's'}).
          </p>
        </div>
        <Link to="/solicitar">
          <Button size="sm">Nova solicitação pública</Button>
        </Link>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar protocolo, solicitante, obra…"
                className="pl-9"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <Select
              aria-label="Empresa"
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
              value={regional}
              onChange={(e) => {
                setRegional(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas regionais</option>
              {REGIONAIS_PERMITIDAS.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos status</option>
              {AVAILABILITY_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>

            <Input
              placeholder="Obra (ex.: 010260000)"
              aria-label="Obra"
              value={obra}
              inputMode="numeric"
              onChange={(e) => {
                setObra(e.target.value.replace(/\D/g, ''));
                setPage(1);
              }}
            />

            <div className="flex gap-1.5 sm:col-span-2 lg:col-span-2">
              <Input
                type="date"
                aria-label="Data inicial"
                value={dataInicio}
                onChange={(e) => {
                  setDataInicio(e.target.value);
                  setPage(1);
                }}
              />
              <Input
                type="date"
                aria-label="Data final"
                value={dataFim}
                onChange={(e) => {
                  setDataFim(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <TableWrapper>
            <Table>
              <THead>
                <tr>
                  <Th>Protocolo</Th>
                  <Th>Solicitante</Th>
                  <Th>Empresa</Th>
                  <Th>Regional</Th>
                  <Th>Obra</Th>
                  <Th>Período</Th>
                  <Th className="text-right">Valor Solicitado</Th>
                  <Th>Status</Th>
                  <Th>Envio</Th>
                  <Th className="text-right">Ações</Th>
                </tr>
              </THead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <Td colSpan={10} className="py-10 text-center text-slate-500">
                      Nenhum registro encontrado com os filtros aplicados.
                    </Td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <Td className="font-mono text-xs font-semibold text-slate-900">{item.protocolo}</Td>
                      <Td className="font-medium text-slate-900">{item.solicitante}</Td>
                      <Td className="whitespace-nowrap">{item.empresa}</Td>
                      <Td>{item.regional}</Td>
                      <Td className="font-mono text-xs">{item.obra}</Td>
                      <Td className="whitespace-nowrap text-xs">
                        {formatDateBR(item.data_inicio)} — {formatDateBR(item.data_fim)}
                      </Td>
                      <Td className="text-right font-medium whitespace-nowrap">
                        {formatCurrency(item.valor_solicitado)}
                      </Td>
                      <Td>
                        <StatusBadge status={item.status} />
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-slate-500">
                        {formatDateTimeBR(item.created_at)}
                      </Td>
                      <Td className="text-right">
                        <Link to={`/gestao/disponibilidades/${item.sharepoint_item_id}`}>
                          <Button variant="outline" size="sm">
                            <Eye className="h-3.5 w-3.5" />
                            Detalhes
                          </Button>
                        </Link>
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </TableWrapper>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Página {page} de {totalPages}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Próxima
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
