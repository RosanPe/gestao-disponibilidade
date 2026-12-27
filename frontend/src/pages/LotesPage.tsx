import { getLotes } from '@/services/financeService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrapper, Td, Th, THead } from '@/components/ui/table';
import { formatCurrency, formatDateTimeBR } from '@/lib/utils';

export function LotesPage() {
  const { lotes, itens } = getLotes();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Lotes Financeiros
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Estrutura inicial preparada para agrupamento de disponibilidades aprovadas por competência e vínculo com{' '}
          <code className="font-mono">sharepoint_item_id</code>.
        </p>
      </div>

      <Alert variant="info">
        Módulo em estágio estrutural na Fase 1. A criação, rateio por obra (100%) e aprovação completa de lotes
        serão entregues na Fase 3 do Roadmap.
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Lotes Cadastrados</CardTitle>
        </CardHeader>
        <CardContent>
          <TableWrapper>
            <Table>
              <THead>
                <tr>
                  <Th>Código</Th>
                  <Th>Descrição</Th>
                  <Th>Competência</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Valor Total</Th>
                  <Th>Criado em</Th>
                </tr>
              </THead>
              <tbody>
                {lotes.map((lote) => (
                  <tr key={lote.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <Td className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {lote.codigo}
                    </Td>
                    <Td>{lote.descricao}</Td>
                    <Td>{lote.competencia}</Td>
                    <Td>
                      <Badge variant={lote.status === 'Fechado' ? 'green' : 'blue'}>{lote.status}</Badge>
                    </Td>
                    <Td className="text-right font-semibold">{formatCurrency(lote.valor_total)}</Td>
                    <Td className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDateTimeBR(lote.created_at)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableWrapper>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Itens Vinculados (Proteção contra Exclusão Física)</CardTitle>
        </CardHeader>
        <CardContent>
          <TableWrapper>
            <Table>
              <THead>
                <tr>
                  <Th>Lote</Th>
                  <Th>Protocolo</Th>
                  <Th>ID SharePoint</Th>
                  <Th>Obra</Th>
                  <Th className="text-right">Valor Incluído</Th>
                </tr>
              </THead>
              <tbody>
                {itens.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <Td className="font-mono text-xs font-semibold">{item.lote_codigo}</Td>
                    <Td className="font-mono text-xs">{item.protocolo}</Td>
                    <Td className="font-mono text-xs">{item.sharepoint_item_id}</Td>
                    <Td className="font-mono text-xs">{item.obra ?? '-'}</Td>
                    <Td className="text-right font-medium">{formatCurrency(item.valor_incluido)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableWrapper>
        </CardContent>
      </Card>
    </div>
  );
}
