import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AuthGuard } from './components/AuthGuard';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { SaasIdeas } from './pages/SaasIdeas';
import { DrakkarCRM } from './pages/DrakkarCRM';
import { Financeiro } from './pages/Financeiro';
import { GED } from './pages/GED';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<AuthGuard />}>
            <Route element={<Layout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/saas" element={<SaasIdeas />} />
              <Route path="/drakkar" element={<DrakkarCRM />} />
              <Route path="/financeiro" element={<Financeiro />} />
              <Route path="/ged" element={<GED />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;