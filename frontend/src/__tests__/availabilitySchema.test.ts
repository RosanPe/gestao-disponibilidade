import { describe, expect, it } from 'vitest';
import {
  availabilityFormSchema,
  buildFlow01Payload,
  corporateLoginSchema,
  deletionSchema,
} from '@/schemas/availabilitySchema';

describe('availabilityFormSchema & Fluxo 01 payload', () => {
  it('aceita exatamente o formato validado pelo Power Automate (PA_DISPONIBILIDADE_REGISTRAR)', () => {
    const parsed = availabilityFormSchema.parse({
      solicitante: 'João da Silva',
      empresa: 'Empresa Teste - Energisa',
      contrato: 'CT-2026-TESTE-001',
      dataInicio: '2026-12-23',
      dataFim: '2026-12-31',
      valorSolicitado: '1500.00',
      justificativa: 'Teste completo',
    });

    const payload = buildFlow01Payload(parsed);
    expect(payload).toEqual({
      solicitante: 'João da Silva',
      empresa: 'Empresa Teste - Energisa',
      contrato: 'CT-2026-TESTE-001',
      dataInicio: '2026-12-23',
      dataFim: '2026-12-31',
      valorSolicitado: '1500.00',
      justificativa: 'Teste completo',
      arquivos: [],
    });
  });

  it('normaliza valor informado no formato brasileiro (1.500,00 -> 1500.00)', () => {
    const parsed = availabilityFormSchema.parse({
      solicitante: 'Maria Santos',
      empresa: 'Norte Engenharia',
      contrato: 'CT-2026-009',
      dataInicio: '2026-12-10',
      dataFim: '2026-12-20',
      valorSolicitado: '1.500,00',
      justificativa: 'Manutenção programada',
    });

    expect(parsed.valorSolicitado).toBe('1500.00');
  });

  it('rejeita data final anterior à data inicial', () => {
    const result = availabilityFormSchema.safeParse({
      solicitante: 'João da Silva',
      empresa: 'Empresa Teste',
      contrato: 'CT-001',
      dataInicio: '2026-12-31',
      dataFim: '2026-12-23',
      valorSolicitado: '1500.00',
      justificativa: 'Teste de validação',
    });
    expect(result.success).toBe(false);
  });

  it('exige domínio @energisa.com.br no login corporativo', () => {
    expect(corporateLoginSchema.safeParse({ email: 'analista@energisa.com.br' }).success).toBe(true);
    expect(corporateLoginSchema.safeParse({ email: 'externo@gmail.com' }).success).toBe(false);
  });

  it('exige confirmação e justificativa mínima na exclusão', () => {
    expect(deletionSchema.safeParse({ confirmacao: false, justificativa: 'Duplicidade confirmada' }).success).toBe(
      false,
    );
    expect(deletionSchema.safeParse({ confirmacao: true, justificativa: 'Curta' }).success).toBe(false);
    expect(
      deletionSchema.safeParse({ confirmacao: true, justificativa: 'Cadastro duplicado pela contratada.' }).success,
    ).toBe(true);
  });
});
