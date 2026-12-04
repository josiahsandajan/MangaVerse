import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest, SESSION_EXPIRED_EVENT } from '../data/api';

const AuthContext = createContext(null);
const SESSION_CHANGE_KEY = 'mv-session-change';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [accountDeleted, setAccountDeleted] = useState(false);
  const activeCheck = useRef(null);

  const checkSession = useCallback(async (invalidate = false) => {
    activeCheck.current?.abort();
    const controller = new AbortController();
    activeCheck.current = controller;
    if (invalidate) setSession(null);
    try {
      const result = await apiRequest('/auth/session', { signal: controller.signal });
      if (!controller.signal.aborted) setSession(result);
    } catch (error) {
      if (!controller.signal.aborted) setSession((previous) =>
        previous && !previous.error ? previous : { error });
    }
  }, []);

  useEffect(() => {
    const recheck = () => checkSession();
    const invalidate = () => checkSession(true);
    const onStorage = (event) => { if (event.key === SESSION_CHANGE_KEY) invalidate(); };
    const onRestore = (event) => { if (event.persisted) invalidate(); };
    recheck();
    window.addEventListener('focus', recheck);
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', onRestore);
    window.addEventListener(SESSION_EXPIRED_EVENT, invalidate);
    return () => {
      activeCheck.current?.abort();
      window.removeEventListener('focus', recheck);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onRestore);
      window.removeEventListener(SESSION_EXPIRED_EVENT, invalidate);
    };
  }, [checkSession]);

  function acceptSession(user) {
    activeCheck.current?.abort();
    setSession({ user });
    try {
      // Other tabs fetch their session from the API. Store only a change signal.
      localStorage.setItem(SESSION_CHANGE_KEY, String(Math.random()));
    } catch {
      // Focus also rechecks the cookie when browser storage is unavailable.
    }
  }

  async function authenticate(mode, fields) {
    const result = await apiRequest(`/auth/${mode}`, { method: 'POST', body: fields });
    setAccountDeleted(false);
    acceptSession(result.user);
  }

  async function changePassword(fields) {
    const result = await apiRequest('/auth/account/password', { method: 'PUT', body: fields });
    acceptSession(result.user);
  }

  async function signOut() {
    await apiRequest('/auth/logout', { method: 'POST' });
    acceptSession(null);
  }

  async function closeAccountSession(path, method, fields) {
    await apiRequest(path, { method, body: fields });
    acceptSession(null);
  }

  async function deleteAccount(fields) {
    await apiRequest('/auth/account', { method: 'DELETE', body: fields });
    setAccountDeleted(true);
    acceptSession(null);
  }

  return (
    <AuthContext.Provider value={{
      user: session?.user ?? null,
      loading: !session,
      error: session?.error,
      retry: () => checkSession(true),
      authenticate,
      changePassword,
      signOut,
      signOutAll: (fields) => closeAccountSession('/auth/account/sign-out-all', 'POST', fields),
      deleteAccount,
      accountDeleted,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
