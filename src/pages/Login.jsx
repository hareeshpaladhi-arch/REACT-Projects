import { useState } from "react";
import { useLocation } from "react-router-dom";
import { apiFetch, apiUrl } from "../utils/api.js";
import { usePopup } from "../components/PopupContext.js";
import "./Login.css";

function Icon({ name, className = "" }) {
  const paths = {
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
      </>
    ),
    lock: (
      <>
        <rect x="4" y="10" width="16" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
    eye: (
      <>
        <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
        <circle cx="12" cy="12" r="2.5" />
      </>
    ),
    arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="10" cy="7" r="4" />
        <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    )
  };

  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function EmployeeAvatar({ initials, color, size = "" }) {
  return (
    <span
      className={`employee-avatar ${size}`}
      style={{ "--avatar-color": color }}
    >
      {initials}
    </span>
  );
}

function WorkspacePreview() {
  const bars = [48, 70, 58, 88, 74, 40, 25];

  const employees = [
    { name: "Alex Morgan", role: "Product Designer", initials: "AM", color: "#dce8f7" },
    { name: "Sarah Wilson", role: "Development", initials: "SW", color: "#e8e2f7" },
    { name: "James Cooper", role: "Project Manager", initials: "JC", color: "#f4e7d9" }
  ];

  return (
    <div className="workspace-visual">
      <div className="visual-orbit orbit-one" />
      <div className="visual-orbit orbit-two" />

      <div className="dashboard-card">
        <div className="dashboard-topbar">
          <div className="dashboard-brand">
            <span className="mini-brand">W</span>
            <span>Workspace</span>
          </div>

          <div className="dashboard-top-actions">
            <span className="top-status">
              <i />
              Live overview
            </span>
            <EmployeeAvatar initials="HP" color="#dce8f7" size="small" />
          </div>
        </div>

        <div className="dashboard-content">
          <div className="dashboard-welcome">
            <div>
              <span className="dashboard-kicker">WORKSPACE OVERVIEW</span>
              <h3>Team dashboard</h3>
              <p>Your team's activity at a glance.</p>
            </div>
            <span className="dashboard-period">This week⌄</span>
          </div>

          <div className="metric-grid">
            <div className="metric-card">
              <span className="metric-icon">
                <Icon name="clock" />
              </span>
              <span className="metric-label">Hours tracked</span>
              <strong>38h 45m</strong>
              <small className="metric-positive">↑ 4.5% this week</small>
            </div>

            <div className="metric-card">
              <span className="metric-icon">
                <Icon name="users" />
              </span>
              <span className="metric-label">Team members</span>
              <strong>24 <small>people</small></strong>
              <small className="metric-positive">18 active today</small>
            </div>
          </div>

          <div className="timesheet-card">
            <div className="section-heading">
              <div>
                <strong>Timesheet activity</strong>
                <small>Weekly working hours</small>
              </div>
              <span className="chart-legend">
                <i />
                Hours
              </span>
            </div>

            <div className="timesheet-chart">
              {bars.map((height, index) => (
                <div className="timesheet-bar-column" key={index}>
                  <div className="bar-track">
                    <span
                      className="timesheet-bar"
                      style={{ "--bar-height": `${height}%`, "--bar-delay": `${index * 0.07}s` }}
                    />
                  </div>
                  <small>{["M", "T", "W", "T", "F", "S", "S"][index]}</small>
                </div>
              ))}
            </div>
          </div>

          <div className="employee-section">
            <div className="section-heading">
              <div>
                <strong>Team members</strong>
                <small>Recently active employees</small>
              </div>
              <span className="view-all">View all ↗</span>
            </div>

            <div className="employee-list">
              {employees.map((employee) => (
                <div className="employee-row" key={employee.initials}>
                  <EmployeeAvatar
                    initials={employee.initials}
                    color={employee.color}
                  />
                  <div className="employee-info">
                    <strong>{employee.name}</strong>
                    <small>{employee.role}</small>
                  </div>
                  <span className="employee-active">
                    <i />
                    Active
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="floating-card floating-time">
        <span className="floating-icon">
          <Icon name="clock" />
        </span>
        <div>
          <small>Today's work</small>
          <strong>08h 24m</strong>
          <span className="floating-caption">Time tracked</span>
        </div>
        <span className="floating-indicator" />
      </div>

      <div className="floating-card floating-leave">
        <span className="leave-check">
          <Icon name="check" />
        </span>
        <div>
          <strong>Leave approved</strong>
          <small>Request successfully updated</small>
        </div>
      </div>

      <div className="floating-team">
        <EmployeeAvatar initials="AM" color="#dce8f7" size="small" />
        <EmployeeAvatar initials="SW" color="#e8e2f7" size="small" />
        <EmployeeAvatar initials="JC" color="#f4e7d9" size="small" />
        <span>+21</span>
      </div>
    </div>
  );
}

export default function Login() {
  const location = useLocation();
  const { notify } = usePopup();

  const [email, setEmail] = useState(
    localStorage.getItem("rememberedEmail") || ""
  );
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(
    !!localStorage.getItem("rememberedEmail")
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(
    location.state?.sessionExpired
      ? "Your session expired. Please sign in again."
      : ""
  );

  const handleLogin = async (event) => {
    event.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);

    try {
      const response = await apiFetch(apiUrl("/auth/login"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email: email.trim(),
          password
        })
      });

      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(
          `Login API returned HTTP ${response.status} without JSON. Check the backend logs.`
        );
      }

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to sign in.");
      }

      if (!result.token || !result.employee) {
        throw new Error("The server returned an invalid login response.");
      }

      if (rememberMe) {
        localStorage.setItem("rememberedEmail", email.trim());
      } else {
        localStorage.removeItem("rememberedEmail");
      }

      localStorage.setItem(
        "currentEmployee",
        JSON.stringify(result.employee)
      );
      localStorage.setItem("authToken", result.token);

      if (result.mustChangePassword) {
        localStorage.setItem("mustChangePassword", "true");
        window.location.replace("/change-password");
      } else {
        localStorage.removeItem("mustChangePassword");
        window.location.replace("/dashboard");
      }
    } catch (loginError) {
      setError(
        loginError instanceof TypeError
          ? "Unable to connect to the server. Check that the backend is running."
          : loginError instanceof Error
            ? loginError.message
            : "Unable to sign in."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = (event) => {
    event.preventDefault();
    notify(
      "Please contact your administrator to reset your password.",
      "info"
    );
  };

  return (
    <main className="login-page">
      <div className="login-shell">
        <section className="brand-panel">
          <header className="brand-header">
            <a href="/" className="brand-logo" aria-label="WorkSync home">
              <span className="brand-mark">W</span>
              <span>Work<span>Sync</span></span>
            </a>
            <span className="brand-version">EMPLOYEE PORTAL</span>
          </header>

          <div className="brand-copy">
            <span className="brand-eyebrow">
              <i />
              YOUR WORKPLACE, CONNECTED
            </span>

            <h1>
              Everything at work.
              <br />
              <span>In perfect sync.</span>
            </h1>

            <p>
              Manage your time, stay connected with your team,
              and keep your workday moving forward.
            </p>
          </div>

          <WorkspacePreview />

          <div className="brand-bottom">
            <span className="brand-bottom-line" />
            <span>ONE PLATFORM. A BETTER WORKDAY.</span>
          </div>
        </section>

        <section className="login-panel">
          <div className="login-card">
            <div className="login-card-top">
              <span className="login-card-mark">W</span>
              <span className="secure-label">
                <i />
                SECURE ACCESS
              </span>
            </div>

            <div className="login-heading">
              <span className="login-kicker">WELCOME BACK</span>
              <h2>Sign in</h2>
              <p>Access your WorkSync employee account.</p>
            </div>

            <form className="login-form" onSubmit={handleLogin}>
              <div className="form-field">
                <label htmlFor="email">Work email address</label>
                <div className="input-wrap">
                  <Icon name="mail" />
                  <input
                    id="email"
                    type="email"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setError("");
                    }}
                    autoComplete="username"
                    required
                  />
                </div>
              </div>

              <div className="form-field">
                <div className="password-label-row">
                  <label htmlFor="password">Password</label>
                  <a href="#forgot-password" onClick={handleForgotPassword}>
                    Forgot password?
                  </a>
                </div>

                <div className="input-wrap">
                  <Icon name="lock" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError("");
                    }}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    <Icon name="eye" />
                    <span className="sr-only">
                      {showPassword ? "Hide password" : "Show password"}
                    </span>
                  </button>
                </div>
              </div>

              {error && (
                <p className="login-error" role="alert">
                  {error}
                </p>
              )}

              <label className="remember-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                />
                <span>Remember me</span>
              </label>

              <button
                type="submit"
                className="submit-button"
                disabled={loading}
              >
                <span>{loading ? "Signing in..." : "Sign in to WorkSync"}</span>
                {!loading && <Icon name="arrow" />}
                {loading && <i className="submit-spinner" />}
              </button>
            </form>

            <div className="login-divider">
              <span />
              <small>WORKSPACE ACCESS</small>
              <span />
            </div>

            <div className="login-security">
              <span className="security-icon">
                <Icon name="lock" />
              </span>
              <p>
                Your account and employee information are protected
                with secure authentication.
              </p>
            </div>
          </div>
        </section>
      </div>

      <footer className="login-footer">
        <span>© 2026 WorkSync. All rights reserved.</span>
        <span>Designed for a smarter workplace.</span>
      </footer>
    </main>
  );
}