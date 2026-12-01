import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '../context/AuthContext';

const BudgetWidget = () => {
  const [data, setData] = useState({ totalBudget: 0, vehicleCount: 0, details: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchBudget = async () => {
      try {
        const res = await axios.get(`${API}/analytics/budget-proyeksi`);
        setData(res.data);
      } catch (err) {
        console.error('Gagal memuat proyeksi anggaran', err);
      } finally {
        setLoading(false);
      }
    };
    fetchBudget();
  }, []);

  if (loading) {
    return <div className="animate-pulse bg-blue-50 p-4 rounded-lg">Memuat analitik anggaran...</div>;
  }

  if (data.vehicleCount === 0) {
    return null;
  }

  return (
    <div className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white p-4 sm:p-6 rounded-xl shadow-lg mb-4 sm:mb-6 flex flex-row items-center justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-blue-100 text-[11px] sm:text-sm font-bold tracking-wider uppercase mb-1">
          Proyeksi Anggaran Pajak Bulan Depan
        </h3>
        <p className="text-2xl sm:text-3xl font-extrabold tracking-tight break-words">
          Rp {data.totalBudget.toLocaleString('id-ID')}
        </p>
        <p className="text-xs sm:text-sm mt-1 text-blue-200">
          Diperlukan untuk {data.vehicleCount} kendaraan yang jatuh tempo.
        </p>
      </div>
      <div className="text-2xl sm:text-3xl opacity-60 hover:opacity-100 transition-opacity cursor-default shrink-0">
        📊
      </div>
    </div>
  );
};

export default BudgetWidget;
