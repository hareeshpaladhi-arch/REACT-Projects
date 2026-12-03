
import { useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate
} from "react-router-dom";

import Sidebar from "./pages/Sidebar";
import Dashboard from "./pages/Dashboard";
import AdminDashboard from "./pages/AdminDashboard";
import Timesheet from "./pages/Timesheet";
import ApplyLeave from "./pages/ApplyLeave";
import Approvals from "./pages/Approvals";
import Holidays from "./pages/Holidays";
import Login from "./pages/Login";
import ChangePassword from "./pages/ChangePassword";

import "./App.css";

function isAdminEmployee() {
  try {
    const employee = JSON.parse(
      localStorage.getItem("currentEmployee") || "{}"
    );
    return String(employee.role || "").trim().toLowerCase() === "admin";
  } catch (error) {
    console.error("Unable to read employee role:", error);
    return false;
  }
}

// Protect dashboard routes
function ProtectedRoute({ children, requiresPasswordChange = false }) {
  const authToken = localStorage.getItem("authToken");
  const mustChangePassword =
    localStorage.getItem("mustChangePassword") === "true";

  if (!authToken) {
    return <Navigate to="/login" replace />;
  }

  if (mustChangePassword !== requiresPasswordChange) {
    return (
      <Navigate
        to={mustChangePassword ? "/change-password" : "/dashboard"}
        replace
      />
    );
  }

  return children;
}

// Main application with Sidebar
function MainApp() {
  const [activeMenu, setActiveMenu] = useState("Dashboard");
  const [isAdmin] = useState(isAdminEmployee);
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem("authToken");
    localStorage.removeItem("mustChangePassword");
    sessionStorage.clear();

    navigate("/login", { replace: true });
  };

  return (
    <div className="app-layout">

      <Sidebar
        activeMenu={activeMenu}
        onMenuClick={setActiveMenu}
        onLogout={handleLogout}
      />

      <main className="app-main">

        {activeMenu === "Dashboard" && (
          isAdmin ? <AdminDashboard /> : <Dashboard />
        )}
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

// Application routes
export default function App() {
  return (
    <BrowserRouter>
      <Routes>

        {/* Default Login Page */}
        <Route
          path="/"
          element={<Navigate to="/login" replace />}
        />

        {/* Login */}
        <Route
          path="/login"
          element={
            localStorage.getItem("authToken") ? (
              <Navigate
                to={
                  localStorage.getItem("mustChangePassword") === "true"
                    ? "/change-password"
                    : "/dashboard"
                }
                replace
              />
            ) : (
              <Login />
            )
          }
        />

        <Route
          path="/change-password"
          element={
            <ProtectedRoute requiresPasswordChange>
              <ChangePassword />
            </ProtectedRoute>
          }
        />

        {/* Protected Dashboard + Sidebar */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <MainApp />
            </ProtectedRoute>
          }
        />

        {/* Invalid routes */}
        <Route
          path="*"
          element={<Navigate to="/login" replace />}
        />

      </Routes>
    </BrowserRouter>
  );
}
