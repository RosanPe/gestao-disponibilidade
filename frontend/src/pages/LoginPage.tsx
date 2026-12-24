import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, FlaskConical, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { corporateLoginSchema } from '@/schemas/availabilitySchema';
import { useAuth } from '@/auth/AuthContext';
import { DemoBanner } from '@/components/DemoBanner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/form-controls';
import { Alert } from '@/components/ui/alert';
import type { AppRole } from '@/types/domain';

export function LoginPage() {
  const navigate = useNavigate();
  const { user, isDemoMode, requestOtp, verifyOtp, signInWithMicrosoft, loginDemo } = useAuth();
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [microsoftLoading, setMicrosoftLoading] = useState(false);
  const [demoRole, setDemoRole] = useState<AppRole>('ADMIN');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({
    resolver: zodResolver(corporateLoginSchema),
  });

  if (user) {
    return <Navigate to="/gestao" replace />;
  }

  const handleRequestOtp = async ({ email }: { email: string }) => {
    setError(null);
    try {
      await requestOtp(email);
      setOtpEmail(email);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao enviar acesso para o e-mail corporativo.');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await verifyOtp(otpEmail, otpToken);
      navigate('/gestao');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código OTP inválido.');
    }
  };

  const handleMicrosoftLogin = async () => {
    setError(null);
    setMicrosoftLoading(true);
    try {
      await signInWithMicrosoft();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível iniciar o login com Microsoft / Outlook.');
      setMicrosoftLoading(false);
    }
  };

  const handleDemoEnter = () => {
    loginDemo(demoRole);
    navigate('/gestao');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <DemoBanner />
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md space-y-4">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-700 text-white mb-3">
              <Building2 className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Portal Administrativo</h1>
            <p className="text-sm text-slate-500">Acesso corporativo exclusivo @energisa.com.br</p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{step === 'email' ? 'Entrar com E-mail Corporativo' : 'Confirmar Acesso'}</CardTitle>
              <CardDescription>
                {step === 'email'
                  ? 'Qualquer colaborador @energisa.com.br pode entrar sem cadastro prévio via e-mail (código OTP ou link no Outlook) ou conta Microsoft.'
                  : `Enviamos o acesso para ${otpEmail}. Digite o código de 6 dígitos recebido ou clique diretamente no link enviado ao seu Outlook.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {error && <Alert variant="danger">{error}</Alert>}

              {step === 'email' ? (
                <div className="space-y-4">
                  <form onSubmit={handleSubmit(handleRequestOtp)} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="email">E-mail corporativo</Label>
                      <Input
                        id="email"
                        type="email"
                        placeholder="nome.sobrenome@energisa.com.br"
                        {...register('email')}
                      />
                      {errors.email && <p className="text-xs text-red-600">{errors.email.message}</p>}
                    </div>
                    <Button type="submit" className="w-full" disabled={isSubmitting || isDemoMode}>
                      <Mail className="h-4 w-4" />
                      {isDemoMode
                        ? 'Login corporativo disponível após configurar Supabase'
                        : isSubmitting
                          ? 'Enviando…'
                          : 'Receber código / link no Outlook'}
                    </Button>
                  </form>

                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-slate-200" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-white px-2 text-slate-400">ou</span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={isDemoMode || microsoftLoading}
                    onClick={handleMicrosoftLogin}
                  >
                    <ShieldCheck className="h-4 w-4 text-brand-700" />
                    {microsoftLoading ? 'Redirecionando…' : 'Entrar com Microsoft / Outlook'}
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <Alert variant="info">
                    Verifique sua caixa de entrada (e spam) no Outlook. Se o e-mail trouxer um link de acesso, basta
                    clicar nele; se trouxer um código numérico, informe abaixo.
                  </Alert>
                  <div className="space-y-1.5">
                    <Label htmlFor="otp">Código de verificação (opcional se clicou no link)</Label>
                    <Input
                      id="otp"
                      placeholder="000000"
                      value={otpToken}
                      onChange={(e) => setOtpToken(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => setStep('email')}>
                      Voltar
                    </Button>
                    <Button type="submit" className="flex-1" disabled={!otpToken.trim()}>
                      <KeyRound className="h-4 w-4" />
                      Validar e Entrar
                    </Button>
                  </div>
                </form>
              )}

              {isDemoMode && (
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                    <FlaskConical className="h-4 w-4" />
                    Acesso de Demonstração (sem Supabase conectado)
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="demo-role">Perfil para explorar RBAC</Label>
                    <Select
                      id="demo-role"
                      value={demoRole}
                      onChange={(e) => setDemoRole(e.target.value as AppRole)}
                    >
                      <option value="ADMIN">ADMIN (acesso total)</option>
                      <option value="GESTOR">GESTOR (valida e exclui com trava)</option>
                      <option value="ANALISTA">ANALISTA (valida, sem exclusão)</option>
                      <option value="FINANCEIRO">FINANCEIRO (lotes e pagamentos)</option>
                      <option value="CONSULTA">CONSULTA (somente leitura)</option>
                    </Select>
                  </div>
                  <Button type="button" variant="secondary" className="w-full" onClick={handleDemoEnter}>
                    Entrar em Modo Demonstração
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <p className="text-center text-xs text-slate-500">
            <Link to="/solicitar" className="text-brand-700 hover:underline">
              ← Voltar para o Portal Público de Solicitação
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
