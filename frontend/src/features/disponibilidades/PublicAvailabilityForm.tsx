import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { Send, Paperclip } from 'lucide-react';
import {
  availabilityFormSchema,
  buildFlow01Payload,
  sanitizeNumericAmount,
  sanitizeOnlyDigits,
  type AvailabilityFormValues,
} from '@/schemas/availabilitySchema';
import {
  EMPRESAS_PERMITIDAS,
  REGIONAIS_PERMITIDAS,
  type Flow01FilePayload,
} from '@/types/domain';
import { submitAvailability } from '@/services/availabilityService';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/form-controls';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB por arquivo

function getTodayIsoLocal(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function fileToBase64Payload(file: File): Promise<Flow01FilePayload> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve({ nome: file.name, conteudoBase64: base64 });
    };
    reader.onerror = () => reject(new Error(`Falha ao ler o arquivo ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

export function PublicAvailabilityForm() {
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<AvailabilityFormValues>({
    resolver: zodResolver(availabilityFormSchema),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: {
      solicitante: '',
      obra: '',
      dataSolicitacao: getTodayIsoLocal(),
      valorSolicitado: '',
      justificativa: '',
      website: '',
    },
  });

  const obraRegister = register('obra');
  const valorRegister = register('valorSolicitado');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const files = Array.from(e.target.files ?? []);
    const oversized = files.find((f) => f.size > MAX_FILE_SIZE_BYTES);
    if (oversized) {
      setFileError(`O arquivo "${oversized.name}" excede o limite de 5 MB.`);
      e.target.value = '';
      setSelectedFiles([]);
      return;
    }
    setSelectedFiles(files);
  };

  const onSubmit = async (values: AvailabilityFormValues) => {
    setSubmitError(null);
    if (fileError) return;

    try {
      const arquivos =
        selectedFiles.length > 0 ? await Promise.all(selectedFiles.map(fileToBase64Payload)) : [];
      const payload = buildFlow01Payload({ ...values, arquivos });
      const result = await submitAvailability(payload);
      navigate('/confirmacao', {
        state: {
          result,
          solicitante: payload.solicitante,
          empresa: payload.empresa,
          regional: payload.regional,
          obra: payload.obra,
          valorSolicitado: payload.valorSolicitado,
          dataSolicitacao: payload.dataSolicitacao,
          arquivosSelecionados: selectedFiles.map((f) => f.name),
        },
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Erro ao enviar solicitação.');
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Registrar Solicitação de Disponibilidade</CardTitle>
        <CardDescription>
          Preencha os dados da disponibilidade. Após confirmação, o registro recebe um protocolo e é encaminhado
          para validação administrativa.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          {/* Campo honeypot anti-spam */}
          <input type="text" tabIndex={-1} autoComplete="off" className="hidden" {...register('website')} />

          {submitError && (
            <Alert variant="danger" title="Não foi possível enviar">
              {submitError}
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="solicitante">Solicitante *</Label>
              <Input id="solicitante" placeholder="Ex.: João da Silva" {...register('solicitante')} />
              {errors.solicitante && (
                <p className="text-xs text-red-600 dark:text-red-400">{errors.solicitante.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="empresa">Empresa *</Label>
              <Select id="empresa" defaultValue="" {...register('empresa')}>
                <option value="" disabled>
                  Selecione a empresa
                </option>
                {EMPRESAS_PERMITIDAS.map((emp) => (
                  <option key={emp} value={emp}>
                    {emp}
                  </option>
                ))}
              </Select>
              {errors.empresa && (
                <p className="text-xs text-red-600 dark:text-red-400">{errors.empresa.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="regional">Regional *</Label>
              <Select id="regional" defaultValue="" {...register('regional')}>
                <option value="" disabled>
                  Selecione a regional
                </option>
                {REGIONAIS_PERMITIDAS.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </Select>
              {errors.regional && (
                <p className="text-xs text-red-600 dark:text-red-400">{errors.regional.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="obra">Obra *</Label>
              <Input
                id="obra"
                placeholder="Ex.: 010260000"
                inputMode="numeric"
                maxLength={20}
                {...obraRegister}
                onChange={(e) => {
                  const sanitized = sanitizeOnlyDigits(e.target.value);
                  e.target.value = sanitized;
                  setValue('obra', sanitized, { shouldValidate: true, shouldDirty: true });
                }}
              />
              {errors.obra && <p className="text-xs text-red-600 dark:text-red-400">{errors.obra.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="valorSolicitado">Valor solicitado (R$) *</Label>
              <Input
                id="valorSolicitado"
                placeholder="Ex.: 1500.00"
                inputMode="decimal"
                {...valorRegister}
                onChange={(e) => {
                  const sanitized = sanitizeNumericAmount(e.target.value);
                  e.target.value = sanitized;
                  setValue('valorSolicitado', sanitized, { shouldValidate: true, shouldDirty: true });
                }}
              />
              {errors.valorSolicitado && (
                <p className="text-xs text-red-600 dark:text-red-400">{errors.valorSolicitado.message}</p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="dataSolicitacao">Data da solicitação *</Label>
              <Input id="dataSolicitacao" type="date" {...register('dataSolicitacao')} />
              {errors.dataSolicitacao && (
                <p className="text-xs text-red-600 dark:text-red-400">{errors.dataSolicitacao.message}</p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="justificativa">Justificativa *</Label>
              <Textarea
                id="justificativa"
                placeholder="Descreva o motivo operacional da disponibilidade solicitada…"
                {...register('justificativa')}
              />
              {errors.justificativa && (
                <p className="text-xs text-red-600 dark:text-red-400">{errors.justificativa.message}</p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="anexos" className="inline-flex items-center gap-1.5">
                <Paperclip className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                Documentos comprobatórios (PDF ou imagem, até 5 MB por arquivo)
              </Label>
              <Input
                id="anexos"
                type="file"
                multiple
                accept=".pdf,image/*"
                className="h-auto py-2"
                onChange={handleFileChange}
              />
              {fileError && <p className="text-xs text-red-600 dark:text-red-400">{fileError}</p>}
              {selectedFiles.length > 0 && !fileError && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedFiles.length} arquivo(s) selecionado(s): {selectedFiles.map((f) => f.name).join(', ')}.
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4 dark:border-slate-800">
            <Button type="submit" disabled={isSubmitting || Boolean(fileError)} className="sm:w-auto w-full">
              <Send className="h-4 w-4" />
              {isSubmitting ? 'Enviando…' : 'Enviar Disponibilidade'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
