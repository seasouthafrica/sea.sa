import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/useAuth';

import Landing from './pages/Landing.jsx';

const SignUp = lazy(() => import('./pages/SignUp.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const ResetPassword = lazy(() => import('./pages/ResetPassword.jsx'));
const LearnerDashboard = lazy(() => import('./pages/LearnerDashboard.jsx'));
const CoursePlayer = lazy(() => import('./pages/CoursePlayer.jsx'));
const AcceleratorCourse = lazy(() => import('./pages/AcceleratorCourse.jsx'));
const WorkReadinessCourse = lazy(() => import('./pages/WorkReadinessCourse.jsx'));
const EcommerceCourse = lazy(() => import('./pages/EcommerceCourse.jsx'));
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview.jsx'));
const AdminLearners = lazy(() => import('./pages/admin/AdminLearners.jsx'));
const AdminLearnerDetail = lazy(() => import('./pages/admin/AdminLearnerDetail.jsx'));
const AdminCourses = lazy(() => import('./pages/admin/AdminCourses.jsx'));
const AdminSubmissions = lazy(() => import('./pages/admin/AdminSubmissions.jsx'));

function PageLoader() {
  return <div className="p-8">Loading...</div>;
}

function RequireAuth({ children }) {
  const location = useLocation();
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8">Loading…</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

function RequireAdmin({ children }) {
  const location = useLocation();
  const { isAdmin, loading, profileLoading } = useAuth();
  if (loading || profileLoading) return <div className="p-8">Loading…</div>;
  if (!isAdmin) return <Navigate to="/admin/login" replace state={{ from: location }} />;
  return children;
}

function LegacyChapterRedirect() {
  const { chapterId } = useParams();
  return <Navigate to={`/accelerator/session/${chapterId}`} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/login" element={<Login mode="personal" />} />
          <Route path="/admin/login" element={<Login mode="admin" />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          <Route
            path="/accelerator"
            element={
              <RequireAuth>
                <AcceleratorCourse />
              </RequireAuth>
            }
          />
          <Route
            path="/accelerator/session/:chapterId"
            element={
              <RequireAuth>
                <AcceleratorCourse />
              </RequireAuth>
            }
          />
          <Route
            path="/accelerator/final-task"
            element={
              <RequireAuth>
                <AcceleratorCourse />
              </RequireAuth>
            }
          />
          {/* Legacy route redirects */}
          <Route path="/uplift/*" element={<Navigate to="/accelerator" replace />} />
          <Route path="/accelerator/chapter/:chapterId" element={<LegacyChapterRedirect />} />

          {/* Quarter 2 — Work Readiness & Professional Skills */}
          <Route
            path="/work-readiness"
            element={
              <RequireAuth>
                <WorkReadinessCourse />
              </RequireAuth>
            }
          />
          <Route
            path="/work-readiness/session/:sessionId"
            element={
              <RequireAuth>
                <WorkReadinessCourse />
              </RequireAuth>
            }
          />

          {/* Quarter 3 — E-commerce Basics */}
          <Route
            path="/ecommerce"
            element={
              <RequireAuth>
                <EcommerceCourse />
              </RequireAuth>
            }
          />
          <Route
            path="/ecommerce/session/:sessionId"
            element={
              <RequireAuth>
                <EcommerceCourse />
              </RequireAuth>
            }
          />

          <Route
            path="/dashboard"
            element={
              <RequireAuth>
                <LearnerDashboard />
              </RequireAuth>
            }
          />
          <Route
            path="/course/:courseSlug"
            element={
              <RequireAuth>
                <CoursePlayer />
              </RequireAuth>
            }
          />

          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <AdminOverview />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/courses"
            element={
              <RequireAdmin>
                <AdminCourses />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/learners"
            element={
              <RequireAdmin>
                <AdminLearners />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/learners/:userId"
            element={
              <RequireAdmin>
                <AdminLearnerDetail />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/submissions"
            element={
              <RequireAdmin>
                <AdminSubmissions />
              </RequireAdmin>
            }
          />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
