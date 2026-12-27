import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import { deletionSchema, type DeletionFormValues } from '@/schemas/availabilitySchema';
import { deleteAvailability, type FinancialLinkCheck } from '@/services/availabilityService';
import { useAuth } from '@/auth/AuthContext';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label, Textarea } from '@/components/ui/form-controls';
import { Alert } from '@/components/ui/alert';

export function DeleteAvailabilityDialog({
  open,
  onClose,
  sharepointItemId,
  protocolo,
  links,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  sharepointItemId: string;
  protocolo: string;
  links: FinancialLinkCheck | null;
  onDeleted: () => void;
}) {
  const { user } = useAuth();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DeletionFormValues>({
    resolver: zodResolver(deletionSchema),
    defaultValues: { confirmacao: false, justificativa: '' },
  });

  const handleClose = () => {
    setError(null);
    reset();
    onClose();
  };

  const onSubmit = async (values: DeletionFormValues) => {
    if (!user) return;
    setError(null);
    try {
      await deleteAvailability({
        sharepointItemId,
        justificativa: values.justificativa,
        actorEmail: user.email,
        actorRole: user.role,
      });
      reset();
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir disponibilidade.');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={`Excluir ${protocolo}`}
      description="Aciona o Fluxo 03 (idempotente), remove pasta/item no SharePoint e aplica soft-delete no espelho preservando a auditoria."
    >
      {links?.blocked ? (
        <div className="space-y-4">
          <Alert variant="danger" title="Exclusão física bloqueada">
            <p>{links.reason}</p>
            {links.lotes.length > 0 && (
              <p className="mt-1">
                <strong>Lotes vinculados:</strong> {links.lotes.join(', ')}
              </p>
            )}
            {links.pagamentos.length > 0 && (
              <p className="mt-1">
                <strong>Pagamentos ativos:</strong> {links.pagamentos.join(', ')}
              </p>
            )}
          </Alert>
          <div className="flex justify-end">
            <Button variant="outline" onClick={handleClose}>
              Entendi
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {error && <Alert variant="danger">{error}</Alert>}

          <Alert variant="warning">
            O registro histórico de auditoria <strong>não será apagado</strong>. O espelho será marcado com{' '}
            <code className="font-mono">deleted_at</code>.
          </Alert>

          <div className="space-y-1.5">
            <Label htmlFor="del-justificativa">Justificativa da exclusão *</Label>
            <Textarea
              id="del-justificativa"
              placeholder="Descreva o motivo técnico/administrativo (mínimo 10 caracteres)…"
              {...register('justificativa')}
            />
            {errors.justificativa && (
              <p className="text-xs text-red-600 dark:text-red-400">{errors.justificativa.message}</p>
            )}
          </div>

          <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800"
              {...register('confirmacao')}
            />
            <span>Confirmo que desejo excluir permanentemente o item e seus documentos no SharePoint.</span>
          </label>
          {errors.confirmacao && (
            <p className="text-xs text-red-600 dark:text-red-400">{errors.confirmacao.message}</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={isSubmitting}>
              <Trash2 className="h-4 w-4" />
              {isSubmitting ? 'Excluindo…' : 'Confirmar Exclusão'}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
