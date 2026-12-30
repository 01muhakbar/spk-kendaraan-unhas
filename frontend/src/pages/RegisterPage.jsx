import { useState, useRef } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const INITIAL_FORM = {
  nama_lengkap: '',
  email: '',
  no_hp: '',
  nip_nik: '',
  nomor_polisi: '',
  password: '',
  confirmPassword: ''
};

const ONBOARDING_STEPS = [
  {
    num: '01',
    title: 'Isi formulir',
    desc: 'Lengkapi data pengemudi dan kendaraan.'
  },
  {
    num: '02',
    title: 'Tunggu verifikasi',
    desc: 'Administrator Rektorat meninjau pendaftaran.'
  },
  {
    num: '03',
    title: 'Masuk setelah disetujui',
    desc: 'Gunakan akun aktif untuk mengajukan perbaikan.'
  }
];

const isValidPhoneInput = (value) => {
  const cleaned = String(value || '').trim().replace(/\s+/g, ' ');
  if (!/^[+]?[0-9\s\-()]+$/.test(cleaned)) return false;
  const digits = cleaned.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
};

const UserIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[18px] h-[18px]"
    aria-hidden="true"
  >
    <circle cx="12" cy="8.25" r="3.75" />
    <path d="M5 19.25c.75-3.4 3.55-5.25 7-5.25s6.25 1.85 7 5.25" />
  </svg>
);

const IdCardIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[18px] h-[18px]"
    aria-hidden="true"
  >
    <rect x="2.75" y="5" width="18.5" height="14" rx="2.25" />
    <circle cx="8.5" cy="10.75" r="1.75" />
    <path d="M6 15.75c.45-1.35 1.45-2 2.5-2s2.05.65 2.5 2" />
    <path d="M14 10h4.25M14 13.75h3.25" />
  </svg>
);

const MailIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[18px] h-[18px]"
    aria-hidden="true"
  >
    <rect x="2.75" y="4.75" width="18.5" height="14.5" rx="2.25" />
    <path d="m3.5 6.5 8.5 6 8.5-6" />
  </svg>
);

const PhoneIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[18px] h-[18px]"
    aria-hidden="true"
  >
    <rect x="6.5" y="2.75" width="11" height="18.5" rx="2.25" />
    <line x1="10.5" y1="17.75" x2="13.5" y2="17.75" />
  </svg>
);

const CarIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[18px] h-[18px]"
    aria-hidden="true"
  >
    <path d="M5 11.5 6.7 7c.35-.9 1.2-1.5 2.15-1.5h6.3c.95 0 1.8.6 2.15 1.5l1.7 4.5" />
    <rect x="3.5" y="11.5" width="17" height="5.5" rx="1.75" />
    <path d="M6.5 17v1.75M17.5 17v1.75" />
    <circle cx="7.25" cy="14.25" r="0.85" fill="currentColor" stroke="none" />
    <circle cx="16.75" cy="14.25" r="0.85" fill="currentColor" stroke="none" />
  </svg>
);

const LockIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[18px] h-[18px]"
    aria-hidden="true"
  >
    <rect x="4.5" y="10.5" width="15" height="10" rx="2.25" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    <circle cx="12" cy="15.5" r="1" fill="currentColor" stroke="none" />
  </svg>
);

const EyeIcon = ({ open }) => (
  open ? (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-[19px] h-[19px]"
      aria-hidden="true"
    >
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  ) : (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-[19px] h-[19px]"
      aria-hidden="true"
    >
      <path d="M1.5 12s4-7.5 10.5-7.5S22.5 12 22.5 12s-4 7.5-10.5 7.5S1.5 12 1.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
);

const ClockIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[18px] h-[18px] shrink-0 text-[#2451b8]"
    aria-hidden="true"
  >
    <circle cx="10" cy="10" r="7.5" />
    <path d="M10 6v4.25l2.75 1.5" />
  </svg>
);

const InfoCircleIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-[18px] h-[18px] shrink-0 text-[#2451b8]"
    aria-hidden="true"
  >
    <circle cx="10" cy="10" r="7.5" />
    <path d="M10 9.25v4.25" />
    <circle cx="10" cy="6.6" r="0.85" fill="currentColor" stroke="none" />
  </svg>
);

const ArrowRightIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-4 h-4"
    aria-hidden="true"
  >
    <path d="M4.25 10h11.5" />
    <path d="m11 5.25 4.75 4.75L11 14.75" />
  </svg>
);

const CheckCircleIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-10 h-10 text-emerald-600"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const CrestFallbackIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 40 40"
    fill="none"
    className="w-7 h-7"
    aria-hidden="true"
  >
    <path
      d="M20 4 33 9v10.5c0 8.2-5.4 13.7-13 16.5-7.6-2.8-13-8.3-13-16.5V9L20 4Z"
      fill="#16357a"
      fillOpacity="0.1"
      stroke="#16357a"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M20 10.5v16M13.5 17.5h13"
      stroke="#c81e1e"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <circle cx="20" cy="17.5" r="3" fill="#eab308" />
  </svg>
);

const CompactVehicleBlueprint = () => (
  <div
    className="relative w-full overflow-hidden rounded-[16px] border border-white/12 bg-[#081a44]/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
    aria-hidden="true"
  >
    <svg
      viewBox="0 0 340 162"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="block w-full h-auto"
    >
      <defs>
        <pattern
          id="reg-blueprint-grid"
          width="34"
          height="32.4"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 34 0 L 0 0 0 32.4"
            fill="none"
            stroke="#9cc2ff"
            strokeOpacity="0.09"
            strokeWidth="1"
          />
        </pattern>
        <radialGradient id="reg-blueprint-glow" cx="50%" cy="54%" r="50%">
          <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.22" />
          <stop offset="65%" stopColor="#1e40af" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#081a44" stopOpacity="0" />
        </radialGradient>
        <filter id="reg-headlight-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <rect width="340" height="162" fill="url(#reg-blueprint-grid)" />
      <rect width="340" height="162" fill="url(#reg-blueprint-glow)" />

      {/* Concentric technical rings */}
      <circle cx="170" cy="84" r="68" stroke="#9cc2ff" strokeOpacity="0.11" strokeWidth="1" />
      <circle
        cx="170"
        cy="84"
        r="52"
        stroke="#9cc2ff"
        strokeOpacity="0.16"
        strokeWidth="1"
        strokeDasharray="3 4"
      />

      {/* Corner registration brackets */}
      <g stroke="#9dc0ff" strokeOpacity="0.4" strokeWidth="1.2" strokeLinecap="round">
        <path d="M 16 26 L 16 16 L 26 16" />
        <path d="M 314 16 L 324 16 L 324 26" />
        <path d="M 16 136 L 16 146 L 26 146" />
        <path d="M 314 146 L 324 146 L 324 136" />
      </g>

      {/* Vehicle front blueprint illustration */}
      <g
        stroke="#d6e8ff"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line
          x1="108"
          y1="130"
          x2="232"
          y2="130"
          stroke="#9cc2ff"
          strokeOpacity="0.22"
          strokeWidth="1.15"
        />

        {/* Tires */}
        <path
          d="M 121 118 v 8 c 0 2.2 1.8 4 4 4 h 9.5 c 2.2 0 4 -1.8 4 -4 v -8"
          fill="#0b1f4d"
          fillOpacity="0.85"
        />
        <path
          d="M 201.5 118 v 8 c 0 2.2 1.8 4 4 4 h 9.5 c 2.2 0 4 -1.8 4 -4 v -8"
          fill="#0b1f4d"
          fillOpacity="0.85"
        />

        {/* Side mirrors */}
        <path d="M 118 76 l -7 -1.8 c -1.8 -0.4 -3.1 0.7 -2.8 2.4 l 0.5 2.6 c 0.25 1.2 1.3 2.1 2.6 2.1 h 4.4" />
        <path d="M 222 76 l 7 -1.8 c 1.8 -0.4 3.1 0.7 2.8 2.4 l -0.5 2.6 c -0.25 1.2 -1.3 2.1 -2.6 2.1 h -4.4" />

        {/* Roof & cabin */}
        <path
          d="M 118 77 L 128.5 52 c 2.6 -6 8.2 -9.8 15 -10.5 c 17.5 -1.8 35.5 -1.8 53 0 c 6.8 0.7 12.4 4.5 15 10.5 L 222 77"
          fill="#102961"
          fillOpacity="0.38"
        />

        {/* Windshield */}
        <path
          d="M 128 72.5 l 7.5 -17 c 1.8 -3.6 5.3 -6 9.5 -6.4 c 16.5 -1.5 33.5 -1.5 50 0 c 4.2 0.4 7.7 2.8 9.5 6.4 l 7.5 17"
          stroke="#9cc2ff"
          strokeOpacity="0.5"
          strokeWidth="1.2"
        />

        {/* Main car body */}
        <path
          d="M 118 77 c -5.6 2.8 -9 8.4 -9 15 v 18.5 c 0 5.2 4.1 9 9.2 9 h 103.6 c 5.1 0 9.2 -3.8 9.2 -9 V 92 c 0 -6.6 -3.4 -12.2 -9 -15 c -33 -6.2 -71 -6.2 -104 0 Z"
          fill="#0c2252"
          fillOpacity="0.72"
        />

        {/* Hood accent */}
        <path
          d="M 137 78.5 c 21 -1.8 45 -1.8 66 0"
          stroke="#9cc2ff"
          strokeOpacity="0.45"
          strokeWidth="1.15"
        />
        <line
          x1="164.5"
          y1="86.5"
          x2="175.5"
          y2="86.5"
          stroke="#b9d6ff"
          strokeOpacity="0.65"
          strokeWidth="1.3"
        />

        {/* Glowing headlights */}
        <path
          d="M 117.5 92.5 c 6.5 -0.7 14 0.5 19 3.5 c 1.2 0.75 1 2.6 -0.35 3.1 c -5 1.7 -12.2 1.7 -18.2 0.25 c -2 -0.5 -3 -2.2 -2.75 -4.2 c 0.2 -1.45 1.1 -2.45 2.3 -2.65 Z"
          fill="#a7f3d0"
          stroke="#d1fae5"
          strokeWidth="1.1"
          filter="url(#reg-headlight-glow)"
        />
        <path
          d="M 222.5 92.5 c -6.5 -0.7 -14 0.5 -19 3.5 c -1.2 0.75 -1 2.6 0.35 3.1 c 5 1.7 12.2 1.7 18.2 0.25 c 2 -0.5 3 -2.2 2.75 -4.2 c -0.2 -1.45 -1.1 -2.45 -2.3 -2.65 Z"
          fill="#a7f3d0"
          stroke="#d1fae5"
          strokeWidth="1.1"
          filter="url(#reg-headlight-glow)"
        />

        {/* Bumper & central plate */}
        <path d="M 111.5 107 h 117" stroke="#b9d6ff" strokeOpacity="0.55" strokeWidth="1.25" />
        <rect
          x="149.5"
          y="107"
          width="41"
          height="9"
          rx="2.5"
          fill="#102a63"
          fillOpacity="0.9"
          stroke="#cce2ff"
          strokeWidth="1.3"
        />
      </g>
    </svg>
  </div>
);

const SectionHeader = ({ number, title }) => (
  <div className="flex items-center gap-2.5 mb-4">
    <span
      className="inline-flex items-center justify-center w-6 h-6 rounded-[7px] bg-[#e8f0fe] text-[#2451b8] text-[11px] font-bold tracking-tight shrink-0"
      aria-hidden="true"
    >
      {number}
    </span>
    <h2 className="text-[15px] font-bold text-[#0f1d38] tracking-[-0.01em]">{title}</h2>
  </div>
);

const RegisterPage = ({ appTitle = 'SPK Kendaraan UNHAS', logoUrl = null }) => {
  const { user, loading, register } = useAuth();
  const topRef = useRef(null);
  const submitLockRef = useRef(false);

  const [form, setForm] = useState(INITIAL_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [failedLogoUrl, setFailedLogoUrl] = useState(null);
  const [error, setError] = useState('');
  const [registeredSummary, setRegisteredSummary] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-white lg:bg-[#eef2f9] px-4 py-10">
        <div className="text-center" role="status" aria-live="polite">
          <div className="animate-spin motion-reduce:animate-none rounded-full h-9 w-9 border-2 border-[#c7d7f5] border-t-[#2451b8] mx-auto mb-3"></div>
          <p className="text-[#52627a] text-sm font-medium">Memeriksa sesi akses...</p>
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    setError('');

    const formData = new FormData(e.currentTarget);
    const nama = String(formData.get('nama_lengkap') ?? form.nama_lengkap).trim();
    const email = String(formData.get('email') ?? form.email).trim();
    const noHp = String(formData.get('no_hp') ?? form.no_hp).trim().replace(/\s+/g, ' ');
    const nipNik = String(formData.get('nip_nik') ?? form.nip_nik).trim();
    const nomorPolisi = String(formData.get('nomor_polisi') ?? form.nomor_polisi).trim().replace(/\s+/g, ' ').toUpperCase();
    const password = String(formData.get('password') ?? form.password);
    const confirmPassword = String(formData.get('confirmPassword') ?? form.confirmPassword);

    if (nama.length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (!isValidPhoneInput(noHp)) {
      setError('Format No. WhatsApp / HP tidak valid. Gunakan angka 8–15 digit (contoh: 0812xxxxxxxx atau +62812xxxxxxxx).');
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (nipNik && nipNik.length < 5) {
      setError('NIP / NIK minimal 5 karakter jika diisi, atau kosongkan bila tidak ada.');
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (nomorPolisi.replace(/\s+/g, '').length < 3) {
      setError('No. Polisi kendaraan minimal 3 karakter (contoh: DD 1234 AH).');
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (password.length < 8) {
      setError('Kata sandi minimal 8 karakter.');
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const res = await register({
        nama_lengkap: nama,
        email,
        no_hp: noHp,
        nip_nik: nipNik || null,
        nomor_polisi: nomorPolisi,
        password
      });
      setRegisteredSummary({
        message: res.message || 'Pendaftaran berhasil. Akun Anda sedang menunggu verifikasi Admin.',
        nama_lengkap: res.user?.nama_lengkap || nama,
        email: res.user?.email || email.toLowerCase(),
        no_hp: res.user?.no_hp || noHp,
        nomor_polisi: res.user?.nomor_polisi_daftar || nomorPolisi,
        vehicle_matched: Boolean(res.vehicle_matched)
      });
      setForm(INITIAL_FORM);
      setShowPassword(false);
      setShowConfirmPassword(false);
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        'Pendaftaran gagal. Silakan periksa kembali data Anda.';
      setError(msg);
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const showCardLogo = Boolean(logoUrl) && failedLogoUrl !== logoUrl;
  const resolvedAppLabel = (appTitle || '').trim() || 'Universitas Hasanuddin';
  const passwordHasEdgeSpaces = Boolean(form.password) && form.password !== form.password.trim();
  const passwordLongEnough = form.password.length >= 8;
  const confirmEntered = form.confirmPassword.length > 0;
  const passwordsMatch = confirmEntered && form.password === form.confirmPassword;

  const inputBaseClass =
    'w-full min-h-[48px] pl-11 pr-4 py-2.5 bg-[#f7f9fc] hover:bg-[#f2f6fb] focus:bg-white border border-[#cbd5e3] rounded-xl text-[16px] sm:text-[14.5px] text-[#0f1d38] placeholder:text-[#8694ab] transition-colors focus:outline-none focus:border-[#2451b8] focus:ring-[3px] focus:ring-[#2451b8]/15 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#2451b8] disabled:bg-[#f1f5f9] disabled:text-[#64748b]';

  const labelClass = 'block text-[13.5px] font-semibold text-[#182640] mb-1.5';

  return (
    <div
      ref={topRef}
      className="min-h-dvh w-full bg-[#091c49] lg:bg-[#eef2f9] flex flex-col lg:items-center lg:justify-center lg:px-8 lg:py-10"
    >
      {/* Header Navy Mobile */}
      <header
        className="lg:hidden relative overflow-hidden px-5 pt-5 pb-9 text-white shrink-0"
        style={{
          background:
            'linear-gradient(135deg, #07163b 0%, #0f2861 55%, #193d8c 100%)'
        }}
      >
        {/* Ornamen radar halus di kanan atas */}
        <svg
          viewBox="0 0 180 120"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 h-full w-44 opacity-90"
        >
          <circle cx="145" cy="36" r="68" stroke="#9cc2ff" strokeOpacity="0.14" strokeWidth="1" />
          <circle
            cx="145"
            cy="36"
            r="48"
            stroke="#9cc2ff"
            strokeOpacity="0.18"
            strokeWidth="1"
            strokeDasharray="3 4"
          />
          <circle cx="145" cy="36" r="28" stroke="#9cc2ff" strokeOpacity="0.14" strokeWidth="1" />
          <circle cx="132" cy="84" r="3" fill="#86efac" fillOpacity="0.85" />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[11px] bg-white shadow-sm flex items-center justify-center p-1.5 shrink-0">
              {showCardLogo ? (
                <img
                  src={logoUrl}
                  alt={`Logo ${resolvedAppLabel}`}
                  className="w-full h-full object-contain"
                  onError={() => setFailedLogoUrl(logoUrl)}
                />
              ) : (
                <CrestFallbackIcon />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[15.5px] font-bold text-white leading-tight tracking-[-0.01em] truncate">
                Kendaraan Dinas
              </p>
              <p className="text-[12px] text-[#a7bce6] leading-tight mt-0.5 truncate">
                Universitas Hasanuddin
              </p>
            </div>
          </div>

          <Link
            to="/login"
            className="shrink-0 inline-flex items-center justify-center min-h-[38px] px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 active:bg-white/25 border border-white/25 text-white text-[13.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Masuk
          </Link>
        </div>
      </header>

      {/* Kartu Utama — Lembar Putih Mobile & Split-Screen Desktop */}
      <div className="relative z-10 -mt-4 lg:mt-0 flex-1 lg:flex-none w-full lg:max-w-[1080px] bg-white rounded-t-[24px] lg:rounded-[26px] lg:shadow-[0_24px_60px_-18px_rgba(11,29,74,0.16),0_6px_20px_-6px_rgba(11,29,74,0.08)] lg:border lg:border-[#dde5f2]/80 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[336px_1fr] xl:grid-cols-[356px_1fr]">
        {/* Panel Kiri — Branding & Alur Pendaftaran Desktop */}
        <section
          aria-label="Informasi Pendaftaran Portal Universitas Hasanuddin"
          className="hidden lg:flex flex-col justify-between p-9 xl:p-10 text-white relative overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 86% 30%, #193c8a 0%, #0e265c 50%, #07163b 100%)'
          }}
        >
          <div
            className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#3b82f6]/15 blur-3xl"
            aria-hidden="true"
          />

          {/* Header Institusi */}
          <div className="relative z-10 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-[12px] bg-white shadow-sm flex items-center justify-center p-1.5 shrink-0">
              {showCardLogo ? (
                <img
                  src={logoUrl}
                  alt={`Logo ${resolvedAppLabel}`}
                  className="w-full h-full object-contain"
                  onError={() => setFailedLogoUrl(logoUrl)}
                />
              ) : (
                <CrestFallbackIcon />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-white tracking-[-0.01em] leading-tight">
                Universitas Hasanuddin
              </p>
              <p className="text-[12.5px] text-[#9eb4e0] font-normal mt-0.5 leading-tight">
                Sistem Informasi Aset
              </p>
            </div>
          </div>

          {/* Konten Alur Pendaftaran */}
          <div className="relative z-10 my-8">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#8db2f7]">
              Portal Internal Unhas
            </p>

            <h2 className="mt-3 text-[28px] xl:text-[30px] font-bold text-white leading-[1.16] tracking-[-0.025em]">
              Akses untuk
              <br />
              pengemudi dinas
            </h2>

            <p className="mt-3 text-[13.5px] text-[#a7bce6] leading-[1.6]">
              Khusus pengemudi atau sopir kendaraan dinas Universitas Hasanuddin.
            </p>

            <ol className="mt-7 space-y-4">
              {ONBOARDING_STEPS.map((step) => (
                <li key={step.num} className="flex items-start gap-3">
                  <span
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white/10 border border-white/15 text-[11px] font-semibold text-[#c5d9ff] shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    {step.num}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-white leading-snug">
                      {step.title}
                    </p>
                    <p className="text-[12px] text-[#9bb3df] leading-[1.5] mt-0.5">
                      {step.desc}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Ilustrasi & Footer Institusi */}
          <div className="relative z-10">
            <CompactVehicleBlueprint />
            <div className="mt-6 pt-4 border-t border-white/12">
              <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#8ca6d9]">
                Rektorat · Universitas Hasanuddin
              </p>
            </div>
          </div>
        </section>

        {/* Panel Kanan — Form Pendaftaran Akun Sopir */}
        <section
          aria-labelledby="register-heading"
          className="w-full bg-white px-5 pt-6 pb-8 sm:px-8 sm:py-8 lg:px-10 xl:px-12 lg:py-9 flex flex-col justify-center"
        >
          <div className="w-full max-w-[640px] mx-auto">
            {/* Heading */}
            <header className="mb-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#2451b8]">
                Akses Akun · Sopir
              </p>
              <h1
                id="register-heading"
                className="mt-1.5 text-[26px] sm:text-[30px] font-bold text-[#0f1d38] tracking-[-0.025em] leading-[1.18]"
              >
                Pendaftaran Akun Sopir
              </h1>
              <p className="mt-1.5 text-[14px] text-[#55657d] leading-relaxed">
                Lengkapi data untuk mengajukan akun pengemudi kendaraan dinas.
              </p>
            </header>

            {registeredSummary ? (
              <div role="status" className="space-y-5">
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center">
                  <div className="flex justify-center mb-2.5">
                    <CheckCircleIcon />
                  </div>
                  <h2 className="text-[18px] font-bold text-emerald-950">
                    Pendaftaran Berhasil Diterima
                  </h2>
                  <p className="text-[13.5px] text-emerald-900 mt-1 leading-relaxed">
                    {registeredSummary.message}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#f7f9fc] border border-[#dce4f0] p-4 sm:p-5 text-sm space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#55657d]">
                    Ringkasan Data Pendaftaran
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3 gap-x-4 text-[13.5px]">
                    <div>
                      <span className="text-[#64748b] block text-xs">Nama Lengkap</span>
                      <span className="font-semibold text-[#0f1d38]">
                        {registeredSummary.nama_lengkap}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748b] block text-xs">Email</span>
                      <span className="font-semibold text-[#0f1d38] break-all">
                        {registeredSummary.email}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748b] block text-xs">No. WhatsApp / HP</span>
                      <span className="font-semibold text-[#0f1d38]">
                        {registeredSummary.no_hp}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748b] block text-xs">No. Polisi Kendaraan</span>
                      <span className="font-semibold text-[#0f1d38]">
                        {registeredSummary.nomor_polisi}
                      </span>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-[#e2e8f2] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#55657d] font-medium">Status Akun:</span>
                    <span className="px-2.5 py-1 rounded-full font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                      Menunggu Verifikasi (PENDING)
                    </span>
                  </div>
                  <p className="text-xs text-[#55657d] leading-relaxed">
                    {registeredSummary.vehicle_matched
                      ? 'Nomor polisi ditemukan di Master Kendaraan dan siap diverifikasi oleh Administrator Rektorat.'
                      : 'Nomor polisi akan dicocokkan oleh Administrator Rektorat saat proses verifikasi akun.'}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <Link
                    to="/login"
                    className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-[15px] text-white bg-gradient-to-b from-[#2856c7] to-[#214bb2] hover:from-[#224cb5] hover:to-[#1a3e99] shadow-[0_6px_16px_-4px_rgba(33,75,178,0.45)] transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                  >
                    <span>Ke Halaman Masuk</span>
                    <ArrowRightIcon />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setRegisteredSummary(null)}
                    className="cursor-pointer min-h-[48px] sm:w-auto px-5 py-3 rounded-xl border border-[#cbd5e3] bg-white hover:bg-[#f6f9fe] text-[#182640] font-semibold text-[14.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                  >
                    Daftar Akun Lain
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Kartu Informasi Verifikasi Pending */}
                <div className="rounded-2xl bg-[#eef3fb] border border-[#e0e9f7] px-4 py-3.5 flex items-start gap-3">
                  <div className="mt-0.5">
                    <ClockIcon />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-bold text-[#0f1d38] leading-snug">
                      Menunggu verifikasi (PENDING)
                    </p>
                    <p className="mt-1 text-[12.5px] sm:text-[13px] text-[#4b5b73] leading-[1.55]">
                      Khusus pengemudi kendaraan dinas. Setelah mendaftar, akun harus disetujui Administrator Rektorat sebelum Anda dapat masuk dan mengajukan perbaikan.
                    </p>
                  </div>
                </div>

                {/* Pesan Error */}
                {error && (
                  <div
                    id="register-error-alert"
                    role="alert"
                    className="mt-4 rounded-xl bg-red-50 border border-red-200 text-red-800 px-4 py-3 text-[13px] font-medium leading-relaxed"
                  >
                    {error}
                  </div>
                )}

                <p className="mt-4 mb-4 text-[12px] text-[#55657d]">
                  <span className="text-[#2451b8] font-bold" aria-hidden="true">*</span> Wajib diisi
                </p>

                <form
                  method="post"
                  onSubmit={handleSubmit}
                  autoComplete="on"
                  className="space-y-6"
                >
                  {/* 01 Data Pengemudi */}
                  <div>
                    <SectionHeader number="01" title="Data pengemudi" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-4">
                      <div>
                        <label htmlFor="reg-nama" className={labelClass}>
                          Nama lengkap <span className="text-[#2451b8]" aria-hidden="true">*</span>
                        </label>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b7a90]">
                            <UserIcon />
                          </span>
                          <input
                            id="reg-nama"
                            name="nama_lengkap"
                            type="text"
                            required
                            minLength={2}
                            maxLength={100}
                            disabled={submitting}
                            autoComplete="name"
                            enterKeyHint="next"
                            value={form.nama_lengkap}
                            onChange={(e) => updateField('nama_lengkap', e.target.value)}
                            placeholder="Contoh: Budi Santoso"
                            className={inputBaseClass}
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reg-nip-nik" className={labelClass}>
                          NIP / NIK{' '}
                          <span className="text-[12.5px] font-normal text-[#64748b]">(opsional)</span>
                        </label>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b7a90]">
                            <IdCardIcon />
                          </span>
                          <input
                            id="reg-nip-nik"
                            name="nip_nik"
                            type="text"
                            maxLength={30}
                            disabled={submitting}
                            autoComplete="off"
                            spellCheck={false}
                            enterKeyHint="next"
                            value={form.nip_nik}
                            onChange={(e) => updateField('nip_nik', e.target.value)}
                            placeholder="Masukkan NIP atau NIK"
                            className={inputBaseClass}
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reg-email" className={labelClass}>
                          Email <span className="text-[#2451b8]" aria-hidden="true">*</span>
                        </label>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b7a90]">
                            <MailIcon />
                          </span>
                          <input
                            id="reg-email"
                            name="email"
                            type="email"
                            required
                            maxLength={100}
                            disabled={submitting}
                            autoComplete="username"
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            enterKeyHint="next"
                            value={form.email}
                            onChange={(e) => updateField('email', e.target.value)}
                            placeholder="budi@unhas.ac.id"
                            className={inputBaseClass}
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reg-no-hp" className={labelClass}>
                          No. WhatsApp / HP <span className="text-[#2451b8]" aria-hidden="true">*</span>
                        </label>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b7a90]">
                            <PhoneIcon />
                          </span>
                          <input
                            id="reg-no-hp"
                            name="no_hp"
                            type="tel"
                            inputMode="tel"
                            required
                            maxLength={20}
                            disabled={submitting}
                            autoComplete="tel"
                            enterKeyHint="next"
                            aria-describedby="reg-no-hp-hint"
                            value={form.no_hp}
                            onChange={(e) => updateField('no_hp', e.target.value)}
                            placeholder="0812xxxxxxxx"
                            className={inputBaseClass}
                          />
                        </div>
                        <p id="reg-no-hp-hint" className="text-[11.5px] text-[#64748b] mt-1.5 leading-snug">
                          Gunakan 8–15 digit, misalnya 0812 atau +62812.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 02 Kendaraan Dinas */}
                  <div className="pt-5 border-t border-[#e6ecf4]">
                    <SectionHeader number="02" title="Kendaraan dinas" />
                    <div>
                      <label htmlFor="reg-nopol" className={labelClass}>
                        No. polisi kendaraan <span className="text-[#2451b8]" aria-hidden="true">*</span>
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b7a90]">
                          <CarIcon />
                        </span>
                        <input
                          id="reg-nopol"
                          name="nomor_polisi"
                          type="text"
                          required
                          minLength={3}
                          maxLength={30}
                          disabled={submitting}
                          autoComplete="off"
                          autoCapitalize="characters"
                          spellCheck={false}
                          enterKeyHint="next"
                          aria-describedby="reg-nopol-hint"
                          value={form.nomor_polisi}
                          onChange={(e) => updateField('nomor_polisi', e.target.value.toUpperCase())}
                          placeholder="DD 1234 AH"
                          className={`${inputBaseClass} uppercase`}
                        />
                      </div>
                      <p id="reg-nopol-hint" className="text-[11.5px] text-[#64748b] mt-1.5 leading-snug">
                        Gunakan pelat kendaraan dinas Anda.
                      </p>
                    </div>
                  </div>

                  {/* 03 Keamanan Akun */}
                  <div className="pt-5 border-t border-[#e6ecf4]">
                    <SectionHeader number="03" title="Keamanan akun" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-4">
                      <div>
                        <label htmlFor="reg-password" className={labelClass}>
                          Kata sandi <span className="text-[#2451b8]" aria-hidden="true">*</span>
                        </label>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b7a90]">
                            <LockIcon />
                          </span>
                          <input
                            id="reg-password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            maxLength={100}
                            disabled={submitting}
                            autoComplete="new-password"
                            enterKeyHint="next"
                            value={form.password}
                            onChange={(e) => updateField('password', e.target.value)}
                            placeholder="Minimal 8 karakter"
                            className={`${inputBaseClass} pr-12`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            disabled={submitting}
                            aria-pressed={showPassword}
                            aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                            title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                            className="cursor-pointer disabled:cursor-not-allowed absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[42px] min-w-[42px] text-[#64748b] hover:text-[#182640] rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-[#2451b8]"
                          >
                            <EyeIcon open={showPassword} />
                          </button>
                        </div>
                        {form.password.length > 0 && (
                          <p className={`text-[11.5px] mt-1.5 ${passwordLongEnough ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {passwordLongEnough
                              ? '✓ Panjang kata sandi memenuhi minimal 8 karakter.'
                              : `Kurang ${8 - form.password.length} karakter lagi (minimal 8).`}
                          </p>
                        )}
                        {passwordHasEdgeSpaces && (
                          <p className="text-[11.5px] text-amber-700 mt-1">
                            Perhatian: terdeteksi spasi di awal atau akhir kata sandi.
                          </p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="reg-confirm-password" className={labelClass}>
                          Konfirmasi kata sandi <span className="text-[#2451b8]" aria-hidden="true">*</span>
                        </label>
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b7a90]">
                            <LockIcon />
                          </span>
                          <input
                            id="reg-confirm-password"
                            name="confirmPassword"
                            type={showConfirmPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            maxLength={100}
                            disabled={submitting}
                            autoComplete="new-password"
                            enterKeyHint="done"
                            aria-invalid={confirmEntered && !passwordsMatch ? 'true' : undefined}
                            value={form.confirmPassword}
                            onChange={(e) => updateField('confirmPassword', e.target.value)}
                            placeholder="Ulangi kata sandi"
                            className={`${inputBaseClass} pr-12`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((prev) => !prev)}
                            disabled={submitting}
                            aria-pressed={showConfirmPassword}
                            aria-label={
                              showConfirmPassword
                                ? 'Sembunyikan konfirmasi kata sandi'
                                : 'Tampilkan konfirmasi kata sandi'
                            }
                            title={
                              showConfirmPassword
                                ? 'Sembunyikan konfirmasi kata sandi'
                                : 'Tampilkan konfirmasi kata sandi'
                            }
                            className="cursor-pointer disabled:cursor-not-allowed absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[42px] min-w-[42px] text-[#64748b] hover:text-[#182640] rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-[#2451b8]"
                          >
                            <EyeIcon open={showConfirmPassword} />
                          </button>
                        </div>
                        {confirmEntered && (
                          <p className={`text-[11.5px] mt-1.5 ${passwordsMatch ? 'text-emerald-700' : 'text-red-600'}`}>
                            {passwordsMatch ? '✓ Konfirmasi kata sandi cocok.' : 'Konfirmasi kata sandi belum cocok.'}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Tombol Daftar */}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="cursor-pointer disabled:cursor-not-allowed w-full min-h-[48px] px-4 py-3 rounded-xl font-semibold text-[15px] text-white bg-gradient-to-b from-[#2856c7] to-[#214bb2] hover:from-[#224cb5] hover:to-[#1a3e99] active:from-[#1b409c] active:to-[#153482] shadow-[0_6px_16px_-4px_rgba(33,75,178,0.45)] transition-all disabled:opacity-65 inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                  >
                    {submitting ? (
                      <>
                        <span
                          className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin motion-reduce:animate-none"
                          aria-hidden="true"
                        ></span>
                        <span>Mengirim Pendaftaran...</span>
                      </>
                    ) : (
                      <>
                        <span>Daftar Akun Sopir</span>
                        <ArrowRightIcon />
                      </>
                    )}
                  </button>
                </form>

                {/* Tautan Masuk & Info Administrator */}
                <p className="mt-5 text-center text-[13.5px] text-[#52627a]">
                  Sudah punya akun aktif?{' '}
                  <Link
                    to="/login"
                    className="text-[#2451b8] hover:text-[#1a3e91] font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] rounded"
                  >
                    Masuk di sini
                  </Link>
                </p>

                <div className="mt-4 rounded-xl bg-[#eff4fc] border border-[#e2eaf7] px-4 py-3 flex items-start gap-2.5">
                  <div className="mt-0.5">
                    <InfoCircleIcon />
                  </div>
                  <p className="text-[12.5px] text-[#55657d] leading-[1.55]">
                    Akun Bengkel Rekanan dan Admin dibuat langsung oleh Administrator Rektorat.
                  </p>
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default RegisterPage;
