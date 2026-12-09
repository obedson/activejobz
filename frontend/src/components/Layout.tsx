import { Outlet } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import Footer from './Footer';
import Navbar from './Navbar';

export default function Layout() {
  const { user } = useAuth();

  if (user) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-on-surface lg:flex-row">
        <Navbar />
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="min-w-0 flex-1">
            <Outlet />
          </main>
          <Footer />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-on-surface">
      <Navbar />
      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
