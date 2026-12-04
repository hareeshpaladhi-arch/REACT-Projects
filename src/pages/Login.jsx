
import { useState } from "react";
import { useLocation } from "react-router-dom";
import { apiFetch, apiUrl } from "../utils/api.js";
import "./Login.css";

// Icons
function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function EyeIcon({ closed = false }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
      {closed && <path d="M3 3 21 21" />}
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14M14 7l5 5-5 5" />
    </svg>
  );
}

export default function Login() {
  const location = useLocation();

  const [email, setEmail] = useState(
    localStorage.getItem("rememberedEmail") || ""
  );

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [rememberMe, setRememberMe] = useState(
    !!localStorage.getItem("rememberedEmail")
  );

  const [error, setError] = useState(
    location.state?.sessionExpired
      ? "Your session expired. Please sign in again."
      : ""
  );
  const [loading, setLoading] = useState(false);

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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password })
      });

      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(
          `Login API returned HTTP ${response.status} without JSON. Check the Vercel function logs.`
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

      localStorage.setItem("currentEmployee", JSON.stringify(result.employee));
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

  const handleForgotPassword = (e) => {
    e.preventDefault();
    alert("Please contact your administrator to reset your password.");
  };

  return (
    <main className="login-page">

      {/* LEFT BRAND PANEL */}
      <section className="brand-panel">
        <div className="brand-content">

          <div className="brand-name">
            <span>WorkSync</span>
          </div>

          <div className="brand-tagline">
            EMPLOYEE EXPERIENCE PLATFORM
          </div>

          <h1>
            Work smarter.
            <span> Live better.</span>
          </h1>

          <p className="brand-description">
            One simple platform to manage employee leaves,
            timesheets, approvals and workplace schedules.
            Stay connected, organized and productive.
          </p>

          <div className="quote-card">
            <p>
              "Your work. Your time. Your workplace.
              Everything in sync."
            </p>

            <p className="quote-caption">
              WorkSync Employee Portal
            </p>
          </div>

          <div className="brand-features">
            <div>
              <span>✓</span> Leave Management
            </div>
            <div>
              <span>✓</span> Smart Timesheets
            </div>
            <div>
              <span>✓</span> Employee Self Service
            </div>
          </div>

        </div>
      </section>

      {/* RIGHT LOGIN PANEL */}
      <section className="login-panel">
        <div className="login-card">

          <div className="login-heading">
            <h2>Welcome back!</h2>

            <p className="login-subtitle">
              Sign in to your WorkSync employee account.
            </p>
          </div>

          <form onSubmit={handleLogin} className="login-form">

            {/* EMAIL */}
            <div className="form-field">
              <label htmlFor="email">Email Address</label>

              <div className="input-wrap">
                <MailIcon />

                <input
                  id="email"
                  type="email"
                  placeholder="Enter your work email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                  }}
                  autoComplete="username"
                  required
                />
              </div>
            </div>

            {/* PASSWORD */}
            <div className="form-field">
              <label htmlFor="password">Password</label>

              <div className="input-wrap">
                <LockIcon />

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError("");
                  }}
                  autoComplete="current-password"
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  <EyeIcon closed={showPassword} />
                </button>
              </div>
            </div>

            {/* ERROR */}
            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}

            {/* OPTIONS */}
            <div className="form-options">

              <label className="remember-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                Remember me
              </label>

              <a
                href="#forgot-password"
                onClick={handleForgotPassword}
              >
                Forgot password?
              </a>

            </div>

            {/* LOGIN BUTTON */}
            <button
              type="submit"
              className="submit-button"
              disabled={loading}
            >
              {loading ? "Signing in..." : "Sign In"}
              {!loading && <ArrowIcon />}
            </button>

          </form>

        </div>
      </section>

      {/* FULL WIDTH FOOTER */}
      <footer className="login-footer">
        <p>© 2026 WorkSync. All rights reserved.</p>
        <p>Designed for a smarter workplace.</p>
      </footer>

    </main>
  );
}
