import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { isSupabaseConfigured, supabase } from '@/services/supabaseClient';
import type { AppRole, AuthSessionUser } from '@/types/domain';

interface AuthContextValue {
  user: AuthSessionUser | null;
  loading: boolean;
  isDemoMode: boolean;
  isMicrosoftOAuthEnabled: boolean;
  requestOtp: (email: string) => Promise<void>;
  verifyOtp: (email: string, token: string) => Promise<void>;
  signInWithMicrosoft: () => Promise<void>;
  loginDemo: (role: AppRole) => void;
  switchDemoRole: (role: AppRole) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const DEMO_USER_STORAGE_KEY = 'gestao-disp-demo-user';
const isMicrosoftOAuthEnabled = import.meta.env.VITE_ENABLE_MICROSOFT_OAUTH === 'true';

function makeDemoUser(role: AppRole): AuthSessionUser {
  const emailByRole: Record<AppRole, string> = {
    ADMIN: 'admin.demo@energisa.com.br',
    GESTOR: 'gestor.demo@energisa.com.br',
    ANALISTA: 'analista.demo@energisa.com.br',
    FINANCEIRO: 'financeiro.demo@energisa.com.br',
    CONSULTA: 'consulta.demo@energisa.com.br',
  };
  return {
    id: `demo-${role.toLowerCase()}`,
    email: emailByRole[role],
    fullName: `${role} (Demonstração)`,
    role,
    isDemo: true,
  };
}

function getRedirectUrl(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthSessionUser | null>(() => {
    if (isSupabaseConfigured) return null;
    try {
      const saved = sessionStorage.getItem(DEMO_USER_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as AuthSessionUser;
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [loading, setLoading] = useState(isSupabaseConfigured);

  const loadProfile = async (userId: string, email: string, throwOnMissing = false) => {
    if (!supabase) return;

    if (!email.toLowerCase().endsWith('@energisa.com.br')) {
      await supabase.auth.signOut();
      setUser(null);
      if (throwOnMissing) {
        throw new Error('Acesso restrito ao domínio corporativo @energisa.com.br.');
      }
      return;
    }

    const fetchProfileAndRole = async () =>
      Promise.all([
        supabase!.from('profiles').select('full_name, active').eq('id', userId).maybeSingle(),
        supabase!.from('user_roles').select('role').eq('user_id', userId),
      ]);

    let [{ data: profile }, { data: roles }] = await fetchProfileAndRole();

    // Pequena espera para sincronizar com o trigger de provisionamento no primeiro acesso
    if (!profile) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      [{ data: profile }, { data: roles }] = await fetchProfileAndRole();
    }

    if (!profile || !profile.active) {
      await supabase.auth.signOut();
      setUser(null);
      if (throwOnMissing) {
        throw new Error(
          'Usuário autenticado, mas sem perfil ativo em public.profiles. Execute a migration 202612240002_corporate_auto_auth.sql no Supabase.',
        );
      }
      return;
    }

    const primaryRole = (roles?.[0]?.role as AppRole | undefined) ?? 'CONSULTA';
    setUser({
      id: userId,
      email,
      fullName: profile.full_name,
      role: primaryRole,
      isDemo: false,
    });
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session?.user.email) {
        await loadProfile(data.session.user.id, data.session.user.email);
      }
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user.email) {
        await loadProfile(session.user.id, session.user.email);
      } else {
        setUser(null);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const requestOtp = async (email: string) => {
    const normalized = email.trim().toLowerCase();
    if (!normalized.endsWith('@energisa.com.br')) {
      throw new Error('Acesso restrito ao domínio corporativo @energisa.com.br.');
    }
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase não configurado neste ambiente. Utilize o acesso DEMONSTRAÇÃO.');
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: normalized,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: getRedirectUrl(),
      },
    });
    if (error) throw new Error(error.message);
  };

  const verifyOtp = async (email: string, token: string) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase não configurado neste ambiente.');
    }
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: token.trim(),
      type: 'email',
    });
    if (error) throw new Error(error.message);
    if (data.user?.email) {
      await loadProfile(data.user.id, data.user.email, true);
    }
  };

  const signInWithMicrosoft = async () => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase não configurado neste ambiente.');
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'azure',
      options: {
        scopes: 'email openid profile',
        redirectTo: getRedirectUrl(),
      },
    });
    if (error) throw new Error(error.message);
  };

  const loginDemo = (role: AppRole) => {
    const demoUser = makeDemoUser(role);
    setUser(demoUser);
    try {
      sessionStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(demoUser));
    } catch {
      // ignore
    }
  };

  const switchDemoRole = (role: AppRole) => {
    if (isSupabaseConfigured) return;
    loginDemo(role);
  };

  const signOut = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    try {
      sessionStorage.removeItem(DEMO_USER_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoMode: !isSupabaseConfigured,
        isMicrosoftOAuthEnabled,
        requestOtp,
        verifyOtp,
        signInWithMicrosoft,
        loginDemo,
        switchDemoRole,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return ctx;
}
