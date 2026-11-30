import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from '../../lib/supabase';

export interface SignUpResult {
  error: string | null;
  needsEmailConfirmation?: boolean;
}

export interface AuthContextType {
  session: Session | null;
  user: User | null;
  token: string | null;
  loading: boolean;
  isConfigured: boolean;
  isDemoMode: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, displayName?: string) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const configured = isSupabaseConfigured();
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    // If not configured, default to demo mode
    if (!configured) return true;
    return localStorage.getItem('aura_demo_mode') === 'true';
  });

  const token = session?.access_token || null;

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setLoading(false);
      return;
    }

    // Load active session
    supabase.auth.getSession().then(({ data: { session: existingSession } }) => {
      setSession(existingSession);
      setUser(existingSession?.user ?? null);
      if (existingSession) {
        setIsDemoMode(false);
        localStorage.removeItem('aura_demo_mode');
      }
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);
      if (newSession) {
        setIsDemoMode(false);
        localStorage.removeItem('aura_demo_mode');
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [configured]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: string | null }> => {
      const supabase = getSupabase();
      if (!supabase) {
        return { error: 'Supabase credentials are not configured in environment.' };
      }

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) {
          return { error: error.message };
        }

        if (data.session) {
          setSession(data.session);
          setUser(data.user);
          setIsDemoMode(false);
          localStorage.removeItem('aura_demo_mode');
        }

        return { error: null };
      } catch (err: any) {
        return { error: err.message || 'Unexpected sign-in failure' };
      }
    },
    []
  );

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      displayName?: string
    ): Promise<SignUpResult> => {
      const supabase = getSupabase();
      if (!supabase) {
        return { error: 'Supabase credentials are not configured in environment.' };
      }

      try {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: displayName || email.split('@')[0],
            },
          },
        });

        if (error) {
          return { error: error.message };
        }

        if (data.session) {
          setSession(data.session);
          setUser(data.user);
          setIsDemoMode(false);
          localStorage.removeItem('aura_demo_mode');
          return { error: null, needsEmailConfirmation: false };
        }

        return { error: null, needsEmailConfirmation: true };
      } catch (err: any) {
        return { error: err.message || 'Unexpected sign-up failure' };
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    const supabase = getSupabase();
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setSession(null);
    setUser(null);
    setIsDemoMode(false);
    localStorage.removeItem('aura_demo_mode');
  }, []);

  const enterDemoMode = useCallback(() => {
    setIsDemoMode(true);
    localStorage.setItem('aura_demo_mode', 'true');
  }, []);

  const exitDemoMode = useCallback(() => {
    setIsDemoMode(false);
    localStorage.removeItem('aura_demo_mode');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        token,
        loading,
        isConfigured: configured,
        isDemoMode,
        signIn,
        signUp,
        signOut,
        enterDemoMode,
        exitDemoMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
