import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/auth-session';

export default function ProtectedRoute({ children }) {
  const { user, loading, sessionError, retrySession, logout } = useAuth();
  if (loading) return <main className="session-state" role="status">Verifying session…</main>;
  if (sessionError) return <main className="session-state">
    <p role="alert">{sessionError}</p>
    <button onClick={retrySession}>Retry</button>
    <button onClick={logout}>Sign out</button>
  </main>;
  return user ? children : <Navigate to="/login" replace />;
}
