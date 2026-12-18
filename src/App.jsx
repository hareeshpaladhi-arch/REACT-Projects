
import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useState
} from "react";

import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation
} from "react-router-dom";

import Sidebar from "./pages/Sidebar";
import Login from "./pages/Login";
import ChangePassword from "./pages/ChangePassword";
import PopupProvider from "./components/PopupProvider.jsx";
import GlobalCopilot from "./components/GlobalCopilot.jsx";

import { getTokenExpirationTime } from "./utils/api.js";
import { clearAuthSession } from "./utils/authSession.js";

import {
  loadUserPreferences,
  saveUserPreferences
} from "./utils/userPreferences.js";

import "./App.css";

const Dashboard = lazy(() => import("./pages/Dashboard.jsx"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard.jsx"));
const Timesheet = lazy(() => import("./pages/Timesheet.jsx"));
const ApplyLeave = lazy(() => import("./pages/ApplyLeave.jsx"));
const Approvals = lazy(() => import("./pages/Approvals.jsx"));
const Holidays = lazy(() => import("./pages/Holidays.jsx"));
const Settings = lazy(() => import("./pages/Settings.jsx"));

const IDLE_TIMEOUT_MS = 60 * 60 * 1000;

const ACTIVITY_EVENTS = [
  "keydown",
  "mousedown",
  "mousemove",
  "scroll",
  "touchstart"
];

/* =========================================================
   APPLICATION ERROR BOUNDARY
========================================================= */

class AppErrorBoundary extends Component {
  state = {
    hasError: false
  };

  static getDerivedStateFromError() {
    return {
      hasError: true
    };
  }

  componentDidCatch(error, info) {
    console.error("Application render error:", error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="app-error-screen" role="alert">
        <div>
          <h1>We couldn't load this page</h1>

          <p>
            Reload the app or return to sign in.
            Your session is still protected.
          </p>

          <div className="app-error-actions">
            <button
              type="button"
              onClick={() => window.location.reload()}
            >
              Reload app
            </button>

            <button
              type="button"
              onClick={() => {
                clearAuthSession();
                window.location.replace("/login");
              }}
            >
              Return to sign in
            </button>
          </div>
        </div>
      </main>
    );
  }
}

/* =========================================================
   NETWORK STATUS
========================================================= */

function NetworkStatus() {
  const [isOffline, setIsOffline] = useState(
    () => !navigator.onLine
  );

  const [isRestored, setIsRestored] = useState(false);

  useEffect(() => {
    let restoredTimer;

    const handleOffline = () => {
      window.clearTimeout(restoredTimer);

      setIsRestored(false);
      setIsOffline(true);
    };

    const handleOnline = () => {
      setIsOffline(false);
      setIsRestored(true);

      window.clearTimeout(restoredTimer);

      restoredTimer = window.setTimeout(() => {
        setIsRestored(false);
      }, 4000);
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);

      window.clearTimeout(restoredTimer);
    };
  }, []);

  if (!isOffline && !isRestored) {
    return null;
  }

  return (
    <div
      className={`network-status ${
        isOffline ? "is-offline" : "is-restored"
      }`}
      role="status"
      aria-live="polite"
    >
      {isOffline
        ? "You are offline. Check your connection before retrying."
        : "Connection restored. You can retry your request."}
    </div>
  );
}

/* =========================================================
   AUTHENTICATION SESSION MANAGEMENT
========================================================= */

function AuthSession() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const logoutForExpiredSession = () => {
      if (!localStorage.getItem("authToken")) {
        return;
      }

      clearAuthSession();

      navigate("/login", {
        replace: true,
        state: {
          sessionExpired: true
        }
      });
    };

    window.addEventListener(
      "auth:expired",
      logoutForExpiredSession
    );

    const token = localStorage.getItem("authToken");

    const expiresAt = token
      ? getTokenExpirationTime(token)
      : null;

    const expirationTimeout =
      expiresAt === null
        ? null
        : window.setTimeout(
            logoutForExpiredSession,
            Math.max(0, expiresAt - Date.now())
          );

    let idleTimeout = null;

    const resetIdleTimeout = () => {
      if (!localStorage.getItem("authToken")) {
        return;
      }

      if (idleTimeout !== null) {
        window.clearTimeout(idleTimeout);
      }

      idleTimeout = window.setTimeout(
        logoutForExpiredSession,
        IDLE_TIMEOUT_MS
      );
    };

    ACTIVITY_EVENTS.forEach((eventName) => {
      window.addEventListener(
        eventName,
        resetIdleTimeout,
        { passive: true }
      );
    });

    resetIdleTimeout();

    return () => {
      window.removeEventListener(
        "auth:expired",
        logoutForExpiredSession
      );

      ACTIVITY_EVENTS.forEach((eventName) => {
        window.removeEventListener(
          eventName,
          resetIdleTimeout
        );
      });

      if (expirationTimeout !== null) {
        window.clearTimeout(expirationTimeout);
      }

      if (idleTimeout !== null) {
        window.clearTimeout(idleTimeout);
      }
    };
  }, [location.pathname, navigate]);

  return null;
}

