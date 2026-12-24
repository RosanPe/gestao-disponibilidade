import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '@/App';

describe('App routing & modo demonstração', () => {
  it('renderiza o portal público em /solicitar com banner de DEMONSTRAÇÃO', () => {
    window.location.hash = '#/solicitar';
    render(<App />);

    expect(screen.getByText(/MODO DEMONSTRAÇÃO/i)).toBeInTheDocument();
    expect(screen.getByText(/Cadastro de Disponibilidades/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enviar Disponibilidade/i })).toBeInTheDocument();
  });

  it('redireciona /gestao sem sessão para a tela de login corporativo', () => {
    window.location.hash = '#/gestao';
    render(<App />);

    expect(screen.getByText(/Portal Administrativo/i)).toBeInTheDocument();
    expect(screen.getByText(/Acesso de Demonstração/i)).toBeInTheDocument();
  });
});
