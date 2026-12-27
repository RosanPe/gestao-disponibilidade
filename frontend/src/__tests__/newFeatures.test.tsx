import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { canAccessSettings } from '@/types/domain';
import { resolveSharePointLinks } from '@/lib/sharepointLink';

describe('Restrição de Configurações, links SharePoint, modo escuro e planilha', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('dark');
    delete document.documentElement.dataset.theme;
    document.documentElement.style.colorScheme = '';
    sessionStorage.clear();
  });

  it('permite acesso à aba Configurações somente para pedro.rosan@energisa.com.br', () => {
    expect(canAccessSettings('pedro.rosan@energisa.com.br')).toBe(true);
    expect(canAccessSettings('  PEDRO.ROSAN@ENERGISA.COM.BR  ')).toBe(true);
    expect(canAccessSettings('admin.demo@energisa.com.br')).toBe(false);
    expect(canAccessSettings('outro@energisa.com.br')).toBe(false);
    expect(canAccessSettings(null)).toBe(false);
    expect(canAccessSettings(undefined)).toBe(false);
  });

  it('resolve links diretos do SharePoint com segurança e bloqueia esquemas não-HTTP', () => {
    const withArray = resolveSharePointLinks({
      caminho_pasta: '/Documentos/Disponibilidade/6',
      arquivos_links: [
        { nome: 'doc.pdf', url: 'https://energisa.sharepoint.com/sites/Disp/doc.pdf' },
        { nome: 'malicioso.pdf', url: 'javascript:alert(1)' },
        { nome: 'foto.png', url: 'https://energisa.sharepoint.com/sites/Disp/foto.png' },
      ],
    });
    expect(withArray).toHaveLength(2);
    expect(withArray[0].kind).toBe('pdf');
    expect(withArray[1].kind).toBe('image');

    const withLinkArquivo = resolveSharePointLinks({
      caminho_pasta: '/Documentos/Disponibilidade/7',
      link_arquivo: 'https://energisa.sharepoint.com/sites/Disp/comprovante.jpg',
      arquivos_links: [],
    });
    expect(withLinkArquivo).toHaveLength(1);
    expect(withLinkArquivo[0].kind).toBe('image');

    const withBase = resolveSharePointLinks(
      { caminho_pasta: '/Documentos/Disponibilidade/8', link_arquivo: null, arquivos_links: [] },
      'https://energisa.sharepoint.com/sites/Disponibilidades/',
    );
    expect(withBase).toHaveLength(1);
    expect(withBase[0].url).toBe(
      'https://energisa.sharepoint.com/sites/Disponibilidades/Documentos/Disponibilidade/8',
    );
    expect(withBase[0].kind).toBe('folder');

    const unsafeOnly = resolveSharePointLinks({
      caminho_pasta: 'javascript:void(0)',
      link_arquivo: 'data:text/html,<script>',
      arquivos_links: [],
    });
    expect(unsafeOnly).toEqual([]);
  });

  it('inicia em modo escuro e sidebar recuada, alterna para claro e volta para escuro, oculta Auditoria/Configurações e abre card de decisão', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/gestao/login';
    render(<App />);

    // Inicia em modo escuro por padrão
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');

    // Alterna para modo claro e confirma remoção completa do modo escuro
    await user.click(screen.getByRole('button', { name: /Ativar modo claro/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');

    // Alterna de volta para modo escuro
    await user.click(screen.getByRole('button', { name: /Ativar modo escuro/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');

    // Entra em modo demonstração (admin.demo@energisa.com.br)
    await user.click(screen.getByRole('button', { name: /Entrar em Modo Demonstração/i }));

    // Auditoria removida e Configurações oculta para quem não é pedro.rosan@energisa.com.br
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Disponibilidades' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: 'Auditoria' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Configurações' })).not.toBeInTheDocument();

    // Barra lateral inicia recuada por padrão, expande e recolhe novamente
    const expandBtn = screen.getByRole('button', { name: /Expandir barra lateral/i });
    await user.click(expandBtn);
    const collapseBtn = screen.getByRole('button', { name: /Recolher barra lateral/i });
    await user.click(collapseBtn);
    expect(screen.getByRole('button', { name: /Expandir barra lateral/i })).toBeInTheDocument();

    // Navega para Disponibilidades (planilha Excel)
    await user.click(screen.getByRole('link', { name: 'Disponibilidades' }));
    const protocoloCell = await screen.findByText('DISP-2026-000006');
    expect(screen.queryByRole('button', { name: /^Detalhes$/i })).not.toBeInTheDocument();

    // Clica em cima da linha para abrir o card de aprovação/reprovação/pagamento
    await user.click(protocoloCell);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Aprovar$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Reprovar$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Pagar$/i })).toBeInTheDocument();

    // Verifica o link direto (olhinho) para o SharePoint dentro do card
    const spLinks = screen.getAllByRole('link', { name: /Ver no SharePoint/i });
    expect(spLinks.length).toBeGreaterThan(0);
    expect(spLinks[0]).toHaveAttribute('target', '_blank');
    expect(spLinks[0].getAttribute('href')).toContain('sharepoint.com');
  });
});
