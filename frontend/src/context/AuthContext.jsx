import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.PROD ? '' : 'http://localhost:5000');
export const API = import.meta.env.VITE_API_URL || `${API_BASE}/api/v1`;

axios.defaults.withCredentials = true;
axios.defaults.timeout = 25000;

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState('');
  const hadActiveUserRef = useRef(false);

  useEffect(() => {
    hadActiveUserRef.current = Boolean(user);
  }, [user]);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice('');
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/auth/session`);
      const resolvedUser = data?.authenticated ? (data.user || null) : null;
      setUser(resolvedUser);
      return resolvedUser;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    const interceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        const status = error?.response?.status;
        const url = error?.config?.url || '';
        const isAuthEndpoint =
          url.includes('/auth/login') ||
          url.includes('/auth/register') ||
          url.includes('/auth/me') ||
          url.includes('/auth/session') ||
          url.includes('/auth/logout');

        if (status === 401 && !isAuthEndpoint) {
          if (hadActiveUserRef.current) {
            setSessionNotice('Sesi Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.');
          }
          setUser(null);
        }
        return Promise.reject(error);
      }
    );
    return () => axios.interceptors.response.eject(interceptor);
  }, []);

  const login = async (email, password) => {
    const { data } = await axios.post(`${API}/auth/login`, { email, password });
    setSessionNotice('');
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await axios.post(`${API}/auth/register`, payload);
    return data;
  };

  const logout = async () => {
    try {
      await axios.post(`${API}/auth/logout`);
    } finally {
      setSessionNotice('');
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, sessionNotice, clearSessionNotice, login, register, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  return ctx;
};
