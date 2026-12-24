import { useEffect, useState } from 'react';
import { getAuditLogs } from '@/services/availabilityService';
import type { AuditLogEntry } from '@/types/domain';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrapper, Td, Th, THead } from '@/components/ui/table';
import { formatDateTimeBR } from '@/lib/utils';

export function AuditoriaPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);

  useEffect(() => {
    void getAuditLogs().then(setLogs);
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Auditoria</h1>
        <p className="text-sm text-slate-500">
          Histórico imutável de operações. Registros de auditoria são preservados mesmo após exclusões.
        </p>
      </div>

      <Alert variant="info">
        A tabela <code className="font-mono">audit_logs</code> possui proteção por RLS e trigger que impede{' '}
        <code className="font-mono">UPDATE</code> e <code className="font-mono">DELETE</code>, e sanitiza logs para
        nunca persistir Base64 ou segredos.
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Eventos Registrados</CardTitle>
        </CardHeader>
        <CardContent>
          <TableWrapper>
            <Table>
              <THead>
                <tr>
                  <Th>Data/Hora</Th>
                  <Th>Ação</Th>
                  <Th>Protocolo</Th>
                  <Th>Usuário</Th>
                  <Th>Perfil</Th>
                  <Th>Justificativa / Detalhe</Th>
                </tr>
              </THead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <Td className="whitespace-nowrap text-xs text-slate-500">
                      {formatDateTimeBR(log.created_at)}
                    </Td>
                    <Td className="font-mono text-xs font-semibold text-brand-700">{log.action}</Td>
                    <Td className="font-mono text-xs">{log.protocolo ?? '-'}</Td>
                    <Td className="text-xs">{log.actor_email}</Td>
                    <Td className="text-xs font-medium">{log.actor_role}</Td>
                    <Td className="text-xs text-slate-600">{log.reason ?? '-'}</Td>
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
