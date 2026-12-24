import { PublicAvailabilityForm } from '@/features/disponibilidades/PublicAvailabilityForm';
import { ShieldCheck, FolderCheck, FileText } from 'lucide-react';

export function SolicitarPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Cadastro de Disponibilidades
        </h1>
        <p className="text-sm text-slate-600 max-w-2xl">
          Utilize este formulário para registrar sua solicitação de disponibilidade. Ao enviar, você receberá um
          número de protocolo para acompanhamento junto à equipe gestora.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            icon: FileText,
            title: 'Protocolo imediato',
            desc: 'Identificador único gerado após o envio.',
          },
          {
            icon: FolderCheck,
            title: 'Documentação organizada',
            desc: 'Anexos vinculados diretamente à solicitação.',
          },
          {
            icon: ShieldCheck,
            title: 'Validação rastreável',
            desc: 'Acompanhamento seguro pela equipe responsável.',
          },
        ].map((item) => (
          <div key={item.title} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <item.icon className="h-5 w-5 shrink-0 text-brand-700 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900">{item.title}</p>
              <p className="text-xs text-slate-500">{item.desc}</p>
            </div>
          </div>
        ))}
      </div>

      <PublicAvailabilityForm />
    </div>
  );
}
