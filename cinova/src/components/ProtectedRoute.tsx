import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PageLoader, EmptyState } from './Common';

export function ProtectedRoute({ children, adminOnly = false }: { children: ReactNode; adminOnly?: boolean }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader label="Checking your account…" />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (adminOnly && user.role !== 'admin') {
    return (
      <div className="container-cine flex min-h-[70vh] items-center justify-center pb-16 pt-32">
        <EmptyState
          icon={ShieldAlert}
          title="Administrator access only"
          description="This area is for CINOVA administrators. If you believe you should have access, ask an administrator to update your role."
          action={<a href="/" className="btn btn-primary">Back to home</a>}
        />
      </div>
    );
  }
  return <>{children}</>;
}