/* =========================================================
   EMPLOYEE ROLE
========================================================= */

function isAdminEmployee() {
  try {
    const employee = JSON.parse(
      localStorage.getItem("currentEmployee") || "{}"
    );

    return (
      String(employee.role || "")
        .trim()
        .toLowerCase() === "admin"
    );
  } catch (error) {
    console.error(
      "Unable to read employee role:",
      error
    );

    return false;
  }
}

/* =========================================================
   PROTECTED ROUTES
========================================================= */

function ProtectedRoute({
  children,
  requiresPasswordChange = false
}) {
  const authToken = localStorage.getItem("authToken");

  const mustChangePassword =
    localStorage.getItem("mustChangePassword") === "true";

  if (!authToken) {
    return <Navigate to="/login" replace />;
  }

  if (mustChangePassword !== requiresPasswordChange) {
    return (
      <Navigate
        to={
          mustChangePassword
            ? "/change-password"
            : "/dashboard"
        }
        replace
      />
    );
  }

  return children;
}

/* =========================================================
   MAIN APPLICATION LAYOUT
========================================================= */

function MainApp() {
  const [activeMenu, setActiveMenu] = useState("Dashboard");

  const [isAdmin] = useState(isAdminEmployee);

  const [preferences, setPreferences] = useState(
    loadUserPreferences
  );

  const [preferencesError, setPreferencesError] = useState("");

  const activeTheme = preferences.theme;

  const useCustomPalette =
    preferences.template === "custom";

  const customFontFamily =
    preferences.customFontFamily
      .replace(/[^a-zA-Z0-9 _-]/g, "")
      .trim() || "Arial";

  /* =====================================================
     THEME AND APPEARANCE
  ===================================================== */

  const appearanceStyle = {
    ...(useCustomPalette
      ? {
          "--app-accent-color":
            preferences.customColors[activeTheme].primary,

          "--app-accent-soft":
            `color-mix(in srgb, ${preferences.customColors[activeTheme].primary} 14%, ${preferences.customColors[activeTheme].surface})`,

          "--app-template-secondary":
            preferences.customColors[activeTheme].secondary,

          "--app-template-secondary-soft":
            `color-mix(in srgb, ${preferences.customColors[activeTheme].secondary} 12%, ${preferences.customColors[activeTheme].surface})`,

          "--app-page-background":
            preferences.customColors[activeTheme].page,

          "--app-card-background":
            preferences.customColors[activeTheme].surface,

          "--app-border-color":
            preferences.customColors[activeTheme].border,

          "--app-card-radius":
            `${preferences.customRadius}px`
        }
      : {}),

    ...(preferences.fontSize === "custom"
      ? {
          "--app-font-scale":
            String(preferences.customFontScale / 100)
        }
      : {}),

    ...(preferences.fontFamily === "custom"
      ? {
          "--app-font-family":
            `"${customFontFamily}", "Segoe UI", sans-serif`
        }
      : {})
  };

  const isDarkTheme = preferences.theme === "dark";

  /* =====================================================
     GLOBAL FONT SCALING
  ===================================================== */

  useEffect(() => {
    const appShell = document.querySelector(".app-layout");

    if (!appShell) {
      return undefined;
    }

    const scale =
      Number.parseFloat(
        window
          .getComputedStyle(appShell)
          .getPropertyValue("--app-font-scale")
      ) || 1;

    const originalFontSizes = new Map();

    const isTextBearing = (element) => {
      if (!(element instanceof HTMLElement)) {
        return false;
      }

      if (
        ["INPUT", "SELECT", "TEXTAREA"].includes(
          element.tagName
        )
      ) {
        return true;
      }

      return Array.from(element.childNodes).some(
        (node) =>
          node.nodeType === Node.TEXT_NODE &&
          node.textContent.trim()
      );
    };

    const scaleElementFont = (element) => {
      if (
        !isTextBearing(element) ||
        originalFontSizes.has(element)
      ) {
        return;
      }

      const computedSize = Number.parseFloat(
        window.getComputedStyle(element).fontSize
      );

      if (
        !Number.isFinite(computedSize) ||
        computedSize <= 0
      ) {
        return;
      }

      originalFontSizes.set(element, {
        size: element.style.getPropertyValue("font-size"),
        priority:
          element.style.getPropertyPriority("font-size")
      });

      element.style.setProperty(
        "font-size",
        `${computedSize * scale}px`,
        "important"
      );
    };

    const scaleSubtree = (node) => {
      if (node instanceof HTMLElement) {
        scaleElementFont(node);

        node.querySelectorAll("*").forEach(
          scaleElementFont
        );
      } else if (node instanceof Text) {
        scaleElementFont(node.parentElement);
      }
    };

    const restoreSubtree = (node) => {
      if (!(node instanceof HTMLElement)) {
        return;
      }

      const elements = [
        node,
        ...node.querySelectorAll("*")
      ];

      elements.forEach((element) => {
        const original = originalFontSizes.get(element);

        if (!original) {
          return;
        }

        if (original.size) {
          element.style.setProperty(
            "font-size",
            original.size,
            original.priority
          );
        } else {
          element.style.removeProperty("font-size");
        }

        originalFontSizes.delete(element);
      });
    };

    scaleSubtree(appShell);

    const observer = new MutationObserver((records) => {
      records.forEach((record) => {
        record.removedNodes.forEach(restoreSubtree);
        record.addedNodes.forEach(scaleSubtree);
      });
    });

    observer.observe(appShell, {
      childList: true,
      subtree: true
    });

    return () => {
      observer.disconnect();
      restoreSubtree(appShell);
    };
  }, [
    preferences.fontSize,
    preferences.customFontScale
  ]);

  /* =====================================================
     PREFERENCES HANDLER
  ===================================================== */

  const handlePreferencesChange = (nextPreferences) => {
    setPreferences(nextPreferences);

    try {
      saveUserPreferences(nextPreferences);
      setPreferencesError("");
    } catch (error) {
      console.error(
        "Unable to save appearance settings:",
        error
      );

      setPreferencesError(
        "Your changes are active, but could not be saved in this browser."
      );
    }
  };

  /* =====================================================
     LOGOUT
  ===================================================== */

  const handleLogout = () => {
    clearAuthSession();
    window.location.replace("/login");
  };

  /* =====================================================
     MAIN APPLICATION UI
  ===================================================== */

  return (
    <div
      className="app-layout"
      data-theme={activeTheme}
      data-template={preferences.template}
      data-font-size={preferences.fontSize}
      data-font-family={preferences.fontFamily}
      style={appearanceStyle}
    >
      <PopupProvider>
        {/* GLOBAL SIDEBAR */}

        <Sidebar
          activeMenu={activeMenu}
          onMenuClick={setActiveMenu}
          onLogout={handleLogout}
        />

        {/* MAIN PAGE CONTENT */}

        <main
          className={`app-main${
            activeMenu === "Calendar"
              ? " app-main-calendar"
              : ""
          }`}
        >
          <Suspense
            fallback={
              <div
                className="app-page-loading"
                role="status"
                aria-live="polite"
              >
                Loading your workspace...
              </div>
            }
          >
            {/* DASHBOARD */}

            {activeMenu === "Dashboard" &&
              (
                isAdmin
                  ? (
                      <AdminDashboard
                        isDark={isDarkTheme}
                      />
                    )
                  : (
                      <Dashboard
                        isDark={isDarkTheme}
                      />
                    )
              )}

            {/* TIMESHEET */}

            {activeMenu === "Timesheet" && (
              <Timesheet />
            )}

            {/* LEAVES */}

            {activeMenu === "Leaves" && (
              <ApplyLeave />
            )}

            {/* APPROVALS */}

            {activeMenu === "Approvals" && (
              <Approvals />
            )}

            {/* HOLIDAYS / CALENDAR */}

            {activeMenu === "Calendar" && (
              <Holidays />
            )}

            {/* SETTINGS */}

            {activeMenu === "Settings" && (
              <Settings
                preferences={preferences}
                onPreferencesChange={
                  handlePreferencesChange
                }
                saveError={preferencesError}
                isAdmin={isAdmin}
              />
            )}

            {/* PLACEHOLDER PAGES */}

            {![
              "Dashboard",
              "Timesheet",
              "Leaves",
              "Approvals",
              "Calendar",
              "Settings"
            ].includes(activeMenu) && (
              <div className="page-placeholder">
                <h2>{activeMenu}</h2>

                <p>
                  This section is ready for implementation.
                </p>
              </div>
            )}
          </Suspense>
        </main>

        {/* =================================================
            GLOBAL AI COPILOT
            Available throughout the authenticated app.
        ================================================= */}

        <GlobalCopilot
          activeMenu={activeMenu}
          isAdmin={isAdmin}
        />

      </PopupProvider>
    </div>
  );
}

/* =========================================================
   APPLICATION ROUTES
========================================================= */

export default function App() {
  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <AuthSession />

        <NetworkStatus />

        <Routes>
          {/* DEFAULT ROUTE */}

          <Route
            path="/"
            element={
              <Navigate
                to="/login"
                replace
              />
            }
          />

          {/* LOGIN */}

          <Route
            path="/login"
            element={
              localStorage.getItem("authToken") ? (
                <Navigate
                  to={
                    localStorage.getItem(
                      "mustChangePassword"
                    ) === "true"
                      ? "/change-password"
                      : "/dashboard"
                  }
                  replace
                />
              ) : (
                <PopupProvider>
                  <Login />
                </PopupProvider>
              )
            }
          />

          {/* CHANGE PASSWORD */}

          <Route
            path="/change-password"
            element={
              <ProtectedRoute
                requiresPasswordChange
              >
                <ChangePassword />
              </ProtectedRoute>
            }
          />

          {/* PROTECTED WORKSPACE */}

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <MainApp />
              </ProtectedRoute>
            }
          />

          {/* INVALID ROUTES */}

          <Route
            path="*"
            element={
              <Navigate
                to="/login"
                replace
              />
            }
          />
        </Routes>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
