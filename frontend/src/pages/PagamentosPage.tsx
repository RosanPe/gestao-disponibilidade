import { useEffect, useState } from 'react';
import { getAllActiveAvailabilities } from '@/services/availabilityService';
import { getLotes, getPagamentos } from '@/services/financeService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrapper, Td, Th, THead } from '@/components/ui/table';
import { formatCurrency, formatDateBR } from '@/lib/utils';

export function PagamentosPage() {
  const pagamentos = getPagamentos();
  const { itens } = getLotes();
  const [totais, setTotais] = useState({ solicitado: 0, aprovado: 0 });

  useEffect(() => {
    void getAllActiveAvailabilities().then((all) => {
      setTotais({
        solicitado: all.reduce((sum, i) => sum + i.valor_solicitado, 0),
        aprovado: all.reduce((sum, i) => sum + (i.valor_aprovado ?? 0), 0),
      });
    });
  }, []);

  const emLote = itens.reduce((sum, i) => sum + i.valor_incluido, 0);
  const pago = pagamentos.filter((p) => p.status === 'Pago').reduce((sum, p) => sum + p.valor_pago, 0);
  const saldoPendente = Math.max(0, totais.aprovado - pago);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Pagamentos</h1>
        <p className="text-sm text-slate-500">
          Separação explícita entre valores solicitados, aprovados, incluídos em lote, pagos e saldo pendente.
        </p>
      </div>

      <Alert variant="info">
        Aprovação técnica não representa pagamento realizado. O banco de dados impõe{' '}
        <code className="font-mono">idempotency_key UNIQUE</code> em <code className="font-mono">pagamentos</code>{' '}
        para impedir duplicidade.
      </Alert>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Solicitado', val: totais.solicitado, cls: 'text-slate-900' },
          { label: 'Aprovado', val: totais.aprovado, cls: 'text-emerald-700' },
          { label: 'Em lote', val: emLote, cls: 'text-brand-700' },
          { label: 'Pago', val: pago, cls: 'text-emerald-800' },
          { label: 'Saldo pendente', val: saldoPendente, cls: 'text-amber-700' },
        ].map((card) => (
          <Card key={card.label}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <p className={`mt-1 text-lg font-bold ${card.cls}`}>{formatCurrency(card.val)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Liquidações Registradas</CardTitle>
        </CardHeader>
        <CardContent>
          <TableWrapper>
            <Table>
              <THead>
                <tr>
                  <Th>Protocolo</Th>
                  <Th>Lote</Th>
                  <Th>Referência</Th>
                  <Th>Data</Th>
                  <Th>Status</Th>
                  <Th>Chave Idempotência</Th>
                  <Th className="text-right">Valor Pago</Th>
                </tr>
              </THead>
              <tbody>
                {pagamentos.map((p) => (
                  <tr key={p.id}>
                    <Td className="font-mono text-xs font-semibold">{p.protocolo}</Td>
                    <Td className="font-mono text-xs">{p.lote_codigo ?? '-'}</Td>
                    <Td className="font-mono text-xs">{p.referencia_bancaria}</Td>
                    <Td>{formatDateBR(p.data_pagamento)}</Td>
                    <Td>
                      <Badge variant={p.status === 'Pago' ? 'green' : 'yellow'}>{p.status}</Badge>
                    </Td>
                    <Td className="font-mono text-[11px] text-slate-500">{p.idempotency_key}</Td>
                    <Td className="text-right font-semibold">{formatCurrency(p.valor_pago)}</Td>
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
