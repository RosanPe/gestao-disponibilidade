import { DEMO_LOTES, DEMO_LOTE_ITENS, DEMO_OBRAS, DEMO_PAGAMENTOS, DEMO_USERS } from './demoData';
import type { AuthorizedUser, Lote, LoteItem, Obra, Pagamento } from '@/types/domain';

export function getObras(): Obra[] {
  return [...DEMO_OBRAS];
}

export function getLotes(): { lotes: Lote[]; itens: LoteItem[] } {
  return { lotes: [...DEMO_LOTES], itens: [...DEMO_LOTE_ITENS] };
}

export function getPagamentos(): Pagamento[] {
  return [...DEMO_PAGAMENTOS];
}

export function getAuthorizedUsers(): AuthorizedUser[] {
  return [...DEMO_USERS];
}
