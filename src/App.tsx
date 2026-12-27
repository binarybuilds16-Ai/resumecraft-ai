import { CookieChoices, AdultAccess } from './components/PrivacyControls';
import { Policy } from './pages/Policies';
import React, { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { ScrollManager } from './components/motion/MotionPrimitives';
import { OfflineIndicator } from './components/PWAInstall';
import { SplashScreen } from './components/SplashScreen';
import { AppErrorBoundary, SkeletonBlock, ToastContainer } from './components/ui/Primitives';
import { PublicLayout } from './layouts/PublicLayout';
import { LandingPage } from './pages/LandingPage';
import { fetchPublicMetaConfig } from './services/platformClient';
import { useAuthStore } from './stores/useAuthStore';
import { applyThemeToDocument, useUiStore } from './stores/useUiStore';

// Route-level code splitting so initial load only fetches what the current view needs
const AppLayout = lazy(() =>
  import('./layouts/AppLayout').then((m) => ({ default: m.AppLayout }))
);
const AuthPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.AuthPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const BuilderPage = lazy(() =>
  import('./pages/BuilderPage').then((m) => ({ default: m.BuilderPage }))
);
const ResumeHealthPage = lazy(() =>
  import('./pages/ResumeHealthPage').then((m) => ({ default: m.ResumeHealthPage }))
);
const JobMatchPage = lazy(() =>
  import('./pages/JobMatchPage').then((m) => ({ default: m.JobMatchPage }))
);
const ImportPage = lazy(() =>
  import('./pages/ImportPage').then((m) => ({ default: m.ImportPage }))
);
const CreateResumePage = lazy(() =>
  import('./pages/CreateResumePage').then((m) => ({ default: m.CreateResumePage }))
);
const CareerInterviewPage = lazy(() =>
  import('./pages/CareerInterviewPage').then((m) => ({ default: m.CareerInterviewPage }))
);
const CareerToolsPage = lazy(() =>
  import('./pages/CareerToolsPage').then((m) => ({ default: m.CareerToolsPage }))
);
const GrowthPage = lazy(() =>
  import('./pages/GrowthPage').then((m) => ({ default: m.GrowthPage }))
);
const RoadmapInterviewPage = lazy(() =>
  import('./pages/RoadmapInterviewPage').then((m) => ({ default: m.RoadmapInterviewPage }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const ApplicationsPage = lazy(() =>
  import('./pages/ApplicationsPage').then((m) => ({ default: m.ApplicationsPage }))
);
const OfferNegotiationPage = lazy(() =>
  import('./pages/OfferNegotiationPage').then((m) => ({ default: m.OfferNegotiationPage }))
);
const PortfolioStudioPage = lazy(() =>
  import('./pages/PortfolioStudioPage').then((m) => ({ default: m.PortfolioStudioPage }))
);
const PublicPortfolioPage = lazy(() =>
  import('./pages/PublicPortfolioPage').then((m) => ({ default: m.PublicPortfolioPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const UpgradePage = lazy(() =>
  import('./pages/UpgradePage').then((m) => ({ default: m.UpgradePage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const PricingPage = lazy(() =>
  import('./pages/PublicPages').then((m) => ({ default: m.PricingPage }))
);
const TemplatesGalleryPage = lazy(() =>
  import('./pages/PublicPages').then((m) => ({ default: m.TemplatesGalleryPage }))
);
const ContactPage = lazy(() =>
  import('./pages/PublicPages').then((m) => ({ default: m.ContactPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/PublicPages').then((m) => ({ default: m.NotFoundPage }))
);

const RouteFallback: React.FC = () => (
  <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
    <div className="space-y-4">
      <SkeletonBlock className="h-8 w-56" />
      <SkeletonBlock className="h-4 w-96 max-w-full" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SkeletonBlock className="h-44 w-full rounded-[20px]" />
        <SkeletonBlock className="h-44 w-full rounded-[20px]" />
        <SkeletonBlock className="h-44 w-full rounded-[20px]" />
      </div>
    </div>
  </div>
);

const RequireWorkspace: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isGuest, authReady, emailUnverified } = useAuthStore();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-6">
        <div className="w-full max-w-md space-y-3">
          <SkeletonBlock className="h-8 w-1/2" />
          <SkeletonBlock className="h-40 w-full rounded-[20px]" />
        </div>
      </div>
    );
  }

  if (emailUnverified) {
    return <Navigate to="/login" replace />;
  }

  if (!user && !isGuest) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
};

export default function App() {
  const initAuth = useAuthStore((s) => s.initAuth);
  const theme = useUiStore((s) => s.theme);
  const [maintenanceBanner, setMaintenanceBanner] = useState<string | null>(null);

  useEffect(() => {
    const unsub = initAuth();
    void fetchPublicMetaConfig().then((meta) => {
      if (meta?.maintenance.enabled) {
        setMaintenanceBanner(meta.maintenance.message);
      }
    });
    return () => unsub();
  }, [initAuth]);

  useEffect(() => {
    applyThemeToDocument(theme);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (useUiStore.getState().theme === 'system') {
        applyThemeToDocument('system');
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

  return (
    <MotionConfig reducedMotion="user">
      <AppErrorBoundary>
        <BrowserRouter>
          {maintenanceBanner && (
            <div
              role="status"
              className="no-print border-b border-[var(--line)] bg-[var(--accent-soft)] px-4 py-2 text-center text-xs font-medium text-[var(--accent-ink)]"
            >
              {maintenanceBanner}
            </div>
          )}
          <ScrollManager />
          <CookieChoices />
          <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* Public Marketing & Legal Routes */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/create" element={<AdultAccess><CreateResumePage /></AdultAccess>} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/templates" element={<TemplatesGalleryPage />} />
              <Route path="/login" element={<AdultAccess><AuthPage mode="login" /></AdultAccess>} />
              <Route path="/signup" element={<AdultAccess><AuthPage mode="signup" /></AdultAccess>} />
              <Route path="/reset-password" element={<AuthPage mode="reset" />} />
              <Route path="/privacy" element={<Policy page="privacy" />} />
              <Route path="/terms" element={<Policy page="terms" />} />
              <Route path="/cookies" element={<Policy page="cookies" />} />
              <Route path="/refunds" element={<Policy page="refunds" />} />
              <Route path="/contact" element={<ContactPage />} />
            </Route>

            {/* Standalone Shareable Public Portfolio */}
            <Route path="/p/:slug" element={<PublicPortfolioPage />} />

            {/* Authenticated / Guest Workspace Routes */}
            <Route
              path="/app"
              element={
                <RequireWorkspace>
                  <AdultAccess><AppLayout /></AdultAccess>
                </RequireWorkspace>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="resumes/:id" element={<BuilderPage />} />
              <Route path="resumes/:id/health" element={<ResumeHealthPage />} />
              <Route path="resumes/:id/match" element={<JobMatchPage />} />
              <Route path="import" element={<ImportPage />} />
              <Route path="brain" element={<Navigate to="/app" replace />} />
              <Route path="interview" element={<CareerInterviewPage />} />
              <Route path="tools" element={<CareerToolsPage />} />
              <Route path="growth" element={<GrowthPage />} />
              <Route path="roadmap" element={<RoadmapInterviewPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="offers" element={<OfferNegotiationPage />} />
              <Route path="applications" element={<ApplicationsPage />} />
              <Route path="portfolio" element={<PortfolioStudioPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="upgrade" element={<UpgradePage />} />
              <Route path="admin" element={<AdminDashboardPage />} />
            </Route>

            {/* 404 */}
            <Route element={<PublicLayout />}>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
          <SplashScreen />
          <OfflineIndicator />
          <ToastContainer />
        </BrowserRouter>
      </AppErrorBoundary>
    </MotionConfig>
  );
}
