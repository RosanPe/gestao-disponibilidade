import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, FlaskConical, KeyRound, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { corporateLoginSchema } from '@/schemas/availabilitySchema';
import { useAuth } from '@/auth/AuthContext';
import { DemoBanner } from '@/components/DemoBanner';
import { ThemeToggleButton } from '@/theme/ThemeContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/form-controls';
import { Alert } from '@/components/ui/alert';
import type { AppRole } from '@/types/domain';

const RESEND_COOLDOWN_SECONDS = 60;

export function LoginPage() {
  const navigate = useNavigate();
  const {
    user,
    isDemoMode,
    isMicrosoftOAuthEnabled,
    requestOtp,
    verifyOtp,
    signInWithMicrosoft,
    loginDemo,
  } = useAuth();
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [microsoftLoading, setMicrosoftLoading] = useState(false);
  const [demoRole, setDemoRole] = useState<AppRole>('ADMIN');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({
    resolver: zodResolver(corporateLoginSchema),
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (user) {
    return <Navigate to="/gestao" replace />;
  }

  const handleRequestOtp = async ({ email }: { email: string }) => {
    setError(null);
    setInfoMessage(null);
    try {
      await requestOtp(email);
      setOtpEmail(email);
      setOtpToken('');
      setStep('otp');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao enviar o código por e-mail.');
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || !otpEmail) return;
    setError(null);
    setInfoMessage(null);
    setResending(true);
    try {
      await requestOtp(otpEmail);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setInfoMessage('Um novo código foi enviado para o seu e-mail corporativo.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível reenviar o código.');
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otpToken.replace(/\D/g, '');
    if (cleaned.length < 6) {
      setError('Digite o código numérico completo recebido no e-mail.');
      return;
    }
    setError(null);
    setInfoMessage(null);
    setVerifying(true);
    try {
      await verifyOtp(otpEmail, cleaned);
      navigate('/gestao');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido ou expirado.');
    } finally {
      setVerifying(false);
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
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <DemoBanner />
      <div className="flex justify-end px-4 pt-4">
        <ThemeToggleButton />
      </div>
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md space-y-4">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-700 text-white mb-3 dark:bg-brand-600">
              <Building2 className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Portal Administrativo</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Acesso corporativo exclusivo @energisa.com.br
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{step === 'email' ? 'Entrar com E-mail Corporativo' : 'Confirmar Código'}</CardTitle>
              <CardDescription>
                {step === 'email'
                  ? 'Informe seu e-mail @energisa.com.br para receber o acesso no Outlook.'
                  : `Enviamos o acesso para ${otpEmail}. Digite o código numérico ou clique no link recebido no e-mail.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {error && <Alert variant="danger">{error}</Alert>}
              {infoMessage && <Alert variant="success">{infoMessage}</Alert>}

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
                      {errors.email && (
                        <p className="text-xs text-red-600 dark:text-red-400">{errors.email.message}</p>
                      )}
                    </div>
                    <Button type="submit" className="w-full" disabled={isSubmitting || isDemoMode}>
                      <Mail className="h-4 w-4" />
                      {isDemoMode
                        ? 'Login corporativo disponível após configurar Supabase'
                        : isSubmitting
                          ? 'Enviando…'
                          : 'Enviar código por e-mail'}
                    </Button>
                  </form>

                  {isMicrosoftOAuthEnabled && (
                    <>
                      <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                          <span className="w-full border-t border-slate-200 dark:border-slate-700" />
                        </div>
                        <div className="relative flex justify-center text-xs uppercase">
                          <span className="bg-white px-2 text-slate-400 dark:bg-slate-900">ou</span>
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        disabled={isDemoMode || microsoftLoading}
                        onClick={handleMicrosoftLogin}
                      >
                        <ShieldCheck className="h-4 w-4 text-brand-700 dark:text-blue-400" />
                        {microsoftLoading ? 'Redirecionando…' : 'Entrar com Microsoft / Outlook'}
                      </Button>
                    </>
                  )}
                </div>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <Alert variant="info">
                    Se o e-mail trouxe um <strong>link</strong> (padrão sem SMTP próprio), basta clicar nele para
                    entrar automaticamente. Se trouxe um <strong>código numérico</strong>, digite abaixo.
                  </Alert>
                  <div className="space-y-1.5">
                    <Label htmlFor="otp">Código de acesso</Label>
                    <Input
                      id="otp"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={8}
                      placeholder="000000"
                      className="text-center text-lg font-mono tracking-[0.3em]"
                      value={otpToken}
                      onChange={(e) => setOtpToken(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setStep('email');
                        setError(null);
                        setInfoMessage(null);
                      }}
                    >
                      Voltar
                    </Button>
                    <Button type="submit" className="flex-1" disabled={verifying || otpToken.length < 6}>
                      <KeyRound className="h-4 w-4" />
                      {verifying ? 'Validando…' : 'Validar e Entrar'}
                    </Button>
                  </div>
                  <div className="flex items-center justify-center pt-1">
                    <button
                      type="button"
                      disabled={cooldown > 0 || resending}
                      onClick={handleResendOtp}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline disabled:text-slate-400 disabled:no-underline dark:text-blue-400"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                      {cooldown > 0 ? `Reenviar código em ${cooldown}s` : 'Reenviar código'}
                    </button>
                  </div>
                </form>
              )}

              {isDemoMode && (
                <div className="border-t border-slate-200 pt-4 space-y-3 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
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

          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            <Link to="/solicitar" className="text-brand-700 hover:underline dark:text-blue-400">
              ← Voltar para o Portal Público de Solicitação
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
