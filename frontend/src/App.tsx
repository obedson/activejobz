import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import Jobs from './pages/jobs/Jobs';
import JobDetail from './pages/jobs/JobDetail';
import CompanyProfile from './pages/companies/CompanyProfile';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import NotFound from './pages/NotFound';
import SeekerDashboard from './pages/seeker/Dashboard';
import SeekerProfile from './pages/seeker/Profile';
import SeekerDocuments from './pages/seeker/Documents';
import SeekerApplications from './pages/seeker/Applications';
import SeekerApplicationDetail from './pages/seeker/ApplicationDetail';
import SavedJobs from './pages/seeker/SavedJobs';
import EmployerDashboard from './pages/employer/Dashboard';
import EmployerCompany from './pages/employer/Company';
import EmployerJobs from './pages/employer/Jobs';
import EmployerJobEditor from './pages/employer/JobEditor';
import EmployerApplicants from './pages/employer/Applicants';
import EmployerApplicantDetail from './pages/employer/ApplicantDetail';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="jobs" element={<Jobs />} />
        <Route path="jobs/:id" element={<JobDetail />} />
        <Route path="companies/:slug" element={<CompanyProfile />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />

        <Route path="dashboard" element={<ProtectedRoute role="job_seeker"><SeekerDashboard /></ProtectedRoute>} />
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
  );
}