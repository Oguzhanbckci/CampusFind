import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import { isKastamonuEmail } from '@/constants/campus';
import { fetchMe, registerUser } from '@/services/api';
import { isSupabaseConfigured, supabase } from '@/services/supabase';
import type { UserProfile } from '@/types/api.types';

interface AuthContextValue {
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  isAuthenticated: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (fullName: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'E-posta veya şifre hatalı.';
  if (lower.includes('email not confirmed')) return 'E-posta adresi henüz doğrulanmamış.';
  if (lower.includes('too many requests')) return 'Çok fazla deneme yapıldı. Lütfen biraz bekleyin.';
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (activeSession: Session | null) => {
    if (!activeSession?.access_token) {
      setProfile(null);
      return;
    }

    try {
      const me = await fetchMe(activeSession.access_token);
      setProfile(me);
    } catch {
      const email = activeSession.user.email ?? '';
      const meta = activeSession.user.user_metadata as { full_name?: string } | undefined;
      setProfile({
        id: activeSession.user.id,
        full_name: meta?.full_name || email.split('@')[0] || 'Kullanıcı',
        email,
        is_campus_verified: isKastamonuEmail(email),
      });
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        await loadProfile(data.session);
        if (mounted) setLoading(false);
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      void loadProfile(nextSession);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!supabase) throw new Error('Supabase henüz yapılandırılmamış.');
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw new Error(translateAuthError(error.message));
      setSession(data.session);
      await loadProfile(data.session);
    },
    [loadProfile]
  );

  const signUp = useCallback(
    async (fullName: string, email: string, password: string) => {
      if (!supabase) throw new Error('Supabase henüz yapılandırılmamış.');
      const normalizedEmail = email.trim().toLowerCase();
      await registerUser(fullName.trim(), normalizedEmail, password);
      await signIn(normalizedEmail, password);
    },
    [signIn]
  );

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadProfile(session);
  }, [loadProfile, session]);

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        loading,
        isAuthenticated: Boolean(session?.access_token),
        signIn,
        signUp,
        signOut,
        refreshProfile,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth yalnızca AuthProvider içinde kullanılabilir.');
  return ctx;
}
