import {
  BarChart3, BookOpen, Calculator, Database, FileInput, FileText, Gauge, Library,
  LockKeyhole, MessageSquareText, NotebookPen, Send, ShieldCheck,
} from 'lucide-react'

export const MENU = [
  { items: [{ to: '/dashboard', label: 'Ringkasan', icon: Gauge, kata: 'dashboard beranda saldo kas' }] },
  {
    label: 'Pembukuan',
    items: [
      { to: '/upload', label: 'Masukkan bukti', icon: FileInput, kata: 'upload unggah csv excel pdf berkas nota' },
      { to: '/jurnal', label: 'Jurnal', icon: NotebookPen, kata: 'transaksi debit kredit penyesuaian penyusutan' },
      { to: '/buku-besar', label: 'Buku besar', icon: Library, kata: 'mutasi saldo berjalan akun' },
      { to: '/akun', label: 'Daftar akun', icon: BookOpen, kata: 'coa chart of accounts kode' },
    ],
  },
  {
    label: 'Laporan',
    items: [
      { to: '/laporan', label: 'Laporan keuangan', icon: BarChart3, kata: 'neraca saldo laba rugi posisi keuangan calk ekspor' },
      { to: '/tutup-buku', label: 'Tutup buku', icon: LockKeyhole, kata: 'akhir tahun laba ditahan kunci' },
    ],
  },
  {
    label: 'Pajak',
    items: [
      { to: '/pajak', label: 'Hitung pajak', icon: Calculator, kata: 'pph final umkm ppn kalkulator' },
      { to: '/spt', label: 'SPT Tahunan', icon: FileText, kata: 'orang pribadi kertas kerja karyawan usaha' },
    ],
  },
]

export const MENU_ADMIN = {
  label: 'Admin',
  items: [
    { to: '/admin', label: 'Pengguna & sistem', icon: ShieldCheck, kata: 'admin user kesehatan' },
    { to: '/admin/feedback', label: 'Pesan masuk', icon: MessageSquareText, kata: 'feedback komplain balas' },
    { to: '/notif-admin', label: 'Kirim notifikasi', icon: Send, kata: 'pengumuman ringkasan bulanan' },
    { to: '/knowledge', label: 'Sumber jawaban', icon: Database, kata: 'knowledge base asisten aturan' },
  ],
}

export const menuUntuk = (user) => (user?.role === 'ADMIN' ? [...MENU, MENU_ADMIN] : MENU)
