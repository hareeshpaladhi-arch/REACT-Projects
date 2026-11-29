
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Login.css";
import "./ChangePassword.css";

const API_BASE_URL = "http://localhost:8082/api/worksync/auth";

// Icons - Same as Login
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

export default function ChangePassword() {

    const navigate = useNavigate();

    const employee = JSON.parse(
        localStorage.getItem("currentEmployee") || "null"
    );

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [showCurrent, setShowCurrent] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();

        setError("");
        setSuccess("");

        if (!employee) {
            navigate("/", { replace: true });
            return;
        }

        if (newPassword.length < 8) {
            setError("Password must contain at least 8 characters.");
            return;
        }

        if (newPassword !== confirmPassword) {
            setError("New password and confirm password do not match.");
            return;
        }

        if (currentPassword === newPassword) {
            setError("New password must be different from current password.");
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(
                `${API_BASE_URL}/change-password`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        email: employee.email,
                        currentPassword,
                        newPassword
                    })
                }
            );

            // Backend returns plain text
            const data = await response.text();

            if (!response.ok) {
                throw new Error(data || "Password change failed.");
            }

            setSuccess("Password changed successfully!");

            const updatedEmployee = {
                ...employee,
                mustChangePassword: false
            };

            localStorage.setItem(
                "currentEmployee",
                JSON.stringify(updatedEmployee)
            );

            setTimeout(() => {
                navigate("/dashboard", { replace: true });
            }, 1200);

        } catch (err) {
            setError(
                err.message || "Unable to connect to the server."
            );
        } finally {
            setLoading(false);
        }
    };

    const renderPasswordField = (
        id,
        label,
        placeholder,
        value,
        setter,
        visible,
        setVisible
    ) => (
        <div className="form-field">
            <label htmlFor={id}>{label}</label>

            <div className="input-wrap">
                <LockIcon />

                <input
                    id={id}
                    type={visible ? "text" : "password"}
                    placeholder={placeholder}
                    value={value}
                    onChange={(e) => {
                        setter(e.target.value);
                        setError("");
                    }}
                    autoComplete="new-password"
                    minLength={8}
                    required
                />

                <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setVisible(!visible)}
                    aria-label={visible ? "Hide password" : "Show password"}
                >
                    <EyeIcon closed={visible} />
                </button>
            </div>
        </div>
    );

    return (
        <main className="login-page change-password-page">

            {/* LEFT BRAND PANEL - SAME AS LOGIN */}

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
                        <div><span>✓</span> Secure Account Access</div>
                        <div><span>✓</span> Protected Employee Data</div>
                        <div><span>✓</span> Safe Workplace Experience</div>
                    </div>

                </div>

            </section>

            {/* RIGHT PASSWORD PANEL */}

            <section className="login-panel">

                <div className="login-card cp-login-card">

                    <div className="login-heading">

                        <div className="cp-security-heading">
                            <div className="cp-lock-icon">
                                <LockIcon />
                            </div>

                            <span className="cp-security-label">
                                ACCOUNT SECURITY
                            </span>
                        </div>

                        <h2>Change Password</h2>

                        <p className="login-subtitle">
                            Welcome, {employee?.employeeName || "Employee"}!
                            <br />
                            Create a new password to secure your account.
                        </p>

                    </div>

                    <form
                        onSubmit={handleSubmit}
                        className="login-form cp-form"
                    >

                        {renderPasswordField(
                            "currentPassword",
                            "Current Password",
                            "Enter current password",
                            currentPassword,
                            setCurrentPassword,
                            showCurrent,
                            setShowCurrent
                        )}

                        {renderPasswordField(
                            "newPassword",
                            "New Password",
                            "Enter new password",
                            newPassword,
                            setNewPassword,
                            showNew,
                            setShowNew
                        )}

                        {renderPasswordField(
                            "confirmPassword",
                            "Confirm New Password",
                            "Re-enter new password",
                            confirmPassword,
                            setConfirmPassword,
                            showConfirm,
                            setShowConfirm
                        )}

                        <div className="cp-password-info">
                            <span>ⓘ</span>
                            Password must contain at least 8 characters.
                        </div>

                        {error && (
                            <p className="login-error" role="alert">
                                {error}
                            </p>
                        )}

                        {success && (
                            <p className="cp-success" role="status">
                                ✓ {success}
                            </p>
                        )}

                        <button
                            type="submit"
                            className="submit-button"
                            disabled={loading || !!success}
                        >
                            {loading
                                ? "Updating Password..."
                                : success
                                    ? "Password Updated"
                                    : "Update Password"
                            }

                            {!loading && !success && <ArrowIcon />}
                        </button>

                    </form>

                    <div className="cp-bottom-text">
                        <LockIcon />
                        <span>Your account is protected with secure authentication.</span>
                    </div>

                </div>

            </section>

            {/* SAME LOGIN FOOTER */}

            <footer className="login-footer">
                <p>© 2026 WorkSync. All rights reserved.</p>
                <p>Designed for a smarter workplace.</p>
            </footer>

        </main>
    );
}
