import { BrowserRouter as Router, Routes, Route, Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useState, useEffect, useCallback } from 'react';
import { fetchLogo, fetchKop, resolveLogoUrl } from './settings';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import MasterDashboard from './pages/MasterDashboard';
import CreateSPK from './pages/CreateSPK';
import PrintSPK from './pages/PrintSPK';
import EditSPK from './pages/EditSPK';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';

const DEFAULT_APP_TITLE = 'SPK Kendaraan UNHAS';

const ROLE_BADGE_STYLES = {
  ADMIN: 'bg-amber-300 text-amber-950',
  VENDOR: 'bg-emerald-300 text-emerald-950',
  CLIENT: 'bg-sky-200 text-sky-950'
};

const AppShell = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [logoUrl, setLogoUrl] = useState(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const [appTitle, setAppTitle] = useState(DEFAULT_APP_TITLE);

  useEffect(() => {
    if (window.location.hash && window.location.hash.startsWith('#/')) {
      const targetPath = window.location.hash.slice(1) || '/';
      navigate(targetPath, { replace: true });
    }
  }, [location.pathname, location.search, location.hash, navigate]);

  const applySettingsUpdate = useCallback((settings) => {
    if (!settings || typeof settings !== 'object') return;
    if (Object.hasOwn(settings, 'logo_url')) {
      setLogoUrl(resolveLogoUrl(settings.logo_url));
      setLogoFailed(false);
    }
    if (Object.hasOwn(settings, 'APP_TITLE')) {
      const nextTitle = typeof settings.APP_TITLE === 'string' ? settings.APP_TITLE.trim() : '';
      setAppTitle(nextTitle || DEFAULT_APP_TITLE);
    }
  }, []);

  const syncSettings = useCallback(async (signal) => {
    const options = signal ? { signal } : undefined;
    const [logo, kop] = await Promise.allSettled([fetchLogo(options), fetchKop(options)]);
    if (signal?.aborted) return;
    if (logo.status === 'fulfilled') {
      setLogoUrl(resolveLogoUrl(logo.value.logo_url));
      setLogoFailed(false);
    }
    if (kop.status === 'fulfilled') {
      const nextTitle = typeof kop.value.APP_TITLE === 'string' ? kop.value.APP_TITLE.trim() : '';
      setAppTitle(nextTitle || DEFAULT_APP_TITLE);
    }
    for (const result of [logo, kop]) {
      if (result.status === 'rejected' && result.reason?.name !== 'CanceledError') {
        console.error('Gagal memuat pengaturan aplikasi:', result.reason);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const loadInitialSettings = async () => {
      await syncSettings(controller.signal);
    };
    loadInitialSettings();
    return () => controller.abort();
  }, [syncSettings]);

  // Sinkronisasi perubahan logo & judul aplikasi saat kembali ke tab (hindari membuka SSE permanen global agar slot koneksi browser tetap lega)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncSettings();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [syncSettings]);

  useEffect(() => {
    const resolvedTitle = (appTitle || '').trim() || DEFAULT_APP_TITLE;
    document.title = resolvedTitle;
  }, [appTitle]);

  useEffect(() => {
    if (!logoUrl || logoFailed) return;
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = logoUrl;
  }, [logoUrl, logoFailed]);

  const handleSettingsSaved = (settings) => {
    applySettingsUpdate(settings);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const effectiveLogoUrl = logoFailed ? null : logoUrl;
  const brandTarget = user ? '/' : '/login';
  const isLoginPage = location.pathname === '/login';
  const isRegisterPage = location.pathname === '/register';
  const isAdminDashboard = location.pathname === '/' && user?.role === 'ADMIN';
  const isAdminCreateSpk = location.pathname === '/create-spk' && user?.role === 'ADMIN';
  const isAdminEditSpk = location.pathname.startsWith('/edit-spk/') && user?.role === 'ADMIN';
  const isAdminPrintSpk = location.pathname.startsWith('/print/') && user?.role === 'ADMIN';
  const hideTopNav = isLoginPage || isRegisterPage || isAdminDashboard || isAdminCreateSpk || isAdminEditSpk || isAdminPrintSpk;

  return (
    <div
      className={`min-h-dvh flex flex-col ${
        isLoginPage
          ? 'bg-white lg:bg-[#eef2f9]'
          : isRegisterPage
            ? 'bg-[#091c49] lg:bg-[#eef2f9]'
            : isAdminDashboard || isAdminCreateSpk || isAdminEditSpk || isAdminPrintSpk
              ? 'bg-[#f1f5fb]'
              : 'bg-gray-100'
      }`}
    >
      {!hideTopNav && (
        <nav aria-label="Navigasi utama" className="bg-blue-800 text-white px-3 py-3 sm:p-4 shadow-md print:hidden">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2.5 sm:gap-4">
            <Link
              to={brandTarget}
              className="flex items-center gap-2.5 sm:gap-3 min-w-0 hover:opacity-95 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded-md"
            >
              {effectiveLogoUrl && (
                <div className="bg-white p-1 rounded-md shadow-sm flex items-center justify-center shrink-0">
                  <img
                    src={effectiveLogoUrl}
                    alt={`Logo ${appTitle}`}
                    className="h-7 w-7 sm:h-8 sm:w-8 object-contain"
                    onError={() => setLogoFailed(true)}
                  />
                </div>
              )}
              <span className="text-base sm:text-xl font-bold tracking-wide leading-snug text-left">
                {appTitle}
              </span>
            </Link>

            {user ? (
              <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 w-full sm:w-auto pt-2 border-t border-blue-700/60 sm:pt-0 sm:border-t-0">
                <Link
                  to="/"
                  aria-current={location.pathname === '/' ? 'page' : undefined}
                  className={`transition-colors text-sm font-semibold hidden sm:inline-block px-3 py-1.5 rounded-lg ${
                    location.pathname === '/'
                      ? 'bg-white/15 text-white'
                      : 'text-blue-100 hover:text-white hover:bg-white/10'
                  }`}
                >
                  Dashboard
                </Link>
                <div className="flex items-center gap-2 bg-blue-900/60 px-2.5 sm:px-3 py-1.5 rounded-lg border border-blue-700 min-w-0 flex-1 sm:flex-initial justify-between sm:justify-start">
                  <span className="text-xs sm:text-sm font-semibold truncate max-w-[175px] sm:max-w-[230px]" title={`${user.nama_lengkap} (${user.email})`}>
                    {user.nama_lengkap}
                  </span>
                  <span className={`text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${ROLE_BADGE_STYLES[user.role] || 'bg-gray-200 text-gray-800'}`}>
                    {user.role}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="cursor-pointer bg-white/10 hover:bg-white/20 active:bg-white/25 text-white px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors border border-white/20 shrink-0"
                >
                  Keluar
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2 sm:gap-3 text-sm font-semibold pt-2 border-t border-blue-700/60 sm:pt-0 sm:border-t-0">
                <Link
                  to="/login"
                  aria-current={isLoginPage ? 'page' : undefined}
                  className={`px-3.5 py-1.5 rounded-lg transition-colors ${
                    isLoginPage
                      ? 'bg-white text-blue-800 shadow-sm'
                      : 'text-white border border-white/35 hover:bg-white/15'
                  }`}
                >
                  Masuk
                </Link>
                <Link
                  to="/register"
                  aria-current={isRegisterPage ? 'page' : undefined}
                  className={`px-3.5 py-1.5 rounded-lg transition-colors ${
                    isRegisterPage
                      ? 'bg-white text-blue-800 shadow-sm'
                      : 'text-white border border-white/35 hover:bg-white/15'
                  }`}
                >
                  Daftar Sopir
                </Link>
              </div>
            )}
          </div>
        </nav>
      )}

      <main className="flex-1 w-full print:p-0 print:m-0">
        <Routes>
          <Route path="/login" element={<LoginPage appTitle={appTitle} logoUrl={effectiveLogoUrl} />} />
          <Route path="/register" element={<RegisterPage appTitle={appTitle} logoUrl={effectiveLogoUrl} />} />
          <Route
            path="/"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'VENDOR', 'CLIENT']}>
                <MasterDashboard
                  onSettingsSaved={handleSettingsSaved}
                  appTitle={appTitle}
                  logoUrl={effectiveLogoUrl}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/create-spk"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'CLIENT']}>
                <CreateSPK appTitle={appTitle} logoUrl={effectiveLogoUrl} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/edit-spk/:id"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'CLIENT']}>
                <EditSPK appTitle={appTitle} logoUrl={effectiveLogoUrl} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/print/:id"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'VENDOR', 'CLIENT']}>
                <PrintSPK appTitle={appTitle} headerLogoUrl={effectiveLogoUrl} />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <AppShell />
      </Router>
    </AuthProvider>
  );
}

export default App;
