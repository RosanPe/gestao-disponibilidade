import { describe, expect, it } from 'vitest';
import { checkFinancialLinks, evaluateDeletePermission } from '@/services/availabilityService';

describe('Proteção de exclusão e RBAC', () => {
  it('permite exclusão apenas para ADMIN e GESTOR quando não há vínculo financeiro', async () => {
    const links = await checkFinancialLinks('6');
    expect(links.blocked).toBe(false);

    expect(evaluateDeletePermission('ADMIN', links).allowed).toBe(true);
    expect(evaluateDeletePermission('GESTOR', links).allowed).toBe(true);
    expect(evaluateDeletePermission('ANALISTA', links).allowed).toBe(false);
    expect(evaluateDeletePermission('FINANCEIRO', links).allowed).toBe(false);
    expect(evaluateDeletePermission('CONSULTA', links).allowed).toBe(false);
  });

  it('bloqueia exclusão física mesmo para ADMIN quando há vínculo com lote ou pagamento', async () => {
    const linksLote = await checkFinancialLinks('7');
    expect(linksLote.blocked).toBe(true);
    expect(linksLote.lotes).toContain('LOT-2026-12');
    expect(evaluateDeletePermission('ADMIN', linksLote).allowed).toBe(false);

    const linksPagamento = await checkFinancialLinks('11');
    expect(linksPagamento.blocked).toBe(true);
    expect(linksPagamento.hasPayment).toBe(true);
    expect(evaluateDeletePermission('GESTOR', linksPagamento).allowed).toBe(false);
  });
});
