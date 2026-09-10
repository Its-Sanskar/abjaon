import React, { createContext, useContext, useState, useEffect } from 'react';
import { AuthSessionUser } from '../../shared/types.js';
import api from '../services/api.js';

interface AuthContextType {
  user: AuthSessionUser | null;
  token: string | null;
  isLoading: boolean;
  login: (token: string, user: AuthSessionUser) => void;
  logout: () => void;
  refreshUserContext: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('accessToken'));
  const [isLoading, setIsLoading] = useState(true);

  const refreshUserContext = async () => {
    try {
      const currentToken = localStorage.getItem('accessToken');
      if (!currentToken) {
        setUser(null);
        setIsLoading(false);
        return;
      }
      const response: any = await api.get('/auth/me');
      if (response?.data?.user) {
        setUser(response.data.user);
      }
    } catch (e) {
      console.warn('Session check failed or expired');
      localStorage.removeItem('accessToken');
      setUser(null);
      setToken(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshUserContext();
  }, []);

  const login = (newToken: string, newUser: AuthSessionUser) => {
    localStorage.setItem('accessToken', newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (e) {}
    localStorage.removeItem('accessToken');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, logout, refreshUserContext }}>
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
