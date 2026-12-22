import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { trackAnalyticsPageView } from './lib/analytics';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import Billing from './pages/Billing';
import Docs from './pages/Docs';
import Home from './pages/Home';
import NotFound from './pages/NotFound';
import AuthCallback from './pages/auth/AuthCallback';
import CompleteSignup from './pages/auth/CompleteSignup';
import ForgotPassword from './pages/auth/ForgotPassword';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import ResetPassword from './pages/auth/ResetPassword';
import CompanyProfile from './pages/companies/CompanyProfile';
import EmployerApplicantDetail from './pages/employer/ApplicantDetail';
import EmployerApplicants from './pages/employer/Applicants';
import EmployerCompany from './pages/employer/Company';
import EmployerDashboard from './pages/employer/Dashboard';
import EmployerJobEditor from './pages/employer/JobEditor';
import EmployerJobs from './pages/employer/Jobs';
import JobDetail from './pages/jobs/JobDetail';
import Jobs from './pages/jobs/Jobs';
import SeekerApplicationDetail from './pages/seeker/ApplicationDetail';
import SeekerApplications from './pages/seeker/Applications';
import SeekerDashboard from './pages/seeker/Dashboard';
import DiscoverJobs from './pages/seeker/DiscoverJobs';
import SeekerDocuments from './pages/seeker/Documents';
import SeekerProfile from './pages/seeker/Profile';
import SavedJobs from './pages/seeker/SavedJobs';

function PageViewTracker() {
  const location = useLocation();
  useEffect(() => {
    trackAnalyticsPageView(`${location.pathname}${location.search}`);
  }, [location.pathname, location.search]);
  return null;
}

export default function App() {
  return (
    <>
      <PageViewTracker />
      <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="jobs" element={<Jobs />} />
        <Route path="jobs/:id" element={<JobDetail />} />
        <Route path="companies/:slug" element={<CompanyProfile />} />
        <Route path="billing" element={<Billing />} />
        <Route path="docs" element={<Docs />} />
        <Route path="login" element={<Login />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="auth/callback" element={<AuthCallback />} />
        <Route path="auth/complete" element={<CompleteSignup />} />
        <Route path="register" element={<Register />} />

        <Route path="dashboard" element={<ProtectedRoute role="job_seeker"><SeekerDashboard /></ProtectedRoute>} />
        <Route path="discover" element={<ProtectedRoute role="job_seeker"><DiscoverJobs /></ProtectedRoute>} />
        <Route path="profile" element={<ProtectedRoute role="job_seeker"><SeekerProfile /></ProtectedRoute>} />
        <Route path="documents" element={<ProtectedRoute role="job_seeker"><SeekerDocuments /></ProtectedRoute>} />
        <Route path="applications" element={<ProtectedRoute role="job_seeker"><SeekerApplications /></ProtectedRoute>} />
        <Route path="applications/:id" element={<ProtectedRoute role="job_seeker"><SeekerApplicationDetail /></ProtectedRoute>} />
        <Route path="saved-jobs" element={<ProtectedRoute role="job_seeker"><SavedJobs /></ProtectedRoute>} />

        <Route path="employer" element={<ProtectedRoute role="employer"><EmployerDashboard /></ProtectedRoute>} />
        <Route path="employer/company" element={<ProtectedRoute role="employer"><EmployerCompany /></ProtectedRoute>} />
        <Route path="employer/jobs" element={<ProtectedRoute role="employer"><EmployerJobs /></ProtectedRoute>} />
        <Route path="employer/jobs/new" element={<ProtectedRoute role="employer"><EmployerJobEditor /></ProtectedRoute>} />
        <Route path="employer/jobs/:id/edit" element={<ProtectedRoute role="employer"><EmployerJobEditor /></ProtectedRoute>} />
        <Route path="employer/jobs/:id/applicants" element={<ProtectedRoute role="employer"><EmployerApplicants /></ProtectedRoute>} />
        <Route path="employer/applications/:id" element={<ProtectedRoute role="employer"><EmployerApplicantDetail /></ProtectedRoute>} />

        <Route path="*" element={<NotFound />} />
      </Route>
      </Routes>
    </>
  );
}
