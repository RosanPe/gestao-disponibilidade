import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '@/App';

describe('App routing & modo demonstração', () => {
  it('renderiza o portal público em /solicitar com data única e sem descritivos técnicos removidos', () => {
    window.location.hash = '#/solicitar';
    render(<App />);

    expect(screen.getByText(/MODO DEMONSTRAÇÃO/i)).toBeInTheDocument();
    expect(screen.getByText(/Cadastro de Disponibilidades/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Empresa/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Regional/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Obra/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Data da solicitação/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/010260000/i)).toBeInTheDocument();

    expect(screen.queryByLabelText(/Data inicial/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Data final/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Nenhum arquivo é gravado no Supabase/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Armazenamento oficial no SharePoint/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Espelho textual no Supabase/i)).not.toBeInTheDocument();
  });

  it('redireciona /gestao sem sessão para a tela de login corporativo', () => {
    window.location.hash = '#/gestao';
    render(<App />);

    expect(screen.getByText(/Portal Administrativo/i)).toBeInTheDocument();
    expect(screen.getByText(/Acesso de Demonstração/i)).toBeInTheDocument();
  });
});
