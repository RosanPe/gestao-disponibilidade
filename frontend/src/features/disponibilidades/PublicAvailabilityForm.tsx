import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { Send, Paperclip } from 'lucide-react';
import { availabilityFormSchema, buildFlow01Payload, type AvailabilityFormValues } from '@/schemas/availabilitySchema';
import { submitAvailability } from '@/services/availabilityService';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/form-controls';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function PublicAvailabilityForm() {
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AvailabilityFormValues>({
    resolver: zodResolver(availabilityFormSchema),
    defaultValues: {
      solicitante: '',
      empresa: '',
      contrato: '',
      dataInicio: '',
      dataFim: '',
      valorSolicitado: '',
      justificativa: '',
      website: '',
    },
  });

  const onSubmit = async (values: AvailabilityFormValues) => {
    setSubmitError(null);
    try {
      // Compatível com o contrato validado do Fluxo 01 (PA_DISPONIBILIDADE_REGISTRAR).
      // Na Fase 1 enviamos `arquivos: []` no modo demonstração; upload binário será habilitado na integração real.
      const payload = buildFlow01Payload({ ...values, arquivos: [] });
      const result = await submitAvailability(payload);
      navigate('/confirmacao', {
        state: {
          result,
          solicitante: payload.solicitante,
          empresa: payload.empresa,
          contrato: payload.contrato,
          valorSolicitado: payload.valorSolicitado,
          dataInicio: payload.dataInicio,
          dataFim: payload.dataFim,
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
              {errors.solicitante && <p className="text-xs text-red-600">{errors.solicitante.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="empresa">Empresa *</Label>
              <Input id="empresa" placeholder="Ex.: Empresa Teste - Energisa" {...register('empresa')} />
              {errors.empresa && <p className="text-xs text-red-600">{errors.empresa.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="contrato">Contrato *</Label>
              <Input id="contrato" placeholder="Ex.: CT-2026-TESTE-001" {...register('contrato')} />
              {errors.contrato && <p className="text-xs text-red-600">{errors.contrato.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dataInicio">Data inicial *</Label>
              <Input id="dataInicio" type="date" {...register('dataInicio')} />
              {errors.dataInicio && <p className="text-xs text-red-600">{errors.dataInicio.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dataFim">Data final *</Label>
              <Input id="dataFim" type="date" {...register('dataFim')} />
              {errors.dataFim && <p className="text-xs text-red-600">{errors.dataFim.message}</p>}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="valorSolicitado">Valor solicitado (R$) *</Label>
              <Input
                id="valorSolicitado"
                placeholder="Ex.: 1500.00"
                inputMode="decimal"
                {...register('valorSolicitado')}
              />
              {errors.valorSolicitado && (
                <p className="text-xs text-red-600">{errors.valorSolicitado.message}</p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="justificativa">Justificativa *</Label>
              <Textarea
                id="justificativa"
                placeholder="Descreva o motivo operacional da disponibilidade solicitada…"
                {...register('justificativa')}
              />
              {errors.justificativa && <p className="text-xs text-red-600">{errors.justificativa.message}</p>}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="anexos" className="inline-flex items-center gap-1.5">
                <Paperclip className="h-4 w-4 text-slate-500" />
                Documentos comprobatórios (PDF ou imagem — opcional no protótipo)
              </Label>
              <Input
                id="anexos"
                type="file"
                multiple
                accept=".pdf,image/*"
                className="h-auto py-2"
                onChange={(e) => setSelectedFiles(Array.from(e.target.files ?? []))}
              />
              {selectedFiles.length > 0 && (
                <p className="text-xs text-slate-500">
                  {selectedFiles.length} arquivo(s) selecionado(s): {selectedFiles.map((f) => f.name).join(', ')}.
                  Em produção, serão enviados diretamente ao SharePoint pelo Fluxo 01 (sem armazenamento no Supabase).
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Os anexos permanecem exclusivamente no SharePoint. Nenhum arquivo é gravado no Supabase.
            </p>
            <Button type="submit" disabled={isSubmitting} className="sm:w-auto w-full">
              <Send className="h-4 w-4" />
              {isSubmitting ? 'Enviando…' : 'Enviar Disponibilidade'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
