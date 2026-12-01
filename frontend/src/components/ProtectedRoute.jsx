import { Navigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ProtectedRoute = ({ allowedRoles, children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-700 mx-auto mb-3"></div>
          <p className="text-gray-600 text-sm">Memverifikasi sesi akses...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="max-w-lg mx-auto mt-16 bg-white p-8 rounded-xl shadow border border-red-200 text-center">
        <div className="text-4xl mb-3">⛔</div>
        <h2 className="text-xl font-bold text-gray-800 mb-2">Akses Ditolak (403)</h2>
        <p className="text-sm text-gray-600 mb-6">
          Peran akun Anda (<span className="font-semibold">{user.role}</span>) tidak memiliki izin untuk membuka halaman ini.
        </p>
        <Link to="/" className="inline-block bg-blue-700 hover:bg-blue-800 text-white px-5 py-2.5 rounded-lg text-sm font-semibold">
          Kembali ke Dashboard
        </Link>
      </div>
    );
  }

  return children;
};

export default ProtectedRoute;
