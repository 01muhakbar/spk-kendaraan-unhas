import { BrowserRouter as Router, Routes, Route, Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { fetchLogo, fetchKop, resolveLogoUrl } from './settings';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import MasterDashboard from './pages/MasterDashboard';
import CreateSPK from './pages/CreateSPK';
import PrintSPK from './pages/PrintSPK';
import EditSPK from './pages/EditSPK';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';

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
  const [appTitle, setAppTitle] = useState('SPK Kendaraan UNHAS');

  useEffect(() => {
    if (window.location.hash && window.location.hash.startsWith('#/')) {
      const targetPath = window.location.hash.slice(1) || '/';
      navigate(targetPath, { replace: true });
    }
  }, [location.pathname, location.search, location.hash, navigate]);

  useEffect(() => {
    const controller = new AbortController();
    const fetchSettings = async () => {
      const options = { signal: controller.signal };
      const [logo, kop] = await Promise.allSettled([fetchLogo(options), fetchKop(options)]);
      if (controller.signal.aborted) return;
      if (logo.status === 'fulfilled') setLogoUrl(resolveLogoUrl(logo.value.logo_url));
      if (kop.status === 'fulfilled') setAppTitle(kop.value.APP_TITLE || 'SPK Kendaraan UNHAS');
      for (const result of [logo, kop]) {
        if (result.status === 'rejected') console.error('Gagal memuat pengaturan aplikasi:', result.reason);
      }
    };
    fetchSettings();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const resolvedTitle = (appTitle || '').trim() || 'SPK Kendaraan UNHAS';
    document.title = resolvedTitle;
  }, [appTitle]);

  useEffect(() => {
    if (!logoUrl) return;
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = logoUrl;
  }, [logoUrl]);

  const handleSettingsSaved = (settings) => {
    if (Object.hasOwn(settings, 'logo_url')) setLogoUrl(resolveLogoUrl(settings.logo_url));
    if (Object.hasOwn(settings, 'APP_TITLE')) setAppTitle(settings.APP_TITLE || 'SPK Kendaraan UNHAS');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-100">
      <nav className="bg-blue-800 text-white px-3 py-3 sm:p-4 shadow-md print:hidden">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {logoUrl && (
              <div className="bg-white p-1 rounded-md shadow-sm flex items-center justify-center shrink-0">
                <img src={logoUrl} alt="Logo" className="h-7 w-7 sm:h-8 sm:w-8 object-contain" />
              </div>
            )}
            <Link to="/" className="text-base sm:text-xl font-bold tracking-wide leading-snug text-left truncate-none">
              {appTitle}
            </Link>
          </div>

          {user ? (
            <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 w-full sm:w-auto pt-2 border-t border-blue-700/60 sm:pt-0 sm:border-t-0">
              <Link to="/" className="hover:text-blue-200 transition-colors text-sm font-medium hidden sm:inline">
                Dashboard
              </Link>
              <div className="flex items-center gap-2 bg-blue-900/60 px-2.5 sm:px-3 py-1.5 rounded-lg border border-blue-700 min-w-0 flex-1 sm:flex-initial justify-between sm:justify-start">
                <span className="text-xs sm:text-sm font-semibold truncate max-w-[175px] sm:max-w-[180px]" title={`${user.nama_lengkap} (${user.email})`}>
                  {user.nama_lengkap}
                </span>
                <span className={`text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${ROLE_BADGE_STYLES[user.role] || 'bg-gray-200 text-gray-800'}`}>
                  {user.role}
                </span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="bg-white/10 hover:bg-white/20 active:bg-white/25 text-white px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors border border-white/20 shrink-0"
              >
                Keluar
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-end gap-2 sm:gap-3 text-sm font-semibold pt-1 sm:pt-0">
              <Link to="/login" className="hover:text-blue-200 transition-colors px-3 py-1.5">
                Masuk
              </Link>
              <Link to="/register" className="bg-white text-blue-800 px-4 py-1.5 rounded-lg hover:bg-gray-100 transition-colors shadow-sm">
                Daftar Sopir
              </Link>
            </div>
          )}
        </div>
      </nav>

      <main className="flex-1 w-full print:p-0 print:m-0">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'VENDOR', 'CLIENT']}>
                <MasterDashboard onSettingsSaved={handleSettingsSaved} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/create-spk"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'CLIENT']}>
                <CreateSPK />
              </ProtectedRoute>
            }
          />
          <Route
            path="/edit-spk/:id"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'CLIENT']}>
                <EditSPK />
              </ProtectedRoute>
            }
          />
          <Route
            path="/print/:id"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'VENDOR', 'CLIENT']}>
                <PrintSPK />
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
