import React, { createContext, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface AuthUser {
  id: string;
  email: string;
  mode: 'supabase';
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isSupabaseConfigured: boolean;
  signIn: (identifier: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const LEGACY_LOCAL_SESSION_KEY = 'casafinanzas_local_session_v1';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    localStorage.removeItem(LEGACY_LOCAL_SESSION_KEY);

    async function init() {
      if (supabase && isSupabaseConfigured) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (active && session?.user) {
          setUser({
            id: session.user.id,
            email: session.user.email ?? 'usuario@hogar.cl',
            mode: 'supabase',
          });
        }
      }
      if (active) setLoading(false);
    }

    init();

    if (supabase && isSupabaseConfigured) {
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, session) => {
        if (session?.user) {
          setUser({
            id: session.user.id,
            email: session.user.email ?? 'usuario@hogar.cl',
            mode: 'supabase',
          });
        } else {
          setUser(null);
        }
      });

      return () => {
        active = false;
        subscription.unsubscribe();
      };
    }

    return () => {
      active = false;
    };
  }, []);

  const normalizeIdentifier = (identifier: string) => {
    const trimmed = identifier.trim().toLowerCase();
    return trimmed.includes('@') ? trimmed : `${trimmed}@casafinanzas.cl`;
  };

  const signIn = async (identifier: string, password: string) => {
    if (!supabase || !isSupabaseConfigured) {
      return {
        error:
          'Supabase no está configurado en .env. Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.',
      };
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: normalizeIdentifier(identifier),
      password,
    });
    if (error) {
      return { error: error.message };
    }
    return { error: null };
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isSupabaseConfigured,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
