import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { DashboardPage } from './pages/DashboardPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SettingsPage } from './pages/SettingsPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';

function getCurrentRoute() {
  if (typeof window === 'undefined') return { pathname: '/login', search: '' };
  return { pathname: window.location.pathname, search: window.location.search };
}

function AppRouter() {
  const { authReady, user } = useAuth();
  const [route, setRoute] = useState(getCurrentRoute);

  const navigate = useCallback((to: string, replace = false) => {
    const url = new URL(to, window.location.origin);
    if (replace) {
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    } else {
      window.history.pushState({}, '', `${url.pathname}${url.search}`);
    }
    setRoute({ pathname: url.pathname, search: url.search });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(getCurrentRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Auth-aware route guards
  useEffect(() => {
    if (!authReady) return;
    const isProtected =
      route.pathname === '/dashboard' ||
      route.pathname === '/profile' ||
      route.pathname === '/settings';
    const isAuthPage =
      route.pathname === '/login' ||
      route.pathname === '/register' ||
      route.pathname === '/forgot-password';

    if (route.pathname === '/') {
      navigate(user ? '/dashboard' : '/login', true);
      return;
    }

    if (isProtected && !user) {
      navigate('/login', true);
      return;
    }

    if (isAuthPage && user && route.pathname !== '/forgot-password') {
      navigate('/dashboard', true);
    }
  }, [authReady, navigate, route.pathname, user]);

  if (!authReady) {
    return (
      <div className="lavender-backdrop min-h-screen flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-sm font-medium text-[#584B7A]">
          <Loader2 className="h-6 w-6 animate-spin text-[#6B52CC]" aria-hidden="true" />
          <span>Loading your session...</span>
        </div>
      </div>
    );
  }

  const params = new URLSearchParams(route.search);
  const profileTab = params.get('tab') === 'security' ? 'security' : 'profile';
  const oobCode = params.get('oobCode') || params.get('token');

  switch (route.pathname) {
    case '/register':
      return <RegisterPage onNavigate={navigate} />;
    case '/forgot-password':
      return <ForgotPasswordPage onNavigate={navigate} />;
    case '/reset-password':
      return <ResetPasswordPage oobCode={oobCode} onNavigate={navigate} />;
    case '/verify-email':
      return <VerifyEmailPage oobCode={oobCode} onNavigate={navigate} />;
    case '/dashboard':
      return user ? <DashboardPage onNavigate={navigate} /> : <LoginPage onNavigate={navigate} />;
    case '/profile':
      return user ? (
        <ProfilePage initialTab={profileTab} onNavigate={navigate} />
      ) : (
        <LoginPage onNavigate={navigate} />
      );
    case '/settings':
      return user ? <SettingsPage onNavigate={navigate} /> : <LoginPage onNavigate={navigate} />;
    case '/login':
    default:
      return <LoginPage onNavigate={navigate} />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
