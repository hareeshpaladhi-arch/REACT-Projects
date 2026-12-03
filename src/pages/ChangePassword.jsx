import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LockKeyhole } from "lucide-react";
import { apiUrl } from "../utils/api.js";
import "./Login.css";

export default function ChangePassword() {
  const navigate = useNavigate();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (newPassword.length < 12) {
      setError("Your new password must be at least 12 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(apiUrl("/auth/change-password"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("authToken")}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ newPassword })
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Unable to change password.");
      }

      if (!result.token) {
        throw new Error("The server did not return an updated session.");
      }

      localStorage.setItem("authToken", result.token);
      localStorage.removeItem("mustChangePassword");
      navigate("/dashboard", { replace: true });
    } catch (changeError) {
      setError(
        changeError instanceof TypeError
          ? "Unable to connect to the server. Check that the backend is running."
          : changeError instanceof Error
            ? changeError.message
            : "Unable to change password."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = () => {
    localStorage.removeItem("authToken");
    localStorage.removeItem("mustChangePassword");
    localStorage.removeItem("currentEmployee");
    sessionStorage.clear();
    navigate("/login", { replace: true });
  };

  return (
    <main className="login-page">
      <section className="brand-panel">
        <div className="brand-content">
          <div className="brand-name">
            <span>WorkSync</span>
          </div>
          <div className="brand-tagline">EMPLOYEE EXPERIENCE PLATFORM</div>
          <h1>
            One quick
            <span> security step.</span>
          </h1>
          <p className="brand-description">
            Set a new password to secure your account before continuing.
          </p>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="login-heading">
            <h2>Change your password</h2>
            <p className="login-subtitle">
              Choose a new password of at least 12 characters.
            </p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="form-field">
              <label htmlFor="new-password">New password</label>
              <div className="input-wrap">
                <LockKeyhole aria-hidden="true" />
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  minLength={12}
                  required
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="confirm-password">Confirm new password</label>
              <div className="input-wrap">
                <LockKeyhole aria-hidden="true" />
                <input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  minLength={12}
                  required
                />
              </div>
            </div>

            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="submit-button"
              disabled={loading}
            >
              {loading ? "Updating password..." : "Update password"}
            </button>
            <button
              type="button"
              className="password-signout"
              onClick={handleSignOut}
              disabled={loading}
            >
              Sign out
            </button>
          </form>
        </div>
      </section>

      <footer className="login-footer">
        <p>© 2026 WorkSync. All rights reserved.</p>
        <p>Designed for a smarter workplace.</p>
      </footer>
    </main>
  );
}
