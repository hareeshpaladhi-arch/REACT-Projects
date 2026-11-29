
import React from "react";

import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate
} from "react-router-dom";

import {
  AuthProvider,
  useAuth
} from "./AuthContext";

import Sidebar from "./pages/Sidebar";
import Dashboard from "./pages/Dashboard";
import Timesheet from "./pages/Timesheet";
import ApplyLeave from "./pages/ApplyLeave";
import Approvals from "./pages/Approvals";
import Holidays from "./pages/Holidays";
import Login from "./pages/Login";
import ChangePassword from "./pages/ChangePassword";

import "./App.css";

function isPasswordChangeRequired(employee) {
  if (!employee) return false;

  const value = employee.mustChangePassword;

  return (
    value === true ||
    value === 1 ||
    String(value).toLowerCase() === "true" ||
    String(value) === "1"
  );
}

// Protected Route
function ProtectedRoute({ children }) {
  const { employee, authLoading } = useAuth();

  if (authLoading) return null;

  if (!employee) {
    return <Navigate to="/login" replace />;
  }

  if (isPasswordChangeRequired(employee)) {
    return <Navigate to="/change-password" replace />;
  }

  return children;
}

// Main Application
function MainApp() {
  const [activeMenu, setActiveMenu] = React.useState("Dashboard");

  const navigate = useNavigate();
  const { logout } = useAuth();

  const handleLogout = async () => {
    try {
      await fetch(
        "http://localhost:8082/api/worksync/auth/logout",
        {
          method: "POST",
          credentials: "include"
        }
      );
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      await logout();
      navigate("/login", { replace: true });
    }
  };

  return (
    <div className="app-layout">

      <Sidebar
        activeMenu={activeMenu}
        onMenuClick={setActiveMenu}
        onLogout={handleLogout}
      />

      <main className="app-main">

        {activeMenu === "Dashboard" && <Dashboard />}

        {activeMenu === "Timesheet" && <Timesheet />}

        {activeMenu === "Apply Leave" && <ApplyLeave />}

        {activeMenu === "Approvals" && <Approvals />}

        {activeMenu === "Holidays" && <Holidays />}

        {![
          "Dashboard",
          "Timesheet",
          "Apply Leave",
          "Approvals",
          "Holidays"
        ].includes(activeMenu) && (
          <div className="page-placeholder">
            <h2>{activeMenu}</h2>
            <p>This section is ready for implementation.</p>
          </div>
        )}

      </main>
    </div>
  );
}

// Application Routes
function AppRoutes() {
  const { employee, authLoading } = useAuth();

  // Don't render a processing page.
  if (authLoading) return null;

  const authenticated = !!employee;

  const defaultRoute = authenticated
    ? (
        isPasswordChangeRequired(employee)
          ? "/change-password"
          : "/dashboard"
      )
    : "/login";

  return (
    <Routes>

      <Route
        path="/"
        element={<Navigate to={defaultRoute} replace />}
      />

      <Route
        path="/login"
        element={
          authenticated
            ? <Navigate to={defaultRoute} replace />
            : <Login />
        }
      />

      <Route
        path="/change-password"
        element={
          authenticated
            ? <ChangePassword />
            : <Navigate to="/login" replace />
        }
      />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <MainApp />
          </ProtectedRoute>
        }
      />

      <Route
        path="*"
        element={<Navigate to={defaultRoute} replace />}
      />

    </Routes>
  );
}

// Root Application
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
