import type { Dispatch, SetStateAction } from 'react';
import { useEffect, useRef, useState } from 'react';
import { type Page } from '../../app/navigation';
import { loadInitialData } from '../../data/localData';
import { demoPasswords } from '../../data/mockData';
import type { RemotePortal } from '../../data/persistence/contracts';
import { createId } from '../../lib/ids';
import { capitalizeName } from '../../lib/names';
import type { AppData, Profile, SignupForm } from '../../types';
import { normalizeEquipment } from '../equipment/equipment';
import { SESSION_TIMEOUT_MINS, SESSION_USER_KEY } from './session';

export function useAuthSession({ repository, setData, setPage, setSystemNotice, data, persist }: {
  repository: RemotePortal['auth'] | null;
  setData: Dispatch<SetStateAction<AppData>>;
  setPage: Dispatch<SetStateAction<Page>>;
  setSystemNotice: Dispatch<SetStateAction<string>>;
  data: AppData;
  persist: (updater: (draft: AppData) => AppData) => void;
}) {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);

  const [sessionLoading, setSessionLoading] = useState(true);

  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');

  const [authError, setAuthError] = useState('');
  const refreshRequest = useRef(0);

  const signIn = (user: Profile) => {
    localStorage.setItem(SESSION_USER_KEY, user.id);
    setCurrentUser(user);
  };

  const signOut = () => {
    refreshRequest.current++;
    localStorage.removeItem(SESSION_USER_KEY);
    setCurrentUser(null);
  };

  const refreshRemoteData = async (userId?: string) => {
    if (!repository) return null;
    const request = ++refreshRequest.current;
    const remote = await repository.load();
    if (request !== refreshRequest.current) return null;
    const normalizedRemote = { ...remote, equipment: remote.equipment.map(normalizeEquipment) };
    setData(normalizedRemote);
    const targetUserId = userId ?? currentUser?.id ?? localStorage.getItem(SESSION_USER_KEY);
    if (targetUserId) {
      const refreshedUser = normalizedRemote.profiles.find((p) => p.id === targetUserId);
      if (refreshedUser) setCurrentUser(refreshedUser);
    }
    return normalizedRemote;
  };

  useEffect(() => {
    let active = true;
    const savedId = localStorage.getItem(SESSION_USER_KEY);
    const restore = async () => {
      if (repository) {
        // Fetch fresh data, then look up saved user in remote profiles
        try {
          const remote = await repository.load();
          if (!active) return;
          const normalizedRemote = { ...remote, equipment: remote.equipment.map(normalizeEquipment) };
          setData(normalizedRemote);
          if (savedId) {
            const user = normalizedRemote.profiles.find((p) => p.id === savedId);
            if (user && user.status === 'active') {
              setCurrentUser(user);
              setPage(user.role === 'admin' ? 'dashboard' : 'sessions');
            } else {
              // Saved ID invalid or account deactivated — clear it
              localStorage.removeItem(SESSION_USER_KEY);
            }
          }
        } catch (error) {
          if (!active) return;
          setAuthError(error instanceof Error ? error.message : 'Could not restore the session. Please try signing in again.');
        }
      } else if (savedId) {
        // Demo / localStorage mode: restore from in-memory data
        const localData = loadInitialData();
        const user = localData.profiles.find((p) => p.id === savedId);
        if (user && user.status === 'active') {
          setCurrentUser(user);
          setPage(user.role === 'admin' ? 'dashboard' : 'sessions');
        } else {
          localStorage.removeItem(SESSION_USER_KEY);
        }
      }
      setSessionLoading(false);
    };
    void restore();
    return () => { active = false; refreshRequest.current++; };
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        signOut();
        alert('You have been logged out due to inactivity.');
      }, SESSION_TIMEOUT_MINS * 60 * 1000);
    };
    const events = ['mousemove', 'keydown', 'pointerdown', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [currentUser]);

  const defaultPageForRole = (role: Profile['role']): Page =>
    role === 'admin' ? 'dashboard' : 'sessions';

  const handleLogin = async (email: string, password: string) => {
    const normalized = email.trim().toLowerCase();
    if (repository) {
      try {
        // Load latest data first so profiles are fresh
        const remote = await refreshRemoteData();
        const user = await repository.login(normalized, password);
        if (!user) {
          setAuthError('Incorrect email or password.');
          return;
        }
        if (user.status !== 'active') {
          setAuthError('This account is waiting for admin approval.');
          return;
        }
        // Ensure we have the full profile from refreshed remote data
        const freshUser = remote?.profiles.find((p) => p.id === user.id) ?? user;
        signIn(freshUser);
        setPage(defaultPageForRole(freshUser.role));
        setAuthError('');
        setSystemNotice('');
      } catch (error) {
        setAuthError(error instanceof Error ? error.message : 'Could not log in.');
      }
      return;
    }
    // Demo mode fallback
    const user = data.profiles.find((p) => p.email.toLowerCase() === normalized);
    if (!user || demoPasswords[normalized] !== password) {
      setAuthError('Incorrect email or password.');
      return;
    }
    if (user.status !== 'active') { setAuthError('This account is waiting for admin approval.'); return; }
    signIn(user);
    setPage(defaultPageForRole(user.role));
    setAuthError('');
  };

  const handleSignup = async (form: SignupForm) => {
    const email = form.email.trim().toLowerCase();
    if (repository) {
      try {
        // Check if email already exists
        const { data: existing } = await repository.findByEmail(email);
        if (existing) { setAuthError('An account with this email already exists.'); return; }
        const insert = await repository.insert({
          name: capitalizeName(form.name), email, password: form.password,
          phone: form.phone, role: 'staff', title: form.title,
          clinic_id: form.clinicId || null, status: 'pending',
        });
        if (insert.error) throw insert.error;
        await refreshRemoteData();
        setAuthError('Account created. An admin can approve it from the Staff page.');
        setAuthMode('login');
        return;
      } catch (error) {
        setAuthError(error instanceof Error ? error.message : 'Could not create staff account.');
        return;
      }
    }
    if (data.profiles.some((p) => p.email.toLowerCase() === email)) {
      setAuthError('An account with this email already exists.'); return;
    }
    const profile: Profile = {
      id: createId('staff'), name: capitalizeName(form.name), email, phone: form.phone,
      role: 'staff', title: form.title, clinicId: form.clinicId, status: 'pending',
    };
    demoPasswords[email] = form.password;
    persist((draft) => ({ ...draft, profiles: [...draft.profiles, profile] }));
    setAuthError('Account created. An admin can approve it from Staff.');
    setAuthMode('login');
  };
  return { currentUser, sessionLoading, authMode, setAuthMode, authError, signOut, refreshRemoteData, handleLogin, handleSignup };
}
