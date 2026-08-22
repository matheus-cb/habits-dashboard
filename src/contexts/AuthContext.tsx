import { createContext, useContext, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import { authApi } from '@/lib/api/auth';
import { onUnauthorized } from '@/lib/api/session';
import type { User, LoginCredentials, RegisterCredentials } from '@/types';
import { mensagemDeErro } from '@/lib/errors';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  error: string | null;
  login: (credentials: LoginCredentials, rememberMe?: boolean) => Promise<boolean>;
  register: (credentials: RegisterCredentials) => Promise<boolean>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = authApi.getToken();
    if (token) {
      loadUser();
    } else {
      setLoading(false);
    }
  }, []);

  // INV-21: qualquer 401 vindo da API derruba a sessão.
  //
  // Zerar `user` já é o redirecionamento: o `App` renderiza a `LoginPage` para
  // qualquer rota quando não há usuário. Não há chamada de navegação aqui de
  // propósito — duas fontes de verdade para "está logado?" divergiriam.
  useEffect(() => {
    return onUnauthorized(() => {
      authApi.removeToken();
      setUser(null);
      setError(null);
    });
  }, []);

  async function loadUser() {
    try {
      const userData = await authApi.getProfile();
      setUser(userData);
    } catch {
      // Token inválido ou expirado no carregamento inicial: limpa e segue como
      // anônimo. A mensagem não interessa aqui — a pessoa vê a tela de login.
      authApi.removeToken();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }

  const errorMessages: Record<string, string> = {
    'Invalid credentials': 'Email ou senha incorretos',
    'Email already exists': 'Este email já está cadastrado',
    'User not found': 'Usuário não encontrado',
  };

  function translateError(message: string): string {
    return errorMessages[message] || message;
  }

  async function login(credentials: LoginCredentials, rememberMe = true) {
    try {
      setError(null);
      const { accessToken, user } = await authApi.login(credentials);
      authApi.saveToken(accessToken, rememberMe);
      setUser(user);
      return true;
    } catch (err: unknown) {
      setError(translateError(mensagemDeErro(err, 'Erro ao fazer login')));
      return false;
    }
  }

  async function register(credentials: RegisterCredentials) {
    try {
      setError(null);
      const { accessToken, user } = await authApi.register(credentials);
      authApi.saveToken(accessToken);
      setUser(user);
      return true;
    } catch (err: unknown) {
      setError(translateError(mensagemDeErro(err, 'Erro ao registrar')));
      return false;
    }
  }

  function logout() {
    authApi.removeToken();
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        login,
        register,
        logout,
        isAuthenticated: !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// O hook mora junto do Provider de propósito: separá-lo em outro arquivo só para
// satisfazer o fast refresh espalharia o contexto de auth em dois lugares. O
// custo é recarregar a página inteira ao editar este arquivo em dev.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
