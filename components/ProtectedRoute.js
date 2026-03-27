import { PlayerSkeleton } from '@/components/LoadingSkeleton';
import { useAuth } from '@/lib/AuthContext';

export default function ProtectedRoute({ children, fallback }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <PlayerSkeleton />;
  }

  if (!isAuthenticated) {
    return fallback;
  }

  return children;
}
