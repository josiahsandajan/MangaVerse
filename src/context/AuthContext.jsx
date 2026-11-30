import { createContext, useContext, useState } from 'react';
import { apiRequest } from '../data/api';
import { useApiData } from '../hooks/useApiData';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const session = useApiData('/auth/session');
  const [updatedSession, setUpdatedSession] = useState(null);
  const user = updatedSession ? updatedSession.user : session.data?.user ?? null;

  async function authenticate(mode, fields) {
    const result = await apiRequest(`/auth/${mode}`, { method: 'POST', body: fields });
    setUpdatedSession({ user: result.user });
  }

  async function signOut() {
    await apiRequest('/auth/logout', { method: 'POST' });
    setUpdatedSession({ user: null });
  }

  return (
    <AuthContext.Provider value={{
      user,
      loading: !updatedSession && session.loading,
      error: !updatedSession ? session.error : null,
      retry: session.retry,
      authenticate,
      signOut,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
