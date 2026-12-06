import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { GoogleOAuthProvider } from '@react-oauth/google';

// Context
import { AuthProvider } from './contexts/AuthContext';
import { LeaveGuardProvider } from './contexts/LeaveGuardContext';
import LegacyDashboardRedirect from './components/routing/LegacyDashboardRedirect';
import { ThemeProvider } from './contexts/ThemeContext';

// Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Appointments from './pages/Appointments';
import Customers from './pages/Customers';
import Leads from './pages/Leads';
import Notifications from './pages/Notifications';
import Settings from './pages/Settings';
import AppointmentTypes from './pages/AppointmentTypes';
import Account from './pages/Account';
import Portfolio from './pages/Portfolio';
import Products from './pages/Products';
import Blog from './pages/Blog';
import SiteEditor from './pages/SiteEditor';
import LightyPage from './pages/Lighty';
import AiToDesignRedirect from './components/routing/AiToDesignRedirect';

// Components
import Layout from './components/layout/Layout';
import ProtectedRoute from './components/auth/ProtectedRoute';
import AdminRoute from './components/auth/AdminRoute';
import AdminOverview from './pages/admin/AdminOverview';
import AdminUsers from './pages/admin/AdminUsers';
import AdminUserDetail from './pages/admin/AdminUserDetail';
import AdminAppointments from './pages/admin/AdminAppointments';
import AdminSubscriptions from './pages/admin/AdminSubscriptions';
import AdminCosts from './pages/admin/AdminCosts';
import AdminLogs from './pages/admin/AdminLogs';
import AdminReports from './pages/admin/AdminReports';
import AdminMessages from './pages/admin/AdminMessages';
import AdminCategories from './pages/admin/AdminCategories';
import ScheduleVacations from './pages/ScheduleVacations';
import VerifyEmail from './pages/VerifyEmail';
import Handoff from './pages/Handoff';
import Signup from './pages/Signup';
import Welcome from './pages/Welcome';
import Start from './pages/Start';
import Join from './pages/Join';
import StartDraftHandoff from './components/app/StartDraftHandoff';
import SystemBarsByRoute from './components/app/SystemBarsByRoute';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import AppUrlOpenListener from './components/routing/AppUrlOpenListener';
import LiveUpdateGate from './components/app/LiveUpdateGate';
import AppLockGate from './components/app/AppLockGate';
import AppLockOffer from './components/app/AppLockOffer';
import AppSplashDone from './components/app/AppSplashDone';
import PhonesAbroad from './components/app/PhonesAbroad';
import InstagramCallback from './pages/InstagramCallback';
import ErrorBoundaryWithLanguage from './components/ui/ErrorBoundary';

function App() {
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

  // LT-375: every framer-motion animation follows the device's "reduce
  // motion" setting (iOS Reduce Motion in the app, the OS setting on the web):
  // movement and scaling are dropped, fades stay. The CSS loops follow the
  // same setting in index.css.
  return (
    <MotionConfig reducedMotion="user">
    <GoogleOAuthProvider clientId={googleClientId}>
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>
            {/* Offset by the safe-area inset: pinned to the very top, the
                notch and Dynamic Island cover the toast on a real phone.
                The inset is 0 in a browser, so the web is unaffected. Above
                every layer, the confirm dialog's included (z 10050, LT-347):
                an error said while a dialog stays open must not sit behind it. */}
            <Toaster
              position="top-center"
              containerStyle={{ top: 'calc(env(safe-area-inset-top) + 0.75rem)', zIndex: 10100 }}
            />
            {/* Native deep links for every route, signed in or not (LT-315). */}
            <AppUrlOpenListener />
            {/* LT-608: the apps' over-the-air updates, and the store-update screen. */}
            <LiveUpdateGate />
            {/* LT-617: the apps' Face ID / fingerprint lock, and its one-time offer. */}
            <AppLockGate />
            <AppLockOffer />
            {/* LT-750: the apps' loading screen goes once the session check has answered. */}
            <AppSplashDone />
            {/* LT-754: a site built before the account goes to it, or is refused once. */}
            <StartDraftHandoff />
            {/* LT-754: the status bar's icon colour per page, where the app can set it. */}
            <SystemBarsByRoute />
            {/* LT-677: the countries a phone may be from, beyond Israel. */}
            <PhonesAbroad />
            <AnimatePresence mode="wait">
              <ErrorBoundaryWithLanguage>
                <Routes>
                  <Route path="/login" element={<Login />} />
                  <Route path="/handoff" element={<Handoff />} />
                  <Route path="/signup" element={<Signup />} />
                  {/* LT-753: the app's first screen for a device never signed in. */}
                  <Route path="/welcome" element={<Welcome />} />
                  {/* LT-754: a site before an account, in the apps: the wizard, then the account. */}
                  <Route path="/start" element={<Start />} />
                  <Route path="/join" element={<Join />} />
                  {/* LT-315: signed-out pages — the emailed link lands on the second. */}
                  <Route path="/forgot-password" element={<ForgotPassword />} />
                  <Route path="/reset-password/:token" element={<ResetPassword />} />
                  <Route path="/instagram-callback" element={<InstagramCallback />} />
                  <Route path="/verify" element={<VerifyEmail />} />
                  <Route path="/verify/:token" element={<VerifyEmail />} />
                  {/* LT-267: leaving a page with unsaved work asks first. */}
                  <Route path="/" element={<ProtectedRoute><LeaveGuardProvider><Layout /></LeaveGuardProvider></ProtectedRoute>}>
                    <Route index element={<Dashboard />} />
                    <Route path="appointments" element={<Appointments />} />
                    <Route path="customers" element={<Customers />} />
                    <Route path="leads" element={<Leads />} />
                    <Route path="notifications" element={<Notifications />} />
                    <Route path="schedule-vacations" element={<ScheduleVacations />} />
                    <Route path="settings" element={<Settings />} />
                    <Route path="appointment-types" element={<AppointmentTypes />} />
                    <Route path="account" element={<Account />} />
                    <Route path="portfolio" element={<Portfolio />} />
                    <Route path="products" element={<Products />} />
                    {/* LT-610: the blog (Pro; locked on other plans). */}
                    <Route path="blog" element={<Blog />} />
                    <Route path="design" element={<SiteEditor />} />
                    <Route path="lighty" element={<LightyPage />} />
                    <Route path="ai" element={<AiToDesignRedirect />} />
                    {/* Admin pages share the owner Layout — the sidebar simply
                        grows an admin section when the operator is logged in. */}
                    <Route path="admin" element={<AdminRoute><Outlet /></AdminRoute>}>
                      <Route index element={<AdminOverview />} />
                      <Route path="users" element={<AdminUsers />} />
                      <Route path="users/:id" element={<AdminUserDetail />} />
                      <Route path="appointments" element={<AdminAppointments />} />
                      <Route path="subscriptions" element={<AdminSubscriptions />} />
                      <Route path="costs" element={<AdminCosts />} />
                      <Route path="logs" element={<AdminLogs />} />
                      <Route path="reports" element={<AdminReports />} />
                      <Route path="messages" element={<AdminMessages />} />
                      <Route path="categories" element={<AdminCategories />} />
                    </Route>
                  </Route>
                  <Route path="/dashboard/*" element={<LegacyDashboardRedirect />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </ErrorBoundaryWithLanguage>
            </AnimatePresence>
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </GoogleOAuthProvider>
    </MotionConfig>
  );
}

export default App;