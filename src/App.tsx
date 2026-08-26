import { useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import { AssistantProvider, useAssistantUi } from './contexts/AssistantContext';
import AssistantDock from './components/AssistantDock';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import AnalyticsPage from './pages/AnalyticsPage';
import CalendarPage from './pages/CalendarPage';
import InsightsPage from './pages/InsightsPage';

function LegacyAssistantRoute() {
  const { abrir } = useAssistantUi();
  const navigate = useNavigate();

  useEffect(() => {
    abrir();
    navigate('/', { replace: true });
  }, [abrir, navigate]);

  return null;
}

function AuthenticatedApp() {
  const { aberto } = useAssistantUi();

  return (
    <>
      <div
        className={`min-h-screen transition-[padding] duration-300 ${
          aberto ? 'xl:pr-[420px]' : ''
        }`}
      >
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/insights" element={<InsightsPage />} />
          <Route path="/assistant" element={<LegacyAssistantRoute />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      <AssistantDock />
    </>
  );
}

function App() {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="*" element={<LoginPage />} />
      </Routes>
    );
  }

  return (
    <AssistantProvider ownerId={user!.id}>
      <AuthenticatedApp />
    </AssistantProvider>
  );
}

export default App;
