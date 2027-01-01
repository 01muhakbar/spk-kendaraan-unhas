import { useEffect, useId, useRef, useState } from 'react';
import {
  JENIS_BBM_OPTIONS,
  STATUS_OPERASIONAL_META,
  STATUS_OPERASIONAL_OPTIONS,
  STNK_JENIS_KENDARAAN_OPTIONS,
  STNK_MODEL_KENDARAAN_OPTIONS,
  UNHAS_UNIT_KERJA_OPTIONS
} from '../constants/vehicleStandards';

const fieldClass =
  'w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#d6dfec] bg-[#fafcff] text-[13.5px] text-[#0f1d38] placeholder:text-[#94a3b8] focus:outline-none focus:bg-white focus:border-[#2451b8] focus:ring-2 focus:ring-[#2451b8]/15 disabled:opacity-60 transition-colors';

const labelClass = 'block text-[12.5px] font-semibold text-[#182640] mb-1.5';

const CarBadgeIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-4 h-4"
    aria-hidden="true"
  >
    <path d="M5 11.5 6.7 7c.35-.9 1.2-1.5 2.15-1.5h6.3c.95 0 1.8.6 2.15 1.5l1.7 4.5" />
    <rect x="3.5" y="11.5" width="17" height="5.5" rx="1.75" />
    <path d="M6.5 17v1.75M17.5 17v1.75" />
    <circle cx="7.25" cy="14.25" r="0.85" fill="currentColor" stroke="none" />
    <circle cx="16.75" cy="14.25" r="0.85" fill="currentColor" stroke="none" />
  </svg>
);

const DocBadgeIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-4 h-4"
    aria-hidden="true"
  >
    <path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5L14 3.5Z" />
    <path d="M14 3.5v5h5M8.5 13h7M8.5 16.5h4.5" />
  </svg>
);

const ShieldBadgeIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-4 h-4"
    aria-hidden="true"
  >
    <path d="M12 3.5 19.5 6.5v5.5c0 4.6-3.1 7.9-7.5 9.5-4.4-1.6-7.5-4.9-7.5-9.5V6.5L12 3.5Z" />
    <path d="m9.2 12.2 1.9 1.9 3.8-4" />
  </svg>
);

