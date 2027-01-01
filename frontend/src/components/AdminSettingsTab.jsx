import UserManagementPanel from './UserManagementPanel';

const fieldClass =
  'w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white text-[13.5px] text-[#0f1d38] placeholder:text-[#94a3b8] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15 disabled:opacity-60 transition-colors';

const textareaClass =
  'w-full px-3.5 py-2.5 rounded-xl border border-[#d6dfec] bg-white text-[13.5px] text-[#0f1d38] placeholder:text-[#94a3b8] focus:outline-none focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15 disabled:opacity-60 transition-colors';

const labelClass = 'block text-[12px] font-bold text-[#182640] mb-1.5';

const CheckIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-4 h-4 shrink-0"
    aria-hidden="true"
  >
    <path d="m4.5 10.5 3.5 3.5 7.5-8" />
  </svg>
);

const RefreshIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-3.5 h-3.5 shrink-0"
    aria-hidden="true"
  >
    <path d="M16 10a6 6 0 1 1-1.76-4.24" />
    <path d="M16 4v3.5h-3.5" />
  </svg>
);

const UploadIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-3.5 h-3.5 shrink-0"
    aria-hidden="true"
  >
    <path d="M10 12.5V3.5M6.75 6.75 10 3.5l3.25 3.25M4 14.5v1a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-1" />
  </svg>
);

const DocIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-3.5 h-3.5 shrink-0"
    aria-hidden="true"
  >
    <path d="M11.5 3.5H6a1.5 1.5 0 0 0-1.5 1.5v10A1.5 1.5 0 0 0 6 16.5h8a1.5 1.5 0 0 0 1.5-1.5V7.5l-4-4Z" />
    <path d="M11.5 3.5v4h4M7.5 11h5M7.5 13.5h3.5" />
  </svg>
);

const InlineSuccess = ({ message, onClose }) =>
  message ? (
    <div
      role="status"
      className="rounded-xl bg-[#e9f8f1] border border-[#b7e7d0] text-[#065f46] px-4 py-3 mb-4 text-[13px] flex justify-between items-center gap-2"
    >
      <div>
        <span className="font-bold">Berhasil: </span>
        <span>{message}</span>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup pemberitahuan"
        className="cursor-pointer text-[#047857] hover:text-[#064e3b] font-bold text-lg leading-none px-1"
      >
        &times;
      </button>
    </div>
  ) : null;

const AdminSettingsTab = ({
  settingsSubTab,
  setSettingsSubTab,
  settingsLiveConnected,
  pendingUsersCount,
  onReloadSettings,
  // Identity & Kop
  kopLoaded,
  savingKop,
  kopError,
  kopSettings,
  setKopSettings,
  titleSuccess,
  setTitleSuccess,
  kopSuccess,
  setKopSuccess,
  handleSaveKopSettings,
  defaultKopTexts,
  // Logo
  logoInput,
  logoPreview,
  logoFile,
  savingLogo,
  logoError,
  setLogoError,
  logoSuccess,
  setLogoSuccess,
  handleLogoSelection,
  handleSaveLogo,
  // Lembar 1-5
  lembarLoaded,
  savingLembar,
  lembarError,
  lembarSuccess,
  setLembarSuccess,
  lembarSettings,
  setLembarSettings,
  handleSaveLembarSettings,
  defaultLembarTexts,
  // Numbering
  spkNumberingLoaded,
  savingSpkNumbering,
  spkNumberingError,
  spkNumberingSuccess,
  setSpkNumberingSuccess,
  spkNumbering,
  setSpkNumbering,
  spkNumberingPreviews,
  handleSaveSpkNumbering
}) => {
  const tabs = [
    { id: 'users', label: 'Manajemen Akun', badge: pendingUsersCount },
    { id: 'identity', label: 'Identitas & Kop Surat' },
    { id: 'lembar', label: 'Teks Lembar Cetak (1–5)' },
    { id: 'numbering', label: 'Penomoran SPK' }
  ];

  return (
    <div className="space-y-4 md:space-y-0 md:bg-white md:rounded-2xl md:border md:border-[#e3eaf5] md:shadow-[0_2px_10px_-4px_rgba(15,29,56,0.06)] md:p-5 lg:p-6">
      {/* Header Card */}
      <div className="bg-white md:bg-transparent rounded-2xl md:rounded-none border border-[#e3eaf5] md:border-0 p-4 md:p-0 shadow-[0_1px_3px_rgba(15,29,56,0.03)] md:shadow-none md:mb-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[19px] sm:text-[21px] font-bold text-[#0f1d38] tracking-[-0.02em] leading-snug">
              Pengaturan Sistem
            </h2>
            <p className="text-[12.5px] sm:text-[13px] text-[#55657d] mt-1 leading-relaxed">
              Kelola akun pengguna, identitas &amp; kop surat institusi, penomoran SPK tahunan,
              serta teks standar lembar cetak SPK.
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-semibold border whitespace-nowrap shrink-0 ${
              settingsLiveConnected
                ? 'bg-[#e9f8f1] text-[#047857] border-[#cdeee0]'
                : 'bg-[#f1f5fb] text-[#475569] border-[#dfe7f3]'
            }`}
            title={
              settingsLiveConnected
                ? 'Pengaturan tersinkronisasi secara realtime'
                : 'Menghubungkan sinkronisasi realtime...'
            }
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                settingsLiveConnected ? 'bg-[#10b981] animate-pulse' : 'bg-[#64748b]'
              }`}
            />
            {settingsLiveConnected ? 'Live Sync' : 'Offline'}
          </span>
        </div>
      </div>

      {/* 4 Segmented Sub-Tabs (2x2 Mobile, 4-col Desktop) */}
      <div
        role="tablist"
        aria-label="Sub-tab Pengaturan Sistem"
        className="p-1 rounded-2xl bg-[#eaf0fa] border border-[#dde6f5] grid grid-cols-2 md:grid-cols-4 gap-1 md:mb-5"
      >
        {tabs.map((tab) => {
          const isSelected = settingsSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSettingsSubTab(tab.id)}
              className={`cursor-pointer py-2.5 px-2.5 sm:px-3 rounded-xl text-center text-[12px] sm:text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
                isSelected
                  ? 'bg-[#1f4bb3] text-white shadow-xs border-b-2 border-[#16388c]'
                  : 'text-[#475569] hover:text-[#0f1d38] border-b-2 border-transparent'
              }`}
            >
              <span className="truncate">{tab.label}</span>
              {tab.badge > 0 && (
                <span
                  className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold inline-flex items-center justify-center leading-none shrink-0 ${
                    isSelected
                      ? 'bg-[#fde68a] text-[#78350f]'
                      : 'bg-[#fef5e2] text-[#92400e] border border-[#fae4b7]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: MANAJEMEN AKUN */}
      {settingsSubTab === 'users' && <UserManagementPanel />}

      {/* SUB-TAB 2: IDENTITAS & KOP SURAT */}
      {settingsSubTab === 'identity' && (
        <div className="space-y-4 sm:space-y-5">
          {/* Card 1: Identitas Aplikasi & Logo Institusi */}
          <section className="bg-white md:bg-[#f6f9fe] p-4 sm:p-6 rounded-2xl border border-[#e3eaf5] shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
            <h3 className="text-[16px] sm:text-[17px] font-bold text-[#0f1d38] tracking-[-0.01em]">
              Identitas Aplikasi &amp; Logo Institusi
            </h3>
            <p className="text-[12.5px] sm:text-[13px] text-[#55657d] mt-1 mb-4 leading-relaxed">
              Ubah judul aplikasi dan logo resmi yang tampil pada navbar, halaman login/register,
              dokumen SPK, surat SAMSAT, dan SPJ Excel.
            </p>

            {kopError && (
              <div
                role="alert"
                className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] p-3.5 mb-4 text-[13px]"
              >
                <p>{kopError}</p>
                <button
                  type="button"
                  onClick={onReloadSettings}
                  className="cursor-pointer text-[#1f4bb3] underline mt-1 text-[12px] font-semibold"
                >
                  Coba Muat Ulang
                </button>
              </div>
            )}
            <InlineSuccess message={titleSuccess} onClose={() => setTitleSuccess('')} />

            <fieldset
              disabled={!kopLoaded || savingKop}
              className="mb-5 min-w-0 disabled:opacity-60"
            >
              <label htmlFor="setting-app-title" className={labelClass}>
                Judul Aplikasi <span className="text-[#dc2626]">*</span>
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                <input
                  id="setting-app-title"
                  type="text"
                  maxLength={150}
                  className={`${fieldClass} flex-1 font-medium`}
                  value={kopSettings.APP_TITLE || ''}
                  onChange={(e) => setKopSettings({ ...kopSettings, APP_TITLE: e.target.value })}
                  placeholder="SPK Kendaraan UNHAS"
                />
                <button
                  type="button"
                  onClick={(e) => handleSaveKopSettings(e, true)}
                  disabled={!kopLoaded || savingKop}
                  className="cursor-pointer disabled:opacity-50 w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] text-white font-semibold text-[13.5px] inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)] transition-colors shrink-0"
                >
                  <CheckIcon />
                  <span>{savingKop ? 'Menyimpan...' : 'Simpan Judul'}</span>
                </button>
              </div>
            </fieldset>

            <div className="border-t border-[#e3eaf5] pt-5">
              <h4 className="text-[14px] font-bold text-[#0f1d38] mb-3">Logo Institusi</h4>

              {logoError && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] px-4 py-3 mb-4 text-[13px] flex justify-between items-center gap-2"
                >
                  <span>{logoError}</span>
                  <button
                    type="button"
                    onClick={() => setLogoError('')}
                    className="cursor-pointer font-bold text-lg leading-none px-1"
                    aria-label="Tutup error logo"
                  >
                    &times;
                  </button>
                </div>
              )}
              <InlineSuccess message={logoSuccess} onClose={() => setLogoSuccess('')} />

              <div className="flex items-start gap-4">
                <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 bg-white border border-[#dfe7f3] rounded-2xl flex items-center justify-center overflow-hidden p-2 shadow-2xs">
                  {logoPreview ? (
                    <img
                      src={logoPreview}
                      alt="Pratinjau Logo Institusi"
                      className="max-w-full max-h-full object-contain"
                    />
                  ) : (
                    <span className="text-[11px] text-[#94a3b8]">Tanpa Logo</span>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-2.5">
                  <input
                    ref={logoInput}
                    id="setting-logo-file"
                    aria-label="Logo Institusi"
                    type="file"
                    accept="image/jpeg,image/png,image/gif"
                    disabled={savingLogo}
                    onChange={handleLogoSelection}
                    className="hidden"
                  />

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={savingLogo}
                      onClick={() => logoInput.current?.click()}
                      className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#edf3ff] hover:bg-[#dfeaff] text-[#1f4bb3] border border-[#d6e4ff] text-[12.5px] font-semibold transition-colors disabled:opacity-50"
                    >
                      <UploadIcon />
                      <span>Pilih Berkas</span>
                    </button>
                    <span className="text-[12px] text-[#55657d] truncate max-w-full">
                      {logoFile ? logoFile.name : 'Belum ada berkas dipilih'}
                    </span>
                  </div>

                  <p className="text-[11.5px] text-[#64748b] leading-relaxed">
                    Format JPG, PNG, atau GIF &middot; Maksimal 4 MB. Logo disimpan permanen di
                    Cloudinary dan basis data.
                  </p>

                  <button
                    type="button"
                    onClick={handleSaveLogo}
                    disabled={!logoFile || savingLogo}
                    aria-busy={savingLogo}
                    className={`cursor-pointer min-h-[38px] px-4 py-2 rounded-xl text-[13px] font-semibold transition-colors ${
                      logoFile && !savingLogo
                        ? 'bg-[#1f4bb3] hover:bg-[#193d94] text-white shadow-xs'
                        : 'bg-[#dde5f1] text-[#64748b] cursor-not-allowed'
                    }`}
                  >
                    {savingLogo ? 'Mengunggah...' : 'Simpan Logo'}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Card 2: Teks & Tata Letak Kop Surat */}
          <section className="bg-white md:bg-[#f6f9fe] p-4 sm:p-6 rounded-2xl border border-[#e3eaf5] shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4">
              <div>
                <h3 className="text-[16px] sm:text-[17px] font-bold text-[#0f1d38] tracking-[-0.01em]">
                  Teks &amp; Tata Letak Kop Surat
                </h3>
                <p className="text-[12.5px] sm:text-[13px] text-[#55657d] mt-0.5">
                  Atur baris teks identitas institusi (kiri) dan alamat/kontak (kanan).
                </p>
              </div>
              <button
                type="button"
                disabled={!kopLoaded || savingKop}
                onClick={() => setKopSettings((prev) => ({ ...prev, ...defaultKopTexts }))}
                title="Mengisi ulang form dengan teks default UNHAS (belum tersimpan sebelum klik Simpan)"
                className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white hover:bg-[#f4f7fc] text-[12.5px] font-semibold text-[#182640] self-start sm:self-auto transition-colors disabled:opacity-50"
              >
                <RefreshIcon />
                <span>Muat Teks Default</span>
              </button>
            </div>

            {/* Pratinjau Langsung Kop Surat */}
            <div className="bg-white border border-[#dfe7f3] rounded-2xl p-4 sm:p-5 mb-5 shadow-2xs">
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.11em] text-[#1f4bb3] mb-3">
                <DocIcon />
                <span>Pratinjau Kop Surat Dokumen</span>
              </div>
              <div className="flex items-center justify-between gap-3 pb-3 border-b-2 border-[#0f1d38]">
                <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                  <div className="w-10 h-10 sm:w-14 sm:h-14 shrink-0 flex items-center justify-center">
                    {logoPreview ? (
                      <img
                        src={logoPreview}
                        alt="Logo Kop"
                        className="max-w-full max-h-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-[#94a3b8] border border-dashed border-[#cbd5e1] p-1.5 rounded">
                        Logo
                      </span>
                    )}
                  </div>
                  <div className="text-left leading-tight min-w-0">
                    {kopSettings.KOP_KIRI_1 && (
                      <p className="text-[10px] sm:text-[12px] font-bold text-[#0f1d38]">
                        {kopSettings.KOP_KIRI_1}
                      </p>
                    )}
                    {kopSettings.KOP_KIRI_2 && (
                      <p className="text-[10px] sm:text-[12px] font-bold text-[#0f1d38]">
                        {kopSettings.KOP_KIRI_2}
                      </p>
                    )}
                    {kopSettings.KOP_KIRI_3 && (
                      <p className="text-[11px] sm:text-[14px] font-extrabold text-[#0f1d38] mt-0.5">
                        {kopSettings.KOP_KIRI_3}
                      </p>
                    )}
                    {kopSettings.KOP_KIRI_4 && (
                      <p className="text-[10px] sm:text-[12px] font-semibold text-[#1e293b]">
                        {kopSettings.KOP_KIRI_4}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right text-[9.5px] sm:text-[11.5px] text-[#334155] leading-snug shrink-0">
                  {kopSettings.KOP_KANAN_1 && <p>{kopSettings.KOP_KANAN_1}</p>}
                  {kopSettings.KOP_KANAN_2 && <p>{kopSettings.KOP_KANAN_2}</p>}
                  {kopSettings.KOP_KANAN_3 && <p>{kopSettings.KOP_KANAN_3}</p>}
                  {kopSettings.KOP_KANAN_4 && <p>{kopSettings.KOP_KANAN_4}</p>}
                  {kopSettings.KOP_KANAN_5 && <p>{kopSettings.KOP_KANAN_5}</p>}
                </div>
              </div>
            </div>

            <InlineSuccess message={kopSuccess} onClose={() => setKopSuccess('')} />

            <form onSubmit={handleSaveKopSettings} className="space-y-5">
              <fieldset disabled={!kopLoaded || savingKop} className="min-w-0 space-y-5 disabled:opacity-60">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Kiri */}
                  <div className="space-y-3">
                    <h4 className="text-[13.5px] font-bold text-[#0f1d38] pb-2 border-b border-[#e3eaf5]">
                      Teks Utama (Sebelah Logo)
                    </h4>
                    <div>
                      <label htmlFor="kop-kiri-1" className={labelClass}>
                        Baris 1
                      </label>
                      <input
                        id="kop-kiri-1"
                        type="text"
                        maxLength={200}
                        className={fieldClass}
                        value={kopSettings.KOP_KIRI_1 || ''}
                        onChange={(e) =>
                          setKopSettings({ ...kopSettings, KOP_KIRI_1: e.target.value })
                        }
                        placeholder="KEMENTERIAN PENDIDIKAN TINGGI, SAINS,"
                      />
                    </div>
                    <div>
                      <label htmlFor="kop-kiri-2" className={labelClass}>
                        Baris 2
                      </label>
                      <input
                        id="kop-kiri-2"
                        type="text"
                        maxLength={200}
                        className={fieldClass}
                        value={kopSettings.KOP_KIRI_2 || ''}
                        onChange={(e) =>
                          setKopSettings({ ...kopSettings, KOP_KIRI_2: e.target.value })
                        }
                        placeholder="DAN TEKNOLOGI"
                      />
                    </div>
                    <div>
                      <label htmlFor="kop-kiri-3" className={labelClass}>
                        Baris 3
                      </label>
                      <input
                        id="kop-kiri-3"
                        type="text"
                        maxLength={200}
                        className={fieldClass}
                        value={kopSettings.KOP_KIRI_3 || ''}
                        onChange={(e) =>
                          setKopSettings({ ...kopSettings, KOP_KIRI_3: e.target.value })
                        }
                        placeholder="UNIVERSITAS HASANUDDIN"
                      />
                    </div>
                    <div>
                      <label htmlFor="kop-kiri-4" className={labelClass}>
                        Baris 4 (Opsional)
                      </label>
                      <input
                        id="kop-kiri-4"
                        type="text"
                        maxLength={200}
                        className={fieldClass}
                        value={kopSettings.KOP_KIRI_4 || ''}
                        onChange={(e) =>
                          setKopSettings({ ...kopSettings, KOP_KIRI_4: e.target.value })
                        }
                        placeholder="Cth: FAKULTAS KEDOKTERAN (opsional)"
                      />
                    </div>
                  </div>

                  {/* Kanan */}
                  <div className="space-y-3">
                    <h4 className="text-[13.5px] font-bold text-[#0f1d38] pb-2 border-b border-[#e3eaf5]">
                      Teks Alamat &amp; Kontak (Kanan)
                    </h4>
                    <div>
                      <label htmlFor="kop-kanan-1" className={labelClass}>
                        Baris 1
                      </label>
                      <input
                        id="kop-kanan-1"
                        type="text"
                        maxLength={200}
                        className={fieldClass}
                        value={kopSettings.KOP_KANAN_1 || ''}
                        onChange={(e) =>
                          setKopSettings({ ...kopSettings, KOP_KANAN_1: e.target.value })
                        }
                        placeholder="Jalan Perintis Kemerdekaan Km. 10"
                      />
                    </div>
                    <div>
                      <label htmlFor="kop-kanan-2" className={labelClass}>
                        Baris 2
                      </label>
                      <input
                        id="kop-kanan-2"
                        type="text"
                        maxLength={200}
                        className={fieldClass}
                        value={kopSettings.KOP_KANAN_2 || ''}
                        onChange={(e) =>
                          setKopSettings({ ...kopSettings, KOP_KANAN_2: e.target.value })
                        }
                        placeholder="Tamalanrea, Makassar 90245"
                      />
                    </div>
                    <div>
                      <label htmlFor="kop-kanan-3" className={labelClass}>
                        Baris 3
                      </label>
                      <input
                        id="kop-kanan-3"
                        type="text"
                        maxLength={200}
                        className={fieldClass}
                        value={kopSettings.KOP_KANAN_3 || ''}
                        onChange={(e) =>
                          setKopSettings({ ...kopSettings, KOP_KANAN_3: e.target.value })
                        }
                        placeholder="Telepon (0411) 586200"
                      />
                    </div>
                    <div>
                      <label htmlFor="kop-kanan-4" className={labelClass}>
                        Baris 4
                      </label>
                      <input
                        id="kop-kanan-4"
                        type="text"
                        maxLength={200}
                        className={fieldClass}
                        value={kopSettings.KOP_KANAN_4 || ''}
                        onChange={(e) =>
                          setKopSettings({ ...kopSettings, KOP_KANAN_4: e.target.value })
                        }
                        placeholder="e-mail: office@unhas.ac.id"
                      />
                    </div>
                    <div>
                      <label htmlFor="kop-kanan-5" className={labelClass}>
                        Baris 5
                      </label>
                      <input
                        id="kop-kanan-5"
                        type="text"
                        maxLength={200}
                        className={fieldClass}
                        value={kopSettings.KOP_KANAN_5 || ''}
                        onChange={(e) =>
                          setKopSettings({ ...kopSettings, KOP_KANAN_5: e.target.value })
                        }
                        placeholder="Laman: www.unhas.ac.id"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-[#e3eaf5]">
                  <span className="text-[12px] text-[#64748b]">
                    Perubahan kop surat langsung berlaku untuk cetak SPK, SAMSAT, dan Excel.
                  </span>
                  <button
                    type="submit"
                    disabled={!kopLoaded || savingKop}
                    className="cursor-pointer disabled:opacity-50 w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] text-white font-semibold text-[13.5px] inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)] transition-colors shrink-0"
                  >
                    <CheckIcon />
                    <span>{savingKop ? 'Menyimpan...' : 'Simpan Pengaturan Kop'}</span>
                  </button>
                </div>
              </fieldset>
            </form>
          </section>
        </div>
      )}

      {/* SUB-TAB 3: TEKS LEMBAR CETAK (1-5) */}
      {settingsSubTab === 'lembar' && (
        <section className="bg-white md:bg-[#f6f9fe] p-4 sm:p-6 rounded-2xl border border-[#e3eaf5] shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-5">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-[#0f1d38] tracking-[-0.01em]">
                Pengaturan Teks Lembar Cetak (1–5)
              </h3>
              <p className="text-[12.5px] sm:text-[13px] text-[#55657d] mt-1 leading-relaxed">
                Ubah teks statis pada masing-masing lembar SPK. Variabel dinamis:{' '}
                <code className="bg-white border border-[#dfe7f3] px-1.5 py-0.5 rounded-md text-[#1f4bb3] text-[11.5px]">
                  {'{{tanggal_laporan}}'}
                </code>
                ,{' '}
                <code className="bg-white border border-[#dfe7f3] px-1.5 py-0.5 rounded-md text-[#1f4bb3] text-[11.5px]">
                  {'{{tanggal_masuk_bengkel}}'}
                </code>
                , dan{' '}
                <code className="bg-white border border-[#dfe7f3] px-1.5 py-0.5 rounded-md text-[#1f4bb3] text-[11.5px]">
                  {'{{tanggal_masuk_terbilang}}'}
                </code>
                .
              </p>
            </div>
            <button
              type="button"
              disabled={!lembarLoaded || savingLembar}
              onClick={() => setLembarSettings({ ...defaultLembarTexts })}
              className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white hover:bg-[#f4f7fc] text-[12.5px] font-semibold text-[#182640] shrink-0 self-start transition-colors"
            >
              <RefreshIcon />
              <span>Muat Teks Default</span>
            </button>
          </div>

          {lembarError && (
            <div
              role="alert"
              className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] p-3.5 mb-4 text-[13px]"
            >
              {lembarError}
            </div>
          )}

          <form onSubmit={handleSaveLembarSettings} className="space-y-4">
            <fieldset disabled={!lembarLoaded || savingLembar} className="min-w-0 space-y-4 disabled:opacity-60">
              {/* Lembar 1 */}
              <div className="p-4 sm:p-5 border border-[#dfe7f3] rounded-2xl bg-white shadow-2xs space-y-3">
                <h4 className="font-bold text-[#0f1d38] text-[14.5px] pb-2.5 border-b border-[#eef2f8]">
                  Lembar 1 — Laporan Kerusakan Kendaraan
                </h4>
                <div>
                  <label htmlFor="lembar1-pengantar" className={labelClass}>
                    Teks Pengantar
                  </label>
                  <textarea
                    id="lembar1-pengantar"
                    maxLength={1000}
                    className={textareaClass}
                    rows="2"
                    value={lembarSettings.LEMBAR1_PENGANTAR || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR1_PENGANTAR: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="lembar1-dugaan" className={labelClass}>
                    Teks Dugaan Kerusakan
                  </label>
                  <textarea
                    id="lembar1-dugaan"
                    maxLength={1000}
                    className={textareaClass}
                    rows="2"
                    value={lembarSettings.LEMBAR1_DUGAAN || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR1_DUGAAN: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="lembar1-penutup" className={labelClass}>
                    Teks Penutup
                  </label>
                  <textarea
                    id="lembar1-penutup"
                    maxLength={1000}
                    className={textareaClass}
                    rows="2"
                    value={lembarSettings.LEMBAR1_PENUTUP || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR1_PENUTUP: e.target.value })
                    }
                  />
                </div>
              </div>

              {/* Lembar 2 */}
              <div className="p-4 sm:p-5 border border-[#dfe7f3] rounded-2xl bg-white shadow-2xs space-y-3">
                <h4 className="font-bold text-[#0f1d38] text-[14.5px] pb-2.5 border-b border-[#eef2f8]">
                  Lembar 2 — Surat Pengantar Pemeriksaan
                </h4>
                <div>
                  <label htmlFor="lembar2-judul" className={labelClass}>
                    Judul Lembar
                  </label>
                  <input
                    id="lembar2-judul"
                    type="text"
                    maxLength={1000}
                    className={fieldClass}
                    value={lembarSettings.LEMBAR2_JUDUL || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR2_JUDUL: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="lembar2-pengantar" className={labelClass}>
                    Teks Pengantar (Gunakan {'{{tanggal_laporan}}'})
                  </label>
                  <textarea
                    id="lembar2-pengantar"
                    maxLength={1000}
                    className={textareaClass}
                    rows="3"
                    value={lembarSettings.LEMBAR2_PENGANTAR || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR2_PENGANTAR: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="lembar2-penutup" className={labelClass}>
                    Teks Penutup
                  </label>
                  <textarea
                    id="lembar2-penutup"
                    maxLength={1000}
                    className={textareaClass}
                    rows="2"
                    value={lembarSettings.LEMBAR2_PENUTUP || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR2_PENUTUP: e.target.value })
                    }
                  />
                </div>
              </div>

              {/* Lembar 3 */}
              <div className="p-4 sm:p-5 border border-[#dfe7f3] rounded-2xl bg-white shadow-2xs space-y-3">
                <h4 className="font-bold text-[#0f1d38] text-[14.5px] pb-2.5 border-b border-[#eef2f8]">
                  Lembar 3 — Bukti Pengecekan Fisik Teknisi
                </h4>
                <div>
                  <label htmlFor="lembar3-judul" className={labelClass}>
                    Judul Lembar
                  </label>
                  <input
                    id="lembar3-judul"
                    type="text"
                    maxLength={1000}
                    className={fieldClass}
                    value={lembarSettings.LEMBAR3_JUDUL || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR3_JUDUL: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="lembar3-penutup" className={labelClass}>
                    Teks Penutup
                  </label>
                  <textarea
                    id="lembar3-penutup"
                    maxLength={1000}
                    className={textareaClass}
                    rows="2"
                    value={lembarSettings.LEMBAR3_PENUTUP || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR3_PENUTUP: e.target.value })
                    }
                  />
                </div>
              </div>

              {/* Lembar 4 */}
              <div className="p-4 sm:p-5 border border-[#dfe7f3] rounded-2xl bg-white shadow-2xs space-y-3">
                <h4 className="font-bold text-[#0f1d38] text-[14.5px] pb-2.5 border-b border-[#eef2f8]">
                  Lembar 4 — Permintaan Pemeriksaan / Perbaikan ke Bengkel
                </h4>
                <div>
                  <label htmlFor="lembar4-judul" className={labelClass}>
                    Judul Lembar
                  </label>
                  <input
                    id="lembar4-judul"
                    type="text"
                    maxLength={1000}
                    className={fieldClass}
                    value={lembarSettings.LEMBAR4_JUDUL || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR4_JUDUL: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="lembar4-pengantar" className={labelClass}>
                    Teks Pengantar
                  </label>
                  <textarea
                    id="lembar4-pengantar"
                    maxLength={1000}
                    className={textareaClass}
                    rows="2"
                    value={lembarSettings.LEMBAR4_PENGANTAR || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR4_PENGANTAR: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="lembar4-pekerjaan" className={labelClass}>
                    Teks Pekerjaan
                  </label>
                  <textarea
                    id="lembar4-pekerjaan"
                    maxLength={1000}
                    className={textareaClass}
                    rows="2"
                    value={lembarSettings.LEMBAR4_PEKERJAAN || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR4_PEKERJAAN: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="lembar4-penutup" className={labelClass}>
                    Teks Penutup
                  </label>
                  <textarea
                    id="lembar4-penutup"
                    maxLength={1000}
                    className={textareaClass}
                    rows="2"
                    value={lembarSettings.LEMBAR4_PENUTUP || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR4_PENUTUP: e.target.value })
                    }
                  />
                </div>
              </div>

              {/* Lembar 5 */}
              <div className="p-4 sm:p-5 border border-[#dfe7f3] rounded-2xl bg-white shadow-2xs space-y-3">
                <h4 className="font-bold text-[#0f1d38] text-[14.5px] pb-2.5 border-b border-[#eef2f8]">
                  Lembar 5 — Tanda Terima Pekerjaan Perbaikan
                </h4>
                <div>
                  <label htmlFor="lembar5-judul" className={labelClass}>
                    Judul Lembar
                  </label>
                  <input
                    id="lembar5-judul"
                    type="text"
                    maxLength={1000}
                    className={fieldClass}
                    value={lembarSettings.LEMBAR5_JUDUL || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR5_JUDUL: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="lembar5-pengantar" className={labelClass}>
                    Teks Pengantar (Gunakan {'{{tanggal_masuk_bengkel}}'} dan{' '}
                    {'{{tanggal_masuk_terbilang}}'})
                  </label>
                  <textarea
                    id="lembar5-pengantar"
                    maxLength={1000}
                    className={textareaClass}
                    rows="3"
                    value={lembarSettings.LEMBAR5_PENGANTAR || ''}
                    onChange={(e) =>
                      setLembarSettings({ ...lembarSettings, LEMBAR5_PENGANTAR: e.target.value })
                    }
                  />
                </div>
              </div>

              <InlineSuccess message={lembarSuccess} onClose={() => setLembarSuccess('')} />

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-[#e3eaf5]">
                <span className="text-[12px] text-[#64748b]">
                  Perubahan langsung diterapkan ke Pratinjau Cetak &amp; PDF SPK.
                </span>
                <button
                  type="submit"
                  disabled={!lembarLoaded || savingLembar}
                  className="cursor-pointer disabled:opacity-50 w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] text-white font-semibold text-[13.5px] inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)]"
                >
                  <CheckIcon />
                  <span>{savingLembar ? 'Menyimpan...' : 'Simpan Pengaturan Teks Lembar'}</span>
                </button>
              </div>
            </fieldset>
          </form>
        </section>
      )}

      {/* SUB-TAB 4: PENOMORAN SPK */}
      {settingsSubTab === 'numbering' &&
        (() => {
          const padLen = Number(spkNumbering.paddingDigits) === 4 ? 4 : 3;
          const startNum = Math.max(1, parseInt(spkNumbering.startingNumber, 10) || 1);
          const cleanKode =
            String(spkNumbering.kodeFormat || 'RT/P-Kend')
              .trim()
              .replace(/^\/+|\/+$/g, '') || 'RT/P-Kend';
          const curYear = spkNumberingPreviews?.currentYear?.tahun || new Date().getFullYear();
          const nextYear = spkNumberingPreviews?.nextYear?.tahun || curYear + 1;
          const baseCurrentUrut = spkNumberingPreviews?.currentYear?.nomorUrut || startNum;
          const liveCurUrut = Math.max(baseCurrentUrut, startNum);
          const liveNextUrut = spkNumbering.autoResetTahunan
            ? Math.max(spkNumberingPreviews?.nextYear?.nomorUrut || 1, startNum)
            : liveCurUrut;
          const liveCurPreview = `${String(liveCurUrut).padStart(padLen, '0')}/${cleanKode}/${curYear}`;
          const liveNextPreview = `${String(liveNextUrut).padStart(padLen, '0')}/${cleanKode}/${nextYear}`;

          return (
            <section className="bg-white md:bg-[#f6f9fe] p-4 sm:p-6 rounded-2xl border border-[#e3eaf5] shadow-[0_1px_3px_rgba(15,29,56,0.03)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <h3 className="text-[16px] sm:text-[17px] font-bold text-[#0f1d38] tracking-[-0.01em]">
                    Pengaturan Penomoran SPK Otomatis &amp; Reset Tahunan (RKAT)
                  </h3>
                  <p className="text-[12.5px] sm:text-[13px] text-[#55657d] mt-1 leading-relaxed">
                    Penomoran SPK dibaca otomatis dari <strong>Tahun pada Tanggal Laporan</strong>{' '}
                    (bukan jam server), sehingga input susulan (<em>backdate</em>) di awal Januari
                    tetap menyambung ke tahun anggaran sebelumnya.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!spkNumberingLoaded || savingSpkNumbering}
                  onClick={() =>
                    setSpkNumbering({
                      autoResetTahunan: true,
                      paddingDigits: 3,
                      startingNumber: 1,
                      kodeFormat: 'RT/P-Kend'
                    })
                  }
                  className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-white hover:bg-[#f4f7fc] text-[12.5px] font-semibold text-[#182640] shrink-0 self-start"
                >
                  <RefreshIcon />
                  <span>Muat Default</span>
                </button>
              </div>

              {/* Live Preview */}
              <div className="bg-white border border-[#dfe7f3] rounded-2xl p-4 sm:p-5 shadow-2xs">
                <span className="block text-[10.5px] font-bold uppercase tracking-[0.11em] text-[#1f4bb3] mb-3">
                  Pratinjau Nomor SPK Berikutnya (Live)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-[#edf3ff] border border-[#d5e3ff] rounded-xl p-3.5">
                    <span className="text-[11.5px] font-medium text-[#475569] block">
                      Jika Tanggal Laporan Tahun {curYear}
                    </span>
                    <p className="font-mono font-bold text-[16px] text-[#0f1d38] mt-1">
                      {liveCurPreview}
                    </p>
                  </div>
                  <div className="bg-[#e9f8f1] border border-[#cdeee0] rounded-xl p-3.5">
                    <span className="text-[11.5px] font-medium text-[#475569] block">
                      Jika Tanggal Laporan Tahun {nextYear} (
                      {spkNumbering.autoResetTahunan
                        ? 'Reset Tahunan Aktif'
                        : 'Lanjut Berkesinambungan'}
                      )
                    </span>
                    <p className="font-mono font-bold text-[16px] text-[#065f46] mt-1">
                      {liveNextPreview}
                    </p>
                  </div>
                </div>
              </div>

              {spkNumberingError && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] p-3.5 text-[13px]"
                >
                  {spkNumberingError}
                </div>
              )}
              <InlineSuccess
                message={spkNumberingSuccess}
                onClose={() => setSpkNumberingSuccess('')}
              />

              <form onSubmit={handleSaveSpkNumbering} className="space-y-4">
                <fieldset
                  disabled={!spkNumberingLoaded || savingSpkNumbering}
                  className="min-w-0 space-y-4 disabled:opacity-60"
                >
                  <label
                    htmlFor="spk-auto-reset-toggle"
                    className="flex items-start justify-between gap-4 p-4 bg-white border border-[#dfe7f3] rounded-2xl cursor-pointer hover:border-[#b9c8e0] transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[13.5px] text-[#0f1d38]">
                          Auto-Reset Nomor Urut Setiap Awal Tahun Anggaran
                        </span>
                        <span
                          className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border ${
                            spkNumbering.autoResetTahunan
                              ? 'bg-[#e9f8f1] text-[#047857] border-[#cdeee0]'
                              : 'bg-[#f1f5fb] text-[#475569] border-[#dfe7f3]'
                          }`}
                        >
                          {spkNumbering.autoResetTahunan ? 'AKTIF' : 'NONAKTIF'}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#55657d] leading-relaxed">
                        {spkNumbering.autoResetTahunan
                          ? 'Aktif: Setiap tahun anggaran baru (1 Jan – 31 Des berdasarkan Tanggal Laporan), nomor urut otomatis dimulai ulang dari Nomor Awal, sementara SPK backdate tetap melanjutkan tahun sebelumnya.'
                          : 'Nonaktif: Nomor urut berjalan terus menerus lintas tahun (tidak di-reset di awal tahun).'}
                      </p>
                    </div>
                    <input
                      id="spk-auto-reset-toggle"
                      type="checkbox"
                      checked={Boolean(spkNumbering.autoResetTahunan)}
                      onChange={(e) =>
                        setSpkNumbering((prev) => ({
                          ...prev,
                          autoResetTahunan: e.target.checked
                        }))
                      }
                      className="mt-1 w-5 h-5 accent-[#1f4bb3] cursor-pointer shrink-0"
                    />
                  </label>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    <div className="bg-white p-4 border border-[#dfe7f3] rounded-2xl">
                      <label htmlFor="spk-padding-digits" className={labelClass}>
                        Digit Zero-Padding <span className="text-[#dc2626]">*</span>
                      </label>
                      <select
                        id="spk-padding-digits"
                        value={spkNumbering.paddingDigits}
                        onChange={(e) =>
                          setSpkNumbering((prev) => ({
                            ...prev,
                            paddingDigits: Number(e.target.value)
                          }))
                        }
                        className={`${fieldClass} cursor-pointer`}
                      >
                        <option value={3}>3 Digit (001, 002, ..., 418)</option>
                        <option value={4}>4 Digit (0001, 0002, ..., 0418)</option>
                      </select>
                      <p className="text-[11.5px] text-[#64748b] mt-1.5">
                        Menjaga pengurutan rapi secara alfabetis &amp; numerik di Excel/CSV.
                      </p>
                    </div>

                    <div className="bg-white p-4 border border-[#dfe7f3] rounded-2xl">
                      <label htmlFor="spk-starting-number" className={labelClass}>
                        Nomor Awal (Starting Number) <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        id="spk-starting-number"
                        type="number"
                        min={1}
                        max={999999}
                        required
                        value={spkNumbering.startingNumber}
                        onChange={(e) =>
                          setSpkNumbering((prev) => ({ ...prev, startingNumber: e.target.value }))
                        }
                        className={`${fieldClass} font-mono`}
                      />
                      <p className="text-[11.5px] text-[#64748b] mt-1.5">
                        Berlaku sebagai batas bawah — tidak pernah menimpa nomor lama yang lebih
                        tinggi.
                      </p>
                    </div>

                    <div className="bg-white p-4 border border-[#dfe7f3] rounded-2xl">
                      <label htmlFor="spk-kode-format" className={labelClass}>
                        Kode Format Tengah <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        id="spk-kode-format"
                        type="text"
                        required
                        minLength={2}
                        maxLength={40}
                        value={spkNumbering.kodeFormat}
                        onChange={(e) =>
                          setSpkNumbering((prev) => ({ ...prev, kodeFormat: e.target.value }))
                        }
                        placeholder="RT/P-Kend"
                        className={`${fieldClass} font-mono`}
                      />
                      <p className="text-[11.5px] text-[#64748b] mt-1.5">
                        Format utuh: <code>{'{NOMOR}'}/{cleanKode}/{'{TAHUN}'}</code>
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#eef4ff] border border-[#d6e4ff] p-4 text-[12px] text-[#1e3a8a] leading-relaxed space-y-1">
                    <p className="font-bold text-[#1f4bb3]">
                      Jaminan Integritas Audit &amp; Keamanan Data
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      <li>
                        Nomor dari <strong>SPK Terhapus (Soft Delete)</strong> tetap dicatat
                        sebagai nomor batal (<em>void</em>) dan tidak pernah digunakan ulang.
                      </li>
                      <li>
                        Pengubahan konfigurasi hanya berlaku untuk SPK baru yang diterbitkan
                        setelah ini — seluruh nomor SPK historis tetap utuh.
                      </li>
                      <li>
                        Setiap penerbitan SPK dikunci dengan transaksi database,{' '}
                        <em>unique constraint</em>, dan <em>auto-retry</em> agar tidak pernah
                        terjadi nomor ganda.
                      </li>
                    </ul>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-[#e3eaf5]">
                    <span className="text-[12px] text-[#64748b]">
                      Perubahan dicatat permanen ke Log Aktivitas (Audit Trail).
                    </span>
                    <button
                      type="submit"
                      disabled={!spkNumberingLoaded || savingSpkNumbering}
                      className="cursor-pointer disabled:opacity-50 w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] text-white font-semibold text-[13.5px] inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)]"
                    >
                      <CheckIcon />
                      <span>
                        {savingSpkNumbering ? 'Menyimpan...' : 'Simpan Pengaturan Penomoran'}
                      </span>
                    </button>
                  </div>
                </fieldset>
              </form>
            </section>
          );
        })()}
    </div>
  );
};

export default AdminSettingsTab;
