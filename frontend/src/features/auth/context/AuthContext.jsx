import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../../../config/supabase';

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem('ai_wardrobe_user');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  const syncUser = (sess, manualUser = null) => {
    setSession(sess);
    const activeUser = sess?.user ?? manualUser ?? null;
    setUser(activeUser);
    if (activeUser) {
      try {
        localStorage.setItem('ai_wardrobe_user', JSON.stringify(activeUser));
      } catch (e) {
        console.warn('Failed to cache user in localStorage', e);
      }
    } else {
      localStorage.removeItem('ai_wardrobe_user');
    }
  };

  useEffect(() => {
    // 1. Get initial session on app mount
    supabase.auth.getSession().then(({ data: { session } }) => {
      syncUser(session);
      setLoading(false);
    }).catch(err => {
      console.warn('Error fetching initial Supabase session:', err);
      setLoading(false);
    });

    // 2. Listen to auth changes (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      syncUser(session);
      setLoading(false);
    });

    return () => subscription?.unsubscribe?.();
  }, []);

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

  const signUp = async (email, password, metadata = {}) => {
    try {
      // 1. Attempt pre-confirmed registration via backend (bypasses Supabase SMTP email rate limits)
      const res = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          fullName: metadata.full_name || '',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        // If it's a specific user input validation error, re-throw it to show the user
        const lowerMsg = (data.message || '').toLowerCase();
        const isValidationError = 
          lowerMsg.includes('already registered') || 
          lowerMsg.includes('already exists') ||
          lowerMsg.includes('valid email') ||
          lowerMsg.includes('password');

        if (isValidationError) {
          throw new Error(data.message);
        }

        // If it's a server/configuration error (e.g. Supabase admin client not initialized),
        // log warning and gracefully fall back to direct Supabase client registration
        console.warn('Backend pre-confirmed registration unavailable, falling back to direct Supabase:', data.message);
        throw new Error('BACKEND_FALLBACK');
      }

      // Automatically sign in the user right away
      return await signIn(email, password);
    } catch (apiErr) {
      // Only re-throw if it's an explicit user validation error
      if (apiErr.message !== 'BACKEND_FALLBACK' && !apiErr.message.includes('fetch') && !apiErr.message.includes('Failed to fetch')) {
        throw apiErr;
      }

      console.warn('Registering directly with Supabase client...');

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata,
        },
      });

      if (error) {
        if (error.message?.toLowerCase().includes('rate limit')) {
          throw new Error('Supabase email rate limit exceeded. Please disable "Confirm email" in your Supabase Dashboard (Authentication -> Providers -> Email) to allow instant registration.');
        }
        throw error;
      }

      if (data.session) {
        syncUser(data.session, data.user);
      } else if (data.user) {
        syncUser(null, data.user);
      }
      return data;
    }
  };

  const signIn = async (email, password) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      syncUser(data.session, data.user);
      return data;
    } catch (err) {
      // If direct Supabase signIn threw an error, attempt backend fallback login
      console.warn('Client signInWithPassword failed, attempting backend fallback:', err.message);
      try {
        const res = await fetch(`${API_URL}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const backData = await res.json().catch(() => ({}));
        if (res.ok && backData.user) {
          if (backData.session) {
            try {
              await supabase.auth.setSession(backData.session);
            } catch (e) {
              console.warn('Could not set Supabase session from backend response', e);
            }
          }
          syncUser(backData.session, backData.user);
          return backData;
        }
      } catch (backErr) {
        console.warn('Backend login fallback unavailable:', backErr.message);
      }
      // Re-throw original user authentication error (e.g. "Invalid login credentials")
      throw err;
    }
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn('Sign out warning:', err);
    } finally {
      syncUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signUp, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
