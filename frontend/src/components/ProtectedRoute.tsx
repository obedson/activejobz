import { Navigate, useLocation } from 'react-router-dom';
import type { ReactElement } from 'react';
import { useAuth } from '../lib/auth';
import type { Role } from '../lib/types';
import Spinner from './Spinner';

interface ProtectedRouteProps {
  role?: Role;
  children: ReactElement;
}

export default function ProtectedRoute({ role, children }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Spinner full />;
  if (!user) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }
  if (role && user.role !== role) {
    return <Navigate to={user.role === 'employer' ? '/employer' : '/dashboard'} replace />;
  }
  return children;
}
