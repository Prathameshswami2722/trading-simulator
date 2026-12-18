import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { AuthContext } from './auth-session';
import { backend, publicApi } from '../api';

function expiration(token) {
  try {
    const payload = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
    const { exp } = JSON.parse(atob(payload));
    return Number.isSafeInteger(exp) ? exp * 1000 : 0;
  } catch {
    return 0;
  }
}

function readToken() {
  return localStorage.getItem('token');
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(readToken);
  const [verified, setVerified] = useState(null);
  const [failure, setFailure] = useState(null);
  const [attempt, setAttempt] = useState(0);

  const invalidate = useCallback(candidate => {
    if (readToken() === candidate) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    }
    setToken(current => current === candidate ? null : current);
  }, []);

  useEffect(() => {
    function sync(event) {
      if (!event.key || event.key === 'token') setToken(readToken());
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const expiry = expiration(token);
    const checkExpiry = () => {
      if (Date.now() >= expiry) invalidate(token);
    };
    if (expiry > Date.now()) {
      publicApi.get('/auth/session', {
        headers: { Authorization: 'Bearer ' + token }, signal: controller.signal,
      }).then(({ data }) => {
        if (!controller.signal.aborted) {
          setVerified({ token, user: data.user });
          setFailure(null);
        }
      }).catch(error => {
        if (controller.signal.aborted) return;
        if (error.response?.status === 401) invalidate(token);
        else setFailure({ token, message: 'Unable to verify your session.' });
      });
    }
    const timer = window.setTimeout(checkExpiry, Math.max(0, expiry - Date.now()));
    window.addEventListener('focus', checkExpiry);
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener('focus', checkExpiry);
    };
  }, [token, attempt, invalidate]);

  const api = useMemo(() => {
    const client = axios.create({
      baseURL: backend + '/api', timeout: 9000,
      headers: { Authorization: 'Bearer ' + token },
    });
    client.interceptors.response.use(undefined, error => {
      if (error.response?.status === 401) invalidate(token);
      return Promise.reject(error);
    });
    return client;
  }, [token, invalidate]);

  async function authenticate(action, email, password) {
    try {
      const { data } = await publicApi.post('/auth/' + action, { email, password });
      localStorage.setItem('token', data.token);
      setVerified({ token: data.token, user: data.user });
      setFailure(null);
      setToken(data.token);
      return { success: true };
    } catch (error) {
      return { success: false, message: error.response?.data?.message || 'Authentication service unavailable' };
    }
  }

  const user = token && token === verified?.token ? verified.user : null;
  const sessionError = token && token === failure?.token ? failure.message : null;
  return <AuthContext.Provider value={{
    user, token: user ? token : null, api, sessionError,
    loading: Boolean(token && !user && !sessionError),
    retrySession: () => { setFailure(null); setAttempt(value => value + 1); },
    logout: () => invalidate(token),
    invalidate: () => invalidate(token),
    login: (email, password) => authenticate('login', email, password),
    register: (email, password) => authenticate('register', email, password),
  }}>{children}</AuthContext.Provider>;
}
