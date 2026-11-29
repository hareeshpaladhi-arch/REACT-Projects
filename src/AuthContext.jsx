
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState
} from "react";

const AuthContext = createContext(null);

const API_BASE_URL = "http://localhost:8082/api/worksync/auth";

const mapEmployee = (employee) => ({
  employeeId: employee.employeeId,
  employeeName: employee.employeeName,
  email: employee.email,
  department: employee.department,
  designation: employee.designation,
  role: employee.role,
  mustChangePassword: employee.mustChangePassword,

  leaveBalance: {
    annual: employee.annualLeave,
    sick: employee.sickLeave,
    casual: employee.casualLeave
  }
});

export function AuthProvider({ children }) {

  const [employee, setEmployee] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Restore session whenever the application starts.
  const restoreAuthentication = useCallback(async () => {

    setAuthLoading(true);

    try {

      const response = await fetch(`${API_BASE_URL}/me`, {
        method: "GET",
        credentials: "include",
        headers: {
          "Content-Type": "application/json"
        }
      });

      if (!response.ok) {
        setEmployee(null);
        return;
      }

      const data = await response.json();

      if (data.success && data.employee) {
        setEmployee(mapEmployee(data.employee));
      } else {
        setEmployee(null);
      }

    } catch (error) {

      console.error("Session restoration failed:", error);
      setEmployee(null);

    } finally {
      setAuthLoading(false);
    }

  }, []);

  useEffect(() => {
    restoreAuthentication();
  }, [restoreAuthentication]);

  // Called after successful login.
  const login = useCallback((employeeData) => {

    setEmployee(
      employeeData.employeeId
        ? employeeData
        : mapEmployee(employeeData)
    );

    setAuthLoading(false);

  }, []);

  // Logout.
  const logout = useCallback(async () => {

    try {

      await fetch(`${API_BASE_URL}/logout`, {
        method: "POST",
        credentials: "include"
      });

    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      setEmployee(null);
      setAuthLoading(false);
    }

  }, []);

  return (
    <AuthContext.Provider
      value={{
        employee,
        login,
        logout,
        authLoading,
        isAuthenticated: Boolean(employee),
        restoreAuthentication
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {

  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider"
    );
  }

  return context;
}
