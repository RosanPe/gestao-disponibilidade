import { FlaskConical } from 'lucide-react';
import { isSupabaseConfigured } from '@/services/supabaseClient';

export function DemoBanner() {
  if (isSupabaseConfigured) return null;

  return (
    <div
      className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 text-xs sm:text-sm dark:bg-amber-950/60 dark:border-amber-900 dark:text-amber-200"
      role="status"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 text-center">
        <FlaskConical className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
        <span>
          <strong>MODO DEMONSTRAÇÃO:</strong> credenciais do Supabase não configuradas. Os dados exibidos são
          demonstrativos e <strong>nenhuma gravação real</strong> ocorre no SharePoint ou no Supabase.
        </span>
      </div>
    </div>
  );
}
