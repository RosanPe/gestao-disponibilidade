import { z } from 'zod';
import type { SubmitAvailabilityPayload } from '@/types/domain';

export const availabilityFormSchema = z
  .object({
    solicitante: z.string().trim().min(3, 'Informe o nome completo do solicitante (mínimo 3 caracteres).'),
    empresa: z.string().trim().min(2, 'Informe a empresa responsável.'),
    contrato: z.string().trim().min(3, 'Informe o número do contrato.'),
    dataInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data inicial válida.'),
    dataFim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data final válida.'),
    valorSolicitado: z
      .string()
      .trim()
      .transform((val) => normalizeValorSolicitado(val))
      .refine((val) => /^\d+(\.\d{1,2})?$/.test(val), 'Informe um valor válido (ex.: 1500.00).')
      .refine((val) => Number(val) > 0, 'O valor solicitado deve ser maior que zero.'),
    justificativa: z.string().trim().min(5, 'Descreva a justificativa (mínimo 5 caracteres).'),
    website: z.string().optional(),
  })
  .refine((data) => data.dataFim >= data.dataInicio, {
    message: 'A data final não pode ser anterior à data inicial.',
    path: ['dataFim'],
  });

// Versão estrita para valores já em formato numérico decimal ("1500.00")
export const decimalStringSchema = z
  .string()
  .trim()
  .refine((val) => /^\d+(\.\d{1,2})?$/.test(val), 'Formato decimal inválido (ex.: 1500.00).')
  .transform((val) => Number(val).toFixed(2));

export function normalizeValorSolicitado(raw: string): string {
  const cleaned = raw.trim().replace(/^R\$\s*/i, '');
  if (/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return Number(cleaned).toFixed(2);
  }
  const brNormalized = cleaned.replace(/\./g, '').replace(',', '.');
  if (/^\d+(\.\d{1,2})?$/.test(brNormalized)) {
    return Number(brNormalized).toFixed(2);
  }
  return cleaned;
}

export function buildFlow01Payload(input: {
  solicitante: string;
  empresa: string;
  contrato: string;
  dataInicio: string;
  dataFim: string;
  valorSolicitado: string;
  justificativa: string;
  arquivos?: SubmitAvailabilityPayload['arquivos'];
  website?: string;
}): SubmitAvailabilityPayload {
  return {
    solicitante: input.solicitante.trim(),
    empresa: input.empresa.trim(),
    contrato: input.contrato.trim(),
    dataInicio: input.dataInicio.trim(),
    dataFim: input.dataFim.trim(),
    valorSolicitado: normalizeValorSolicitado(input.valorSolicitado),
    justificativa: input.justificativa.trim(),
    arquivos: input.arquivos ?? [],
    ...(input.website ? { website: input.website } : {}),
  };
}

export const deletionSchema = z.object({
  confirmacao: z.boolean().refine((v) => v === true, 'Confirme explicitamente que deseja excluir o registro.'),
  justificativa: z.string().trim().min(10, 'Informe uma justificativa com pelo menos 10 caracteres.'),
});

export const validationSchema = z.object({
  acao: z.enum(['Aprovar', 'Reprovar', 'Solicitar complementação', 'Iniciar análise']),
  valorAprovado: z.string().optional(),
  parecer: z.string().trim().min(5, 'Descreva o parecer técnico (mínimo 5 caracteres).'),
});

export const corporateLoginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Informe um e-mail corporativo válido.')
    .refine((email) => email.endsWith('@energisa.com.br'), 'Acesso restrito ao domínio corporativo @energisa.com.br.'),
});

export type AvailabilityFormValues = z.infer<typeof availabilityFormSchema>;
export type DeletionFormValues = z.infer<typeof deletionSchema>;
export type ValidationFormValues = z.infer<typeof validationSchema>;
