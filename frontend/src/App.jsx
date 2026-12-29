import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import LoadingScreen from './components/LoadingScreen'
import { useAuth } from './context/AuthContext'
import { ChatbotProvider } from './context/ChatbotContext'

const LandingPage = lazy(() => import('./pages/LandingPage'))
const DemoPage = lazy(() => import('./pages/DemoPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'))
const SetupPage = lazy(() => import('./pages/SetupPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const UploadPage = lazy(() => import('./pages/UploadPage'))
const JurnalPage = lazy(() => import('./pages/JurnalPage'))
const BukuBesarPage = lazy(() => import('./pages/BukuBesarPage'))
const AkunPage = lazy(() => import('./pages/AkunPage'))
const LaporanPage = lazy(() => import('./pages/LaporanPage'))
const TutupBukuPage = lazy(() => import('./pages/TutupBukuPage'))
const PajakPage = lazy(() => import('./pages/PajakPage'))
const SptPage = lazy(() => import('./pages/SptPage'))
const FeedbackPage = lazy(() => import('./pages/FeedbackPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const AdminFeedbackPage = lazy(() => import('./pages/AdminFeedbackPage'))
const NotifAdminPage = lazy(() => import('./pages/NotifAdminPage'))
const KnowledgePage = lazy(() => import('./pages/KnowledgePage'))

function Penjaga({ tampil, children }) {
  const { user, loading } = useAuth()
  if (loading) return <LoadingScreen />
  const tujuan = !user ? '/login' : user.setup_completed ? '/dashboard' : '/setup'
  const boleh = {
    tamu: !user,
    setup: user && !user.setup_completed,
    aplikasi: user?.setup_completed,
    admin: user?.role === 'ADMIN',
  }[tampil]
  return boleh ? children : <Navigate to={tujuan} replace />
}

const tamu = (halaman) => <Penjaga tampil="tamu">{halaman}</Penjaga>
const admin = (halaman) => <Penjaga tampil="admin">{halaman}</Penjaga>

export default function App() {
  return (
    <ChatbotProvider>
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/demo" element={<DemoPage />} />
          <Route path="/login" element={tamu(<LoginPage />)} />
          <Route path="/register" element={tamu(<RegisterPage />)} />
          <Route path="/forgot-password" element={tamu(<ForgotPasswordPage />)} />
          <Route path="/reset-password" element={tamu(<ResetPasswordPage />)} />
          <Route path="/setup" element={<Penjaga tampil="setup"><SetupPage /></Penjaga>} />
          <Route element={<Penjaga tampil="aplikasi"><Layout /></Penjaga>}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/upload" element={<UploadPage />} />
            <Route path="/jurnal" element={<JurnalPage />} />
            <Route path="/buku-besar" element={<BukuBesarPage />} />
            <Route path="/akun" element={<AkunPage />} />
            <Route path="/laporan" element={<LaporanPage />} />
            <Route path="/tutup-buku" element={<TutupBukuPage />} />
            <Route path="/pajak" element={<PajakPage />} />
            <Route path="/spt" element={<SptPage />} />
            <Route path="/feedback" element={<FeedbackPage />} />
            <Route path="/chatbot" element={<Navigate to="/dashboard" replace />} />
            <Route path="/admin" element={admin(<AdminPage />)} />
            <Route path="/admin/feedback" element={admin(<AdminFeedbackPage />)} />
            <Route path="/notif-admin" element={admin(<NotifAdminPage />)} />
            <Route path="/knowledge" element={admin(<KnowledgePage />)} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ChatbotProvider>
  )
}
