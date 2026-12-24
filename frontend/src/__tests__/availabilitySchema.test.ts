import { describe, expect, it } from 'vitest';
import {
  availabilityFormSchema,
  buildFlow01Payload,
  corporateLoginSchema,
  deletionSchema,
  sanitizeNumericAmount,
  sanitizeOnlyDigits,
} from '@/schemas/availabilitySchema';

describe('availabilityFormSchema & Fluxo 01 payload', () => {
  it('aceita exatamente o schema oficial do Power Automate com empresa, regional, obra e arquivos', () => {
    const parsed = availabilityFormSchema.parse({
      solicitante: 'João da Silva',
      empresa: '(RE) ENERGISA',
      regional: 'Centro',
      obra: '010260000',
      dataInicio: '2026-12-23',
      dataFim: '2026-12-31',
      valorSolicitado: '1500.00',
      justificativa: 'Teste completo',
    });

    const payload = buildFlow01Payload({
      ...parsed,
      arquivos: [{ nome: 'comprovante.pdf', conteudoBase64: 'JVBERi0xLjQK' }],
    });

    expect(payload).toEqual({
      solicitante: 'João da Silva',
      empresa: '(RE) ENERGISA',
      regional: 'Centro',
      obra: '010260000',
      dataInicio: '2026-12-23',
      dataFim: '2026-12-31',
      valorSolicitado: '1500.00',
      justificativa: 'Teste completo',
      arquivos: [{ nome: 'comprovante.pdf', conteudoBase64: 'JVBERi0xLjQK' }],
    });
  });

  it('sanitiza digitação prévia para obra (somente dígitos) e valor (somente números)', () => {
    expect(sanitizeOnlyDigits('01026-abc-0000!')).toBe('010260000');
    expect(sanitizeNumericAmount('R$ abc1500.50xyz')).toBe('1500.50');
    expect(sanitizeNumericAmount('1.500,75')).toBe('1500,75');
    expect(sanitizeNumericAmount('1500.1234')).toBe('1500.12');
    expect(sanitizeNumericAmount('abc')).toBe('');
  });

  it('normaliza valor informado no formato brasileiro (1.500,00 -> 1500.00)', () => {
    const parsed = availabilityFormSchema.parse({
      solicitante: 'Maria Santos',
      empresa: 'SOLLUZ',
      regional: 'Oeste',
      obra: '010260142',
      dataInicio: '2026-12-10',
      dataFim: '2026-12-20',
      valorSolicitado: '1.500,00',
      justificativa: 'Manutenção programada',
    });

    expect(parsed.valorSolicitado).toBe('1500.00');
  });

  it('rejeita empresa, regional, obra não numérica ou valor com letras', () => {
    const invalidEmpresa = availabilityFormSchema.safeParse({
      solicitante: 'João da Silva',
      empresa: 'EMPRESA INVALIDA',
      regional: 'Centro',
      obra: '010260000',
      dataInicio: '2026-12-23',
      dataFim: '2026-12-31',
      valorSolicitado: '1500.00',
      justificativa: 'Teste de validação',
    });
    expect(invalidEmpresa.success).toBe(false);

    const invalidRegional = availabilityFormSchema.safeParse({
      solicitante: 'João da Silva',
      empresa: 'RENASCER',
      regional: 'Sudeste',
      obra: '010260000',
      dataInicio: '2026-12-23',
      dataFim: '2026-12-31',
      valorSolicitado: '1500.00',
      justificativa: 'Teste de validação',
    });
    expect(invalidRegional.success).toBe(false);

    const invalidObra = availabilityFormSchema.safeParse({
      solicitante: 'João da Silva',
      empresa: 'MEGASUL',
      regional: 'Sul',
      obra: 'CT-2026-001',
      dataInicio: '2026-12-23',
      dataFim: '2026-12-31',
      valorSolicitado: '1500.00',
      justificativa: 'Teste de validação',
    });
    expect(invalidObra.success).toBe(false);

    const invalidValor = availabilityFormSchema.safeParse({
      solicitante: 'João da Silva',
      empresa: 'B.TOBACE',
      regional: 'Norte',
      obra: '010260000',
      dataInicio: '2026-12-23',
      dataFim: '2026-12-31',
      valorSolicitado: '1500abc',
      justificativa: 'Teste de validação',
    });
    expect(invalidValor.success).toBe(false);
  });

  it('rejeita data final anterior à data inicial', () => {
    const result = availabilityFormSchema.safeParse({
      solicitante: 'João da Silva',
      empresa: '(RE) ENERGISA',
      regional: 'Leste',
      obra: '010260000',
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
