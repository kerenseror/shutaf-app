import { createContext, PropsWithChildren, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getSession, onSessionChange, refreshSession, type Session } from './neonAuth';

interface SessionState {
  session: Session | null;
  loading: boolean;
}

const SessionContext = createContext<SessionState>({ session: null, loading: true });

/** Signed-in user from Neon Auth. session.user.id is the same id that RLS sees as auth.uid(). */
export function SessionProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<SessionState>({ session: getSession(), loading: true });

  useEffect(() => {
    const off = onSessionChange((session) => setState({ session, loading: false }));
    refreshSession().finally(() => setState({ session: getSession(), loading: false }));
    // Back from the background: check the session is still valid (signed out elsewhere, expired).
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refreshSession();
    });
    return () => {
      off();
      sub.remove();
    };
  }, []);

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
