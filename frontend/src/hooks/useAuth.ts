'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, clearStoredSession, getStoredUser } from '@/lib/api';
import { AuthUser } from '@/types';

export function useAuth(autoDemo = true) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    async function init() {
      const existing = getStoredUser();
      if (existing) {
        if (active) {
          setUser(existing);
          setReady(true);
        }
        return;
      }
      if (autoDemo) {
        try {
          const demoUser = await api.ensureLocalDemoSession();
          if (active) setUser(demoUser);
        } catch {
          // Backend might be offline; still mark ready
        }
      }
      if (active) setReady(true);
    }
    init();
    return () => {
      active = false;
    };
  }, [autoDemo]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await api.login(username, password);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    clearStoredSession();
    setUser(null);
  }, []);

  return { user, ready, login, logout };
}
