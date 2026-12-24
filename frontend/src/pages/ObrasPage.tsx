import { getObras } from '@/services/financeService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableWrapper, Td, Th, THead } from '@/components/ui/table';

export function ObrasPage() {
  const obras = getObras();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Cadastro de Obras</h1>
        <p className="text-sm text-slate-500">
          Estrutura inicial para vinculação e rateio financeiro de disponibilidades por obra e centro de custo.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Obras Ativas</CardTitle>
        </CardHeader>
        <CardContent>
          <TableWrapper>
            <Table>
              <THead>
                <tr>
                  <Th>Código</Th>
                  <Th>Nome da Obra</Th>
                  <Th>Centro de Custo</Th>
                  <Th>Município</Th>
                  <Th>Responsável</Th>
                  <Th>Status</Th>
                </tr>
              </THead>
              <tbody>
                {obras.map((obra) => (
                  <tr key={obra.id}>
                    <Td className="font-mono text-xs font-semibold text-slate-900">{obra.codigo}</Td>
                    <Td className="font-medium text-slate-900">{obra.nome}</Td>
                    <Td className="font-mono text-xs">{obra.centro_custo}</Td>
                    <Td>{obra.municipio}</Td>
                    <Td>{obra.responsavel}</Td>
                    <Td>
                      <Badge variant={obra.ativa ? 'green' : 'default'}>
                        {obra.ativa ? 'Ativa' : 'Inativa'}
                      </Badge>
                    </Td>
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