const InfoCircleIcon = ({ className = 'w-4 h-4 shrink-0' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="10" cy="10" r="7.5" />
    <path d="M10 9.2v4.3M10 6.7h.01" />
  </svg>
);

const VehicleFormModal = ({
  isOpen,
  editData,
  vehicleForm,
  setVehicleForm,
  customUnitKerjaMode,
  setCustomUnitKerjaMode,
  savingVehicle,
  errorMsg,
  onClose,
  onSubmit
}) => {
  const dialogRef = useRef(null);
  const bodyScrollRef = useRef(null);
  const titleId = useId();
  const sessionKey = isOpen ? `open-${editData?.id ?? 'new'}` : 'closed';
  const [wizardState, setWizardState] = useState({
    sessionKey: 'closed',
    step: 1,
    validationError: ''
  });
  const step = wizardState.sessionKey === sessionKey ? wizardState.step : 1;
  const stepValidationError =
    wizardState.sessionKey === sessionKey ? wizardState.validationError : '';

  const setStep = (nextStep) =>
    setWizardState((prev) => ({
      sessionKey,
      step: nextStep,
      validationError: prev.sessionKey === sessionKey ? prev.validationError : ''
    }));

  const setStepValidationError = (nextError) =>
    setWizardState((prev) => ({
      sessionKey,
      step: prev.sessionKey === sessionKey ? prev.step : 1,
      validationError: nextError
    }));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  }, [step]);

  const validateStepOne = () => {
    const plate = (vehicleForm.nomor_polisi || '').trim();
    const merek = (vehicleForm.merek_type || '').trim();
    const jenis = (vehicleForm.jenis_kendaraan || '').trim();

    if (!plate) {
      setStepValidationError('Nomor Polisi wajib diisi sebelum melanjutkan ke tahap Jatuh Tempo.');
      document.getElementById('veh-nopol')?.focus();
      return false;
    }
    if (!merek) {
      setStepValidationError('Merek / Type wajib diisi sebelum melanjutkan ke tahap Jatuh Tempo.');
      document.getElementById('veh-merek')?.focus();
      return false;
    }
    if (!jenis) {
      setStepValidationError('Jenis Kendaraan (Nomenklatur STNK) wajib dipilih sebelum melanjutkan.');
      document.getElementById('veh-jenis')?.focus();
      return false;
    }
    setStepValidationError('');
    return true;
  };

  const handleGoToStepTwo = () => {
    if (!validateStepOne()) return;
    setStep(2);
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (step === 1) {
      handleGoToStepTwo();
      return;
    }
    if (!validateStepOne()) {
      setStep(1);
      return;
    }
    onSubmit(e);
  };

  const hasLegacyJenis = Boolean(
    vehicleForm.jenis_kendaraan &&
      !STNK_JENIS_KENDARAAN_OPTIONS.includes(vehicleForm.jenis_kendaraan)
  );
  const hasLegacyModel = Boolean(
    vehicleForm.model && !STNK_MODEL_KENDARAAN_OPTIONS.includes(vehicleForm.model)
  );
  const maxManufactureYear = new Date().getFullYear() + 1;
  const activeOpOption =
    STATUS_OPERASIONAL_OPTIONS.find((opt) => opt.value === (vehicleForm.status_operasional || 'AKTIF')) ||
    STATUS_OPERASIONAL_OPTIONS[0];
  const activeOpMeta =
    STATUS_OPERASIONAL_META[vehicleForm.status_operasional || 'AKTIF'] || STATUS_OPERASIONAL_META.AKTIF;
  const combinedError = stepValidationError || errorMsg;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (savingVehicle) return;
        onClose();
      }}
      className="m-0 sm:m-auto p-0 w-full max-w-full h-dvh max-h-dvh sm:w-[calc(100%-2rem)] sm:max-w-[920px] sm:h-auto sm:max-h-[92dvh] rounded-none sm:rounded-[22px] border-0 sm:border sm:border-[#dfe7f3] bg-white shadow-2xl overflow-hidden backdrop:bg-[#09152f]/50 backdrop:backdrop-blur-[2px]"
    >
      {isOpen && (
        <div className="flex flex-col h-dvh sm:h-auto sm:max-h-[92dvh] bg-[#f8fafd]">
          {/* Header */}
          <div className="px-5 pt-5 pb-4 sm:px-7 sm:pt-6 sm:pb-4 bg-white border-b border-[#e9eff8] shrink-0">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#1f4bb3]">
                Master Kendaraan / {editData ? 'Edit' : 'Tambah'}
              </span>

              <div className="flex items-center gap-2 shrink-0">
                {(vehicleForm.nomor_polisi || '').trim() && (
                  <span className="px-3 py-1 rounded-full bg-[#edf3ff] text-[#1f4bb3] text-[11.5px] font-bold uppercase tracking-wide">
                    No. Polisi &middot; {vehicleForm.nomor_polisi.trim()}
                  </span>
                )}
                <button
                  type="button"
                  disabled={savingVehicle}
                  onClick={onClose}
                  aria-label="Tutup modal kendaraan"
                  className="hidden sm:inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#f4f7fc] border border-[#d6dfec] text-[12.5px] font-semibold text-[#334155] transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8]"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="w-3.5 h-3.5"
                    aria-hidden="true"
                  >
                    <path d="M5.5 5.5 14.5 14.5M14.5 5.5l-9 9" />
                  </svg>
                  <span>Tutup</span>
                </button>
              </div>
            </div>

            <h1
              id={titleId}
              className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-[#0f1d38] tracking-[-0.02em] leading-tight"
            >
              {editData ? 'Edit Data Kendaraan Dinas' : 'Tambah Data Kendaraan Dinas'}
            </h1>
            <p className="mt-1 text-[13px] sm:text-[13.5px] text-[#55657d] leading-relaxed">
              Kelola atribut aset BMN, alokasi unit kerja, dan identitas legalitas STNK kendaraan dinas.
            </p>
          </div>

          <form onSubmit={handleFormSubmit} noValidate className="flex flex-col flex-1 min-h-0">
            {/* Scrollable Body */}
            <div ref={bodyScrollRef} className="flex-1 overflow-y-auto px-5 py-4 sm:px-7 sm:py-5">
              {/* 2-Step Switcher Bar */}
              <div
                role="tablist"
                aria-label="Tahap formulir kendaraan"
                className="p-1 rounded-xl bg-[#edf2fa] grid grid-cols-2 gap-1 mb-3.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={step === 1}
                  disabled={savingVehicle}
                  onClick={() => {
                    setStepValidationError('');
                    setStep(1);
                  }}
                  className={`cursor-pointer flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
                    step === 1
                      ? 'bg-[#1f4bb3] text-white shadow-xs'
                      : 'text-[#182640] hover:bg-white/60'
                  }`}
                >
                  {step === 2 ? (
                    <span className="w-6 h-6 rounded-full bg-white text-[#10b981] inline-flex items-center justify-center shrink-0 shadow-2xs">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-3.5 h-3.5"
                        aria-hidden="true"
                      >
                        <path d="m4.5 10.5 3.5 3.5 7.5-8" />
                      </svg>
                    </span>
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-white/20 text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                      01
                    </span>
                  )}
                  <span className="truncate">Data kendaraan</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={step === 2}
                  disabled={savingVehicle}
                  onClick={handleGoToStepTwo}
                  className={`cursor-pointer flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2451b8] ${
                    step === 2
                      ? 'bg-[#1f4bb3] text-white shadow-xs'
                      : 'text-[#334155] hover:bg-white/60'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full text-[11px] font-bold inline-flex items-center justify-center shrink-0 ${
                      step === 2
                        ? 'bg-white/20 text-white'
                        : 'bg-[#dce7fb] text-[#1f4bb3]'
                    }`}
                  >
                    02
                  </span>
                  <span className="truncate">Jatuh tempo</span>
                </button>
              </div>

              {combinedError && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl bg-[#fef2f2] border border-[#fecaca] px-4 py-3 text-[13px] text-[#991b1b] flex items-start gap-2.5"
                >
                  <InfoCircleIcon className="w-4 h-4 shrink-0 mt-0.5 text-[#dc2626]" />
                  <div>
                    <p className="font-bold">Perhatian</p>
                    <p className="mt-0.5">{combinedError}</p>
                  </div>
                </div>
              )}

              {/* STEP 1: DATA KENDARAAN */}
              {step === 1 && (
                <div>
                  <p className="text-[12px] text-[#64748b] mb-3.5">
                    Kolom bertanda <span className="text-[#dc2626] font-bold">*</span> wajib diisi.
                  </p>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-start">
                    {/* Card 1: Informasi Operasional & Aset */}
                    <section className="bg-white rounded-2xl border border-[#e3eaf5] p-4 sm:p-5 space-y-3.5 shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
                      <div className="flex items-center gap-2.5 pb-1">
                        <span className="w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center shrink-0">
                          <CarBadgeIcon />
                        </span>
                        <h2 className="text-[15px] font-bold text-[#0f1d38]">
                          Informasi operasional &amp; aset
                        </h2>
                      </div>

                      <div>
                        <label htmlFor="veh-nopol" className={labelClass}>
                          Nomor Polisi <span className="text-[#dc2626]">*</span>
                        </label>
                        <input
                          id="veh-nopol"
                          type="text"
                          autoFocus
                          required
                          maxLength={30}
                          disabled={savingVehicle}
                          className={`${fieldClass} uppercase font-semibold tracking-wide`}
                          value={vehicleForm.nomor_polisi}
                          onChange={(e) => {
                            setStepValidationError('');
                            setVehicleForm({
                              ...vehicleForm,
                              nomor_polisi: e.target.value.toUpperCase()
                            });
                          }}
                          placeholder="DD 1234 XX"
                        />
                        <p className="text-[11.5px] text-[#64748b] mt-1">
                          Huruf kapital otomatis; duplikat lintas spasi ditolak (contoh: DD 1234 XX).
                        </p>
                      </div>

                      <div>
                        <label htmlFor="veh-merek" className={labelClass}>
                          Merek / Type <span className="text-[#dc2626]">*</span>
                        </label>
                        <input
                          id="veh-merek"
                          type="text"
                          required
                          maxLength={100}
                          disabled={savingVehicle}
                          className={fieldClass}
                          value={vehicleForm.merek_type}
                          onChange={(e) => {
                            setStepValidationError('');
                            setVehicleForm({ ...vehicleForm, merek_type: e.target.value });
                          }}
                          placeholder="Toyota Innova Reborn 2.0 G"
                        />
                      </div>

                      <div>
                        <label htmlFor="veh-jenis" className={labelClass}>
                          Jenis Kendaraan (Nomenklatur STNK) <span className="text-[#dc2626]">*</span>
                        </label>
                        <select
                          id="veh-jenis"
                          required
                          disabled={savingVehicle}
                          className={`${fieldClass} cursor-pointer`}
                          value={vehicleForm.jenis_kendaraan}
                          onChange={(e) => {
                            setStepValidationError('');
                            setVehicleForm({ ...vehicleForm, jenis_kendaraan: e.target.value });
                          }}
                        >
                          <option value="">-- Pilih Jenis Sesuai STNK --</option>
                          {hasLegacyJenis && (
                            <option value={vehicleForm.jenis_kendaraan}>
                              {vehicleForm.jenis_kendaraan}
                            </option>
                          )}
                          {STNK_JENIS_KENDARAAN_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                        {hasLegacyJenis && (
                          <p className="text-[11.5px] text-[#64748b] mt-1">
                            Data lama. Pilih jenis sesuai nomenklatur STNK jika tersedia.
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="veh-tahun" className={labelClass}>
                            Tahun Pembuatan
                          </label>
                          <input
                            id="veh-tahun"
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            disabled={savingVehicle}
                            className={`${fieldClass} tabular-nums`}
                            value={vehicleForm.tahun_pembuatan || ''}
                            onChange={(e) =>
                              setVehicleForm({
                                ...vehicleForm,
                                tahun_pembuatan: e.target.value.replace(/\D/g, '').slice(0, 4)
                              })
                            }
                            placeholder={`1970–${maxManufactureYear}`}
                          />
                        </div>

                        <div>
                          <label htmlFor="veh-bbm" className={labelClass}>
                            Jenis BBM
                          </label>
                          <select
                            id="veh-bbm"
                            disabled={savingVehicle}
                            className={`${fieldClass} cursor-pointer`}
                            value={vehicleForm.jenis_bbm || ''}
                            onChange={(e) =>
                              setVehicleForm({ ...vehicleForm, jenis_bbm: e.target.value })
                            }
                          >
                            <option value="">Pilih BBM</option>
                            {JENIS_BBM_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="veh-kode-aset" className={labelClass}>
                          Kode Aset / Inventaris BMN
                        </label>
                        <input
                          id="veh-kode-aset"
                          type="text"
                          maxLength={60}
                          disabled={savingVehicle}
                          className={`${fieldClass} uppercase font-mono`}
                          value={vehicleForm.kode_aset || ''}
                          onChange={(e) =>
                            setVehicleForm({
                              ...vehicleForm,
                              kode_aset: e.target.value.toUpperCase()
                            })
                          }
                          placeholder="Contoh: BMN-UH-2022-001"
                        />
                      </div>

                      <div>
                        <label htmlFor="veh-unit-kerja" className={labelClass}>
                          Unit Kerja / Fakultas (Alokasi Aset)
                        </label>
                        <select
                          id="veh-unit-kerja"
                          disabled={savingVehicle}
                          className={`${fieldClass} cursor-pointer`}
                          value={customUnitKerjaMode ? '__CUSTOM__' : vehicleForm.unit_kerja || ''}
                          onChange={(e) => {
                            if (e.target.value === '__CUSTOM__') {
                              setCustomUnitKerjaMode(true);
                              setVehicleForm({ ...vehicleForm, unit_kerja: '' });
                            } else {
                              setCustomUnitKerjaMode(false);
                              setVehicleForm({ ...vehicleForm, unit_kerja: e.target.value });
                            }
                          }}
                        >
                          <option value="">Pilih Unit Kerja / Fakultas</option>
                          {UNHAS_UNIT_KERJA_OPTIONS.map((unit) => (
                            <option key={unit} value={unit}>
                              {unit}
                            </option>
                          ))}
                          <option value="__CUSTOM__">+ Unit Kerja Lainnya (Ketik Manual)</option>
                        </select>
                        {customUnitKerjaMode && (
                          <input
                            type="text"
                            maxLength={120}
                            disabled={savingVehicle}
                            aria-label="Nama Unit Kerja Manual"
                            className={`${fieldClass} mt-2`}
                            value={vehicleForm.unit_kerja || ''}
                            onChange={(e) =>
                              setVehicleForm({ ...vehicleForm, unit_kerja: e.target.value })
                            }
                            placeholder="Ketik nama biro, direktorat, atau unit kerja..."
                          />
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="veh-sopir" className={labelClass}>
                            Pengguna / Nama Sopir
                          </label>
                          <input
                            id="veh-sopir"
                            type="text"
                            maxLength={120}
                            disabled={savingVehicle}
                            className={fieldClass}
                            value={vehicleForm.nama_sopir || ''}
                            onChange={(e) =>
                              setVehicleForm({ ...vehicleForm, nama_sopir: e.target.value })
                            }
                            placeholder="Nama Pengguna / Sopir"
                          />
                        </div>

                        <div>
                          <label htmlFor="veh-status-op" className={labelClass}>
                            Status Operasional <span className="text-[#dc2626]">*</span>
                          </label>
                          <select
                            id="veh-status-op"
                            required
                            disabled={savingVehicle}
                            className={`${fieldClass} cursor-pointer`}
                            value={vehicleForm.status_operasional || 'AKTIF'}
                            onChange={(e) =>
                              setVehicleForm({
                                ...vehicleForm,
                                status_operasional: e.target.value
                              })
                            }
                          >
                            {STATUS_OPERASIONAL_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </section>

                    {/* Card 2: Identitas Legal (STNK) */}
                    <section className="bg-white rounded-2xl border border-[#e3eaf5] p-4 sm:p-5 space-y-3.5 shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
                      <div className="flex items-center gap-2.5 pb-1">
                        <span className="w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center shrink-0">
                          <DocBadgeIcon />
                        </span>
                        <h2 className="text-[15px] font-bold text-[#0f1d38]">
                          Identitas legal (STNK)
                        </h2>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="veh-model" className={labelClass}>
                            Model (Bentuk Bodi STNK)
                          </label>
                          <select
                            id="veh-model"
                            disabled={savingVehicle}
                            className={`${fieldClass} cursor-pointer`}
                            value={vehicleForm.model || ''}
                            onChange={(e) =>
                              setVehicleForm({ ...vehicleForm, model: e.target.value })
                            }
                          >
                            <option value="">Pilih model</option>
                            {hasLegacyModel && (
                              <option value={vehicleForm.model}>
                                {vehicleForm.model} (Data Lama)
                              </option>
                            )}
                            {STNK_MODEL_KENDARAAN_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label htmlFor="veh-warna" className={labelClass}>
                            Warna
                          </label>
                          <input
                            id="veh-warna"
                            type="text"
                            maxLength={60}
                            disabled={savingVehicle}
                            className={fieldClass}
                            value={vehicleForm.warna || ''}
                            onChange={(e) =>
                              setVehicleForm({ ...vehicleForm, warna: e.target.value })
                            }
                            placeholder="Misal: Hitam Metalik"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="veh-cc" className={labelClass}>
                            Isi Silinder (Angka Murni)
                          </label>
                          <div className="relative">
                            <input
                              id="veh-cc"
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              disabled={savingVehicle}
                              className={`${fieldClass} pr-10 font-mono`}
                              value={
                                vehicleForm.isi_silinder !== undefined &&
                                vehicleForm.isi_silinder !== null
                                  ? vehicleForm.isi_silinder
                                  : ''
                              }
                              onChange={(e) =>
                                setVehicleForm({
                                  ...vehicleForm,
                                  isi_silinder: e.target.value.replace(/\D/g, '').slice(0, 6)
                                })
                              }
                              placeholder="1500"
                            />
                            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[12.5px] font-semibold text-[#64748b] pointer-events-none">
                              cc
                            </span>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="veh-roda" className={labelClass}>
                            Jumlah Roda (SAMSAT)
                          </label>
                          <select
                            id="veh-roda"
                            disabled={savingVehicle}
                            className={`${fieldClass} cursor-pointer`}
                            value={
                              vehicleForm.jumlah_roda !== undefined &&
                              vehicleForm.jumlah_roda !== null
                                ? vehicleForm.jumlah_roda
                                : 4
                            }
                            onChange={(e) =>
                              setVehicleForm({
                                ...vehicleForm,
                                jumlah_roda: parseInt(e.target.value, 10)
                              })
                            }
                          >
                            <option value={4}>Roda 4 — Mobil / Pick Up</option>
                            <option value={2}>Roda 2 — Sepeda Motor</option>
                            <option value={6}>Roda 6 — Bus / Truk</option>
                            <option value={3}>Roda 3 — Motor Roda Tiga</option>
                            <option value={10}>Roda 10 — Truk Tronton</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="veh-rangka" className={labelClass}>
                          Nomor Rangka
                        </label>
                        <input
                          id="veh-rangka"
                          type="text"
                          maxLength={60}
                          disabled={savingVehicle}
                          className={`${fieldClass} uppercase tracking-wide font-mono`}
                          value={vehicleForm.no_rangka || ''}
                          onChange={(e) =>
                            setVehicleForm({
                              ...vehicleForm,
                              no_rangka: e.target.value.toUpperCase()
                            })
                          }
                          placeholder="MHKW1234..."
                        />
                      </div>

                      <div>
                        <label htmlFor="veh-mesin" className={labelClass}>
                          Nomor Mesin
                        </label>
                        <input
                          id="veh-mesin"
                          type="text"
                          maxLength={60}
                          disabled={savingVehicle}
                          className={`${fieldClass} uppercase tracking-wide font-mono`}
                          value={vehicleForm.no_mesin || ''}
                          onChange={(e) =>
                            setVehicleForm({
                              ...vehicleForm,
                              no_mesin: e.target.value.toUpperCase()
                            })
                          }
                          placeholder="1TR1234..."
                        />
                      </div>

                      <div className="rounded-xl bg-[#fff8eb] border border-[#fde6bc] px-3.5 py-2.5 text-[12px] text-[#854d0e] flex items-start gap-2.5 leading-relaxed">
                        <InfoCircleIcon className="w-4 h-4 shrink-0 mt-0.5 text-[#b45309]" />
                        <span>
                          Warna, isi silinder, nomor rangka, dan nomor mesin diperlukan untuk
                          mencetak surat SAMSAT.
                        </span>
                      </div>
                    </section>
                  </div>
                </div>
              )}

              {/* STEP 2: JATUH TEMPO */}
              {step === 2 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-start">
                  {/* Card 1: Ringkasan Kendaraan */}
                  <section className="bg-white rounded-2xl border border-[#e3eaf5] p-4 sm:p-5 shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
                    <div className="flex items-center gap-2.5 mb-3">
                      <span className="w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center shrink-0">
                        <CarBadgeIcon />
                      </span>
                      <h2 className="text-[15px] font-bold text-[#0f1d38]">
                        {editData ? 'Kendaraan yang diedit' : 'Kendaraan yang ditambahkan'}
                      </h2>
                    </div>

                    <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-[#eef2f8]">
                      <span className="text-[22px] font-bold text-[#0f1d38] uppercase tracking-tight">
                        {(vehicleForm.nomor_polisi || '').trim() || '–'}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11.5px] font-bold border whitespace-nowrap ${activeOpMeta.badge}`}
                      >
                        {activeOpOption.label}
                      </span>
                    </div>

                    <div className="mt-3 space-y-2.5 text-[13px]">
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-[#55657d] shrink-0">Merek / Type</span>
                        <span className="font-bold text-[#0f1d38] text-right uppercase">
                          {(vehicleForm.merek_type || '').trim() || '–'}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-[#55657d] shrink-0">Jenis Kendaraan</span>
                        <span className="font-bold text-[#0f1d38] text-right uppercase">
                          {(vehicleForm.jenis_kendaraan || '').trim() || '–'}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-[#55657d] shrink-0">Pengguna / Nama Sopir</span>
                        <span className="font-bold text-[#0f1d38] text-right uppercase">
                          {(vehicleForm.nama_sopir || '').trim() || '–'}
                        </span>
                      </div>
                    </div>
                  </section>

                  {/* Card 2: Jatuh Tempo Pajak & STNK */}
                  <section className="bg-white rounded-2xl border border-[#e3eaf5] p-4 sm:p-5 space-y-4 shadow-[0_1px_3px_rgba(15,29,56,0.03)]">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-[#edf3ff] text-[#1f4bb3] inline-flex items-center justify-center shrink-0">
                          <ShieldBadgeIcon />
                        </span>
                        <h2 className="text-[15px] font-bold text-[#0f1d38]">
                          Jatuh tempo pajak &amp; STNK
                        </h2>
                      </div>
                      <p className="text-[12.5px] text-[#55657d] mt-2 leading-relaxed">
                        Tanggal yang diisi akan terhubung otomatis ke menu Legalitas.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label htmlFor="veh-tgl-pajak" className={labelClass}>
                          Jatuh Tempo Pajak (1 Tahunan)
                        </label>
                        <input
                          id="veh-tgl-pajak"
                          type="date"
                          disabled={savingVehicle}
                          className={fieldClass}
                          value={vehicleForm.tgl_jatuh_tempo_pajak || ''}
                          onChange={(e) =>
                            setVehicleForm({
                              ...vehicleForm,
                              tgl_jatuh_tempo_pajak: e.target.value
                            })
                          }
                        />
                      </div>

                      <div>
                        <label htmlFor="veh-tgl-stnk" className={labelClass}>
                          Masa Berlaku STNK (5 Tahunan)
                        </label>
                        <input
                          id="veh-tgl-stnk"
                          type="date"
                          disabled={savingVehicle}
                          className={fieldClass}
                          value={vehicleForm.tgl_jatuh_tempo_stnk || ''}
                          onChange={(e) =>
                            setVehicleForm({
                              ...vehicleForm,
                              tgl_jatuh_tempo_stnk: e.target.value
                            })
                          }
                        />
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#eef4ff] border border-[#d6e4ff] px-3.5 py-3 text-[12px] text-[#1e3a8a] flex items-start gap-2.5 leading-relaxed">
                      <InfoCircleIcon className="w-4 h-4 shrink-0 mt-0.5 text-[#1f4bb3]" />
                      <span>
                        Status legalitas (Aktif / Peringatan H-30 / Expired) dihitung otomatis
                        dari tanggal terdekat.
                      </span>
                    </div>
                  </section>
                </div>
              )}
            </div>

            {/* Sticky Footer */}
            <div className="px-5 py-3.5 sm:px-7 sm:py-4 bg-white border-t border-[#e6ecf5] flex items-center justify-between gap-3 shrink-0">
              <span className="hidden sm:inline text-[12.5px] font-medium text-[#64748b]">
                Tahap {step} dari 2 &middot; {step === 1 ? 'Data kendaraan' : 'Jatuh tempo'}
              </span>

              <div className="flex items-center justify-end gap-2.5 w-full sm:w-auto">
                {step === 1 ? (
                  <>
                    <button
                      type="button"
                      disabled={savingVehicle}
                      onClick={onClose}
                      className="cursor-pointer min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#334155] border border-[#d6dfec] text-[13.5px] font-semibold transition-colors disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={savingVehicle}
                      onClick={handleGoToStepTwo}
                      className="cursor-pointer flex-1 sm:flex-none min-h-[42px] px-5 py-2 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] active:bg-[#15347d] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)] transition-colors disabled:opacity-60"
                    >
                      <span>Lanjut ke Jatuh Tempo</span>
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-4 h-4"
                        aria-hidden="true"
                      >
                        <path d="M4.5 10h11M11 5.5 15.5 10 11 14.5" />
                      </svg>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={savingVehicle}
                      onClick={onClose}
                      className="hidden sm:inline-flex cursor-pointer items-center justify-center min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#334155] border border-[#d6dfec] text-[13.5px] font-semibold transition-colors disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={savingVehicle}
                      onClick={() => setStep(1)}
                      className="cursor-pointer min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#f4f7fc] text-[#182640] border border-[#d6dfec] text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-3.5 h-3.5"
                        aria-hidden="true"
                      >
                        <path d="M15.5 10h-11M9 5.5 4.5 10 9 14.5" />
                      </svg>
                      <span>Kembali</span>
                    </button>
                    <button
                      type="submit"
                      disabled={savingVehicle}
                      className="cursor-pointer flex-1 sm:flex-none min-h-[42px] px-5 py-2 rounded-xl bg-[#1f4bb3] hover:bg-[#193d94] active:bg-[#15347d] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(31,75,179,0.55)] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-4 h-4"
                        aria-hidden="true"
                      >
                        <path d="m4.5 10.5 3.5 3.5 7.5-8" />
                      </svg>
                      <span>{savingVehicle ? 'Menyimpan...' : 'Simpan Kendaraan'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </form>
        </div>
      )}
    </dialog>
  );
};

export default VehicleFormModal;
