import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Register from './pages/Register';
import DashboardLayout from './components/DashboardLayout';
import AdminDashboard from './pages/AdminDashboard';
import StudentDashboard from './pages/StudentDashboard';
import ManageExams from './pages/ManageExams';
import ManageQuestions from './pages/ManageQuestions';
import ProctorLogs from './pages/ProctorLogs';
import ExamPage from './pages/ExamPage';
import ResultPage from './pages/ResultPage';
import ProfilePage from './pages/ProfilePage';
import LiveLeaderboard from './pages/LiveLeaderboard';

function PrivateRoute({ children, role }: { children: React.ReactNode, role?: 'ADMIN' | 'STUDENT' }) {
  const { user, profile, loading } = useAuth();
  
  if (loading) return <div>Loading...</div>;
  if (!user) return <Navigate to="/login" />;
  if (role && profile?.role !== role) {
    return <Navigate to={profile?.role === 'ADMIN' ? '/admin' : '/dashboard'} />;
  }
  
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          
          {/* Exam page - focused layout (Rendered outside DashboardLayout) */}
          <Route path="/exam/:examId" element={<PrivateRoute role="STUDENT"><ExamPage /></PrivateRoute>} />
          
          {/* Main App Layout */}
          <Route path="/" element={<PrivateRoute><DashboardLayout /></PrivateRoute>}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<StudentDashboard />} />
            <Route path="admin" element={<PrivateRoute role="ADMIN"><AdminDashboard /></PrivateRoute>} />
            <Route path="admin/exams" element={<PrivateRoute role="ADMIN"><ManageExams /></PrivateRoute>} />
            <Route path="admin/questions/:examId" element={<PrivateRoute role="ADMIN"><ManageQuestions /></PrivateRoute>} />
            <Route path="admin/proctor-logs" element={<PrivateRoute role="ADMIN"><ProctorLogs /></PrivateRoute>} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="results/:examId" element={<ResultPage />} />
            <Route path="leaderboard/:examId" element={<LiveLeaderboard />} />
          </Route>
        </Routes>
        <Toaster position="top-right" />
      </Router>
    </AuthProvider>
  );
}
