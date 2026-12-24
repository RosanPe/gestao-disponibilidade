import { z } from 'zod';
import {
  EMPRESAS_PERMITIDAS,
  REGIONAIS_PERMITIDAS,
  type EmpresaPermitida,
  type Flow01FilePayload,
  type RegionalPermitida,
  type SubmitAvailabilityPayload,
} from '@/types/domain';

/** Mantém apenas dígitos numéricos (ex.: campo Obra -> 010260000). */
export function sanitizeOnlyDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

/**
 * Permite apenas dígitos e um separador decimal (`.` ou `,`) com até 2 casas decimais.
 * Bloqueia letras e símbolos em tempo real no campo de valor solicitado.
 */
export function sanitizeNumericAmount(raw: string): string {
  const cleaned = raw.replace(/[^\d.,]/g, '');
  if (!cleaned) return '';

  // Identifica o último separador decimal caso haja ponto e vírgula (ex.: 1.500,00)
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  const sepIndex = Math.max(lastComma, lastDot);

  if (sepIndex === -1) {
    return cleaned.replace(/\D/g, '');
  }

  const intPart = cleaned.slice(0, sepIndex).replace(/\D/g, '');
  const decPart = cleaned
    .slice(sepIndex + 1)
    .replace(/\D/g, '')
    .slice(0, 2);
  const sep = cleaned[sepIndex];

  // Se for um separador de milhar ex.: 1.500 (3 dígitos após ponto sem vírgula), mantém somente dígitos
  if (sep === '.' && cleaned.slice(sepIndex + 1).replace(/\D/g, '').length === 3 && lastComma === -1) {
    return cleaned.replace(/\D/g, '');
  }

  return `${intPart}${sep}${decPart}`;
}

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

export const availabilityFormSchema = z
  .object({
    solicitante: z.string().trim().min(3, 'Informe o nome completo do solicitante (mínimo 3 caracteres).'),
    empresa: z.enum(EMPRESAS_PERMITIDAS, {
      errorMap: () => ({ message: 'Selecione uma empresa válida.' }),
    }),
    regional: z.enum(REGIONAIS_PERMITIDAS, {
      errorMap: () => ({ message: 'Selecione uma regional válida.' }),
    }),
    obra: z
      .string()
      .trim()
      .regex(/^\d{4,20}$/, 'Informe o número da obra usando somente dígitos (ex.: 010260000).'),
    dataInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data inicial válida.'),
    dataFim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data final válida.'),
    valorSolicitado: z
      .string()
      .trim()
      .refine((val) => val.length > 0 && /^[\d.,]+$/.test(val), 'Informe apenas números no valor solicitado.')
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

export function buildFlow01Payload(input: {
  solicitante: string;
  empresa: EmpresaPermitida;
  regional: RegionalPermitida;
  obra: string;
  dataInicio: string;
  dataFim: string;
  valorSolicitado: string;
  justificativa: string;
  arquivos?: Flow01FilePayload[];
  website?: string;
}): SubmitAvailabilityPayload {
  return {
    solicitante: input.solicitante.trim(),
    empresa: input.empresa,
    regional: input.regional,
    obra: sanitizeOnlyDigits(input.obra),
    dataInicio: input.dataInicio.trim(),
    dataFim: input.dataFim.trim(),
    valorSolicitado: normalizeValorSolicitado(input.valorSolicitado),
    justificativa: input.justificativa.trim(),
    arquivos: (input.arquivos ?? []).map((arq) => ({
      nome: arq.nome,
      conteudoBase64: arq.conteudoBase64,
    })),
    ...(input.website ? { website: input.website } : {}),
  };
}

export const deletionSchema = z.object({
  confirmacao: z.boolean().refine((v) => v === true, 'Confirme explicitamente que deseja excluir o registro.'),
  justificativa: z.string().trim().min(10, 'Informe uma justificativa com pelo menos 10 caracteres.'),
});

export const validationSchema = z.object({
  acao: z.enum(['Aprovar', 'Reprovar', 'Marcar como Paga', 'Retornar para Pendente']),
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
