import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { MarketingLayout } from './components/marketing/MarketingLayout';
import { AppShell } from './components/app/AppShell';
import { Spinner, Toaster } from './components/ui/Feedback';
import { sessionStore, useSession } from './store/sessionStore';
import HomePage from './pages/marketing/HomePage';
import ProductPage from './pages/marketing/ProductPage';
import PricingPage from './pages/marketing/PricingPage';
import PilotPage from './pages/marketing/PilotPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import NotFoundPage from './pages/NotFoundPage';
import type { Role } from './domain/types';
import { RoleGate } from './components/app/RoleGate';

const DashboardPage = lazy(() => import('./pages/app/DashboardPage'));
const ProjectsPage = lazy(() => import('./pages/app/ProjectsPage'));
const ProjectOverviewPage = lazy(() => import('./pages/app/ProjectOverviewPage'));
const ReviewPage = lazy(() => import('./pages/app/ReviewPage'));
const DecisionRegisterPage = lazy(() => import('./pages/app/DecisionRegisterPage'));
const DecisionDetailPage = lazy(() => import('./pages/app/DecisionDetailPage'));
const NewDecisionPage = lazy(() => import('./pages/app/NewDecisionPage'));
const ApprovalInboxPage = lazy(() => import('./pages/app/ApprovalInboxPage'));
const ReceiptsPage = lazy(() => import('./pages/app/ReceiptsPage'));
const ReceiptDetailPage = lazy(() => import('./pages/app/ReceiptDetailPage'));
const RevisionsPage = lazy(() => import('./pages/app/RevisionsPage'));
const ReadinessPage = lazy(() => import('./pages/app/ReadinessPage'));
const AlertsPage = lazy(() => import('./pages/app/AlertsPage'));
const ProcurementPage = lazy(() => import('./pages/app/ProcurementPage'));
const ActivityPage = lazy(() => import('./pages/app/ActivityPage'));
const AccountPage = lazy(() => import('./pages/app/AccountPage'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const user = useSession((s) => s.user);
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

function Page({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  return (
    <Suspense fallback={<Spinner className="py-24" label="Loading" />}>
      {roles ? <RoleGate roles={roles}>{children}</RoleGate> : children}
    </Suspense>
  );
}

export default function App() {
  useEffect(() => {
    void sessionStore.getState().restore();
  }, []);

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<MarketingLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/product" element={<ProductPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/pilot" element={<PilotPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>

        <Route
          path="/app"
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route index element={<Page><DashboardPage /></Page>} />
          <Route path="projects" element={<Page><ProjectsPage /></Page>} />
          <Route path="projects/:projectId" element={<Page><ProjectOverviewPage /></Page>} />
          <Route path="projects/:projectId/review" element={<Page roles={['designer', 'client']}><ReviewPage /></Page>} />
          <Route path="projects/:projectId/revisions" element={<Page><RevisionsPage /></Page>} />
          <Route path="projects/:projectId/readiness" element={<Page roles={['designer', 'client']}><ReadinessPage /></Page>} />
          <Route path="decisions" element={<Page><DecisionRegisterPage /></Page>} />
          <Route path="decisions/new" element={<Page roles={['designer']}><NewDecisionPage /></Page>} />
          <Route path="decisions/:decisionId" element={<Page><DecisionDetailPage /></Page>} />
          <Route path="approvals" element={<Page roles={['client']}><ApprovalInboxPage /></Page>} />
          <Route path="receipts" element={<Page><ReceiptsPage /></Page>} />
          <Route path="receipts/:receiptId" element={<Page><ReceiptDetailPage /></Page>} />
          <Route path="alerts" element={<Page><AlertsPage /></Page>} />
          <Route path="procurement" element={<Page roles={['contractor']}><ProcurementPage /></Page>} />
          <Route path="activity" element={<Page><ActivityPage /></Page>} />
          <Route path="account" element={<Page><AccountPage /></Page>} />
          <Route path="*" element={<NotFoundPage inApp />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <Toaster />
    </>
  );
}
