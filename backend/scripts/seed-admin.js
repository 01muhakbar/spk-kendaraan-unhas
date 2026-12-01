const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const bcrypt = require('bcryptjs');
const { sequelize, User } = require('../models');

const seedInitialAdmin = async () => {
  const email = (process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD || '';
  const namaLengkap = (process.env.INITIAL_ADMIN_NAME || 'Administrator Rektorat UNHAS').trim();
  const noHp = (process.env.INITIAL_ADMIN_HP || '081100000000').trim();
  const nipNik = (process.env.INITIAL_ADMIN_NIP || '').trim() || null;

  if (!email || !password) {
    console.error('INITIAL_ADMIN_EMAIL dan INITIAL_ADMIN_PASSWORD wajib diisi di environment.');
    process.exitCode = 1;
    return;
  }

  if (password.length < 8) {
    console.error('INITIAL_ADMIN_PASSWORD minimal 8 karakter.');
    process.exitCode = 1;
    return;
  }

  const existing = await User.findOne({ where: { email } });
  if (existing) {
    console.log(`Akun admin ${email} sudah terdaftar (role: ${existing.role}, status: ${existing.status_akun}).`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await User.create({
    nama_lengkap: namaLengkap,
    email,
    no_hp: noHp,
    nip_nik: nipNik,
    password_hash: passwordHash,
    role: 'ADMIN',
    status_akun: 'ACTIVE'
  });

  console.log(`Akun ADMIN awal (${email}) berhasil dibuat dengan status ACTIVE.`);
};

seedInitialAdmin()
  .catch((err) => {
    console.error('Gagal membuat admin awal:', err.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
