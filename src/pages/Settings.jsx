import { useCallback, useEffect, useState } from "react";
import {
  Check,
  LockKeyhole,
  MonitorSmartphone,
  Moon,
  RefreshCw,
  RotateCcw,
  Shield,
  Sun,
  Type
} from "lucide-react";
import {
  DEFAULT_USER_PREFERENCES,
  DESIGN_TEMPLATES
} from "../utils/userPreferences.js";
import { apiUrl, authenticatedFetch } from "../utils/api.js";
import "./Settings.css";

const fontSizes = [
  { id: "small", label: "Small", sample: "Aa", description: "Compact text" },
  { id: "medium", label: "Standard", sample: "Aa", description: "Balanced size" },
  { id: "large", label: "Large", sample: "Aa", description: "Easier to read" },
  { id: "custom", label: "Custom", sample: "Aa", description: "Set your own scale" }
];

const fontFamilies = [
  { id: "modern", label: "Modern", family: '"Inter", "Segoe UI", Arial, sans-serif' },
  { id: "system", label: "System", family: 'system-ui, "Segoe UI", sans-serif' },
  { id: "classic", label: "Classic", family: 'Arial, "Helvetica Neue", sans-serif' },
  { id: "custom", label: "Custom", family: "Arial, sans-serif" }
];

const availableFontFamilies = [
  "Arial",
  "Arial Narrow",
  "Calibri",
  "Cambria",
  "Comic Sans MS",
  "Consolas",
  "Courier New",
  "Georgia",
  "Inter",
  "Segoe UI",
  "Tahoma",
  "Times New Roman",
  "Trebuchet MS",
  "Verdana"
];

const customColorFields = [
  { id: "primary", label: "Primary accent" },
  { id: "secondary", label: "Secondary accent" },
  { id: "page", label: "Page background" },
  { id: "surface", label: "Card surface" },
  { id: "border", label: "Borders" }
];

async function sessionsRequest(method, path = "", signal) {
  const token = localStorage.getItem("authToken");
  if (!token) {
    throw new Error("Please sign in again to manage your sessions.");
  }

  const response = await authenticatedFetch(apiUrl(`/sessions${path}`), {
    method,
    headers: { Authorization: `Bearer ${token}` },
    signal
  });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("The server returned an invalid session response.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || "Unable to manage sessions.");
  }
  return result;
}

function formatSessionDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleString();
}

export default function Settings({
  preferences,
  onPreferencesChange,
  saveError
}) {
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: ""
  });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState("");
  const [sessionsMessage, setSessionsMessage] = useState("");
  const [revokingSessionId, setRevokingSessionId] = useState("");
  const [revokingOthers, setRevokingOthers] = useState(false);

  const loadSessions = useCallback(async signal => {
    setSessionsLoading(true);
    setSessionsError("");
    try {
      const result = await sessionsRequest("GET", "", signal);
      setSessions(result.sessions);
    } catch (error) {
      if (!signal?.aborted) {
        setSessionsError(
          error instanceof Error ? error.message : "Unable to load sessions."
        );
      }
    } finally {
      if (!signal?.aborted) setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    sessionsRequest("GET", "", controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setSessions(result.sessions);
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setSessionsError(
            error instanceof Error ? error.message : "Unable to load sessions."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setSessionsLoading(false);
      });
    return () => controller.abort();
  }, []);

  const updatePreference = (key, value) => {
    onPreferencesChange({ ...preferences, [key]: value });
  };

  const updatePasswordField = event => {
    setPasswordForm(current => ({
      ...current,
      [event.target.name]: event.target.value
    }));
    setPasswordError("");
    setPasswordMessage("");
  };

  const changePassword = async event => {
    event.preventDefault();
    setPasswordError("");
    setPasswordMessage("");

    if (passwordForm.newPassword.length < 12) {
      setPasswordError("Your new password must be at least 12 characters long.");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError("The new passwords do not match.");
      return;
    }

    setPasswordSaving(true);
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        throw new Error("Please sign in again before changing your password.");
      }

      const response = await authenticatedFetch(apiUrl("/auth/update-password"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword
        })
      });

      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error("The server returned an invalid response.");
      }

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Unable to change password.");
      }

      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: ""
      });
      setPasswordMessage("Password changed successfully.");
    } catch (error) {
      setPasswordError(
        error instanceof TypeError
          ? "Unable to connect to the server. Check your connection and try again."
          : error instanceof Error
            ? error.message
            : "Unable to change password."
      );
    } finally {
      setPasswordSaving(false);
    }
  };

  const revokeSession = async sessionId => {
    if (!window.confirm("Sign out this device?")) return;
    setSessionsError("");
    setSessionsMessage("");
    setRevokingSessionId(sessionId);
    try {
      const result = await sessionsRequest(
        "DELETE",
        `/${encodeURIComponent(sessionId)}`
      );
      setSessions(current =>
        current.filter(session => session.sessionId !== sessionId)
      );
      setSessionsMessage(result.message);
    } catch (error) {
      setSessionsError(
        error instanceof Error ? error.message : "Unable to sign out device."
      );
    } finally {
      setRevokingSessionId("");
    }
  };

  const revokeOtherSessions = async () => {
    if (!window.confirm("Sign out all other devices?")) return;
    setSessionsError("");
    setSessionsMessage("");
    setRevokingOthers(true);
    try {
      const result = await sessionsRequest("DELETE");
      setSessions(current => current.filter(session => session.isCurrent));
      setSessionsMessage(
        result.revokedCount === 0
          ? "There were no other active sessions."
          : `Signed out ${result.revokedCount} other device${result.revokedCount === 1 ? "" : "s"}.`
      );
    } catch (error) {
      setSessionsError(
        error instanceof Error
          ? error.message
          : "Unable to sign out other devices."
      );
    } finally {
      setRevokingOthers(false);
    }
  };

  const activeColorMode = preferences.theme;
  const customPaletteActive = preferences.template === "custom";
  const selectedCustomColors = preferences.customColors[activeColorMode];

  const selectTheme = theme => updatePreference("theme", theme);
  const selectTemplate = template => updatePreference("template", template);

  const updateCustomColor = (key, value) => {
    onPreferencesChange({
      ...preferences,
      customColors: {
        ...preferences.customColors,
        [activeColorMode]: {
          ...selectedCustomColors,
          [key]: value
        }
      }
    });
  };

  return (
    <section className="settings-page">
      <header className="settings-page-header">
        <div>
          <h1>Appearance settings</h1>
          <p>Personalize your WorkSync workspace. Changes are saved automatically.</p>
        </div>
      </header>

      {saveError && (
        <p className="settings-save-error" role="alert">{saveError}</p>
      )}

      <section className="settings-panel" aria-labelledby="theme-setting-title">
        <div className="settings-section-heading">
          <span className="settings-icon"><Sun size={18} /></span>
          <div>
            <h2 id="theme-setting-title">Color mode</h2>
            <p>Choose light or dark mode.</p>
          </div>
        </div>
        <div className="settings-choice-row">
          {[
            { id: "light", label: "Light", Icon: Sun },
            { id: "dark", label: "Dark", Icon: Moon }
          ].map(({ id, label, Icon }) => (
            <button
              type="button"
              key={id}
              className={`settings-mode-choice${preferences.theme === id ? " is-selected" : ""}`}
              aria-pressed={preferences.theme === id}
              onClick={() => selectTheme(id)}
            >
              <Icon size={18} />
              <span>{label}</span>
              {preferences.theme === id && <Check size={16} />}
            </button>
          ))}
        </div>
      </section>

      <section className="settings-panel" aria-labelledby="template-setting-title">
        <div className="settings-section-heading">
          <span className="settings-icon"><span className="settings-palette-mark" /></span>
          <div>
            <h2 id="template-setting-title">Design templates</h2>
            <p>Choose a coordinated light or dark look with complementary accents and surfaces.</p>
          </div>
        </div>
        <div className="settings-template-grid">
          {DESIGN_TEMPLATES.map(template => {
            const palette = activeColorMode === "dark"
              ? template.dark
              : template;

            return (
              <button
                type="button"
                key={template.id}
                className={`settings-template-choice${preferences.template === template.id ? " is-selected" : ""}`}
                aria-pressed={preferences.template === template.id}
                onClick={() => selectTemplate(template.id)}
              >
                <span
                  className="settings-template-preview"
                  style={{
                    "--preview-primary": palette.color,
                    "--preview-secondary": palette.secondary,
                    "--preview-surface": palette.page,
                    "--preview-border": palette.border,
                    "--preview-radius": palette.radius
                  }}
                  aria-hidden="true"
                >
                  <span className="settings-template-preview-sidebar" />
                  <span className="settings-template-preview-content">
                    <span />
                    <span />
                    <span />
                  </span>
                  {preferences.template === template.id && (
                    <span className="settings-template-check"><Check size={12} /></span>
                  )}
                </span>
                <span className="settings-template-name">{palette.name}</span>
              </button>
            );
          })}
          <button
            type="button"
            className={`settings-template-choice settings-custom-template${preferences.template === "custom" ? " is-selected" : ""}`}
            aria-pressed={preferences.template === "custom"}
            onClick={() => selectTemplate("custom")}
          >
            <span
              className="settings-template-preview"
              style={{
                "--preview-primary": selectedCustomColors.primary,
                "--preview-secondary": selectedCustomColors.secondary,
                "--preview-surface": selectedCustomColors.page,
                "--preview-border": selectedCustomColors.border,
                "--preview-radius": `${preferences.customRadius}px`
              }}
              aria-hidden="true"
            >
              <span className="settings-template-preview-sidebar" />
              <span className="settings-template-preview-content">
                <span />
                <span />
                <span />
              </span>
              {preferences.template === "custom" && (
                <span className="settings-template-check"><Check size={12} /></span>
              )}
            </span>
            <span className="settings-template-name">Custom design</span>
          </button>
        </div>
        {customPaletteActive && (
          <div className="settings-custom-editor">
            <div className="settings-custom-editor-heading">
              <strong>
                Custom {activeColorMode} palette
              </strong>
              <span>Choose colors for this mode.</span>
            </div>
            <div className="settings-custom-color-grid">
              {customColorFields.map(field => (
                <label className="settings-color-field" key={field.id}>
                  <span>{field.label}</span>
                  <input
                    type="color"
                    value={selectedCustomColors[field.id]}
                    onChange={event => updateCustomColor(field.id, event.target.value)}
                    aria-label={field.label}
                  />
                </label>
              ))}
            </div>
            <label className="settings-radius-field">
              <span>Card corner radius</span>
              <input
                type="range"
                min="8"
                max="24"
                step="1"
                value={preferences.customRadius}
                onChange={event => updatePreference("customRadius", Number(event.target.value))}
              />
              <output>{preferences.customRadius}px</output>
            </label>
          </div>
        )}
      </section>

      <section className="settings-panel" aria-labelledby="font-size-setting-title">
        <div className="settings-section-heading">
          <span className="settings-icon"><Type size={18} /></span>
          <div>
            <h2 id="font-size-setting-title">Font size</h2>
            <p>Adjust text size throughout the entire workspace.</p>
          </div>
        </div>
        <div className="settings-choice-row settings-font-size-row">
          {fontSizes.map(size => (
            <button
              type="button"
              key={size.id}
              className={`settings-font-choice${preferences.fontSize === size.id ? " is-selected" : ""}`}
              aria-pressed={preferences.fontSize === size.id}
              onClick={() => updatePreference("fontSize", size.id)}
            >
              <span className={`settings-font-sample font-${size.id}`}>{size.sample}</span>
              <span className="settings-font-choice-label">
                <strong>{size.label}</strong>
                <small>{size.description}</small>
              </span>
              {preferences.fontSize === size.id && <Check size={16} />}
            </button>
          ))}
        </div>
        {preferences.fontSize === "custom" && (
          <label className="settings-custom-range">
            <span>Custom size</span>
            <input
              type="range"
              min="80"
              max="140"
              step="5"
              value={preferences.customFontScale}
              onChange={event => updatePreference("customFontScale", Number(event.target.value))}
            />
            <output>{preferences.customFontScale}%</output>
          </label>
        )}
      </section>

      <section className="settings-panel" aria-labelledby="font-family-setting-title">
        <div className="settings-section-heading">
          <span className="settings-icon"><Type size={18} /></span>
          <div>
            <h2 id="font-family-setting-title">Font style</h2>
            <p>Choose a typeface for the app.</p>
          </div>
        </div>
        <div className="settings-choice-row">
          {fontFamilies.map(font => (
            <button
              type="button"
              key={font.id}
              className={`settings-font-family-choice${preferences.fontFamily === font.id ? " is-selected" : ""}`}
              aria-pressed={preferences.fontFamily === font.id}
              onClick={() => updatePreference("fontFamily", font.id)}
              style={{
                fontFamily: font.id === "custom"
                  ? `"${preferences.customFontFamily}", "Segoe UI", sans-serif`
                  : font.family
              }}
            >
              {font.label}
              {preferences.fontFamily === font.id && <Check size={16} />}
            </button>
          ))}
        </div>
        {preferences.fontFamily === "custom" && (
          <label className="settings-custom-font-field">
            <span>Available font family</span>
            <select
              value={preferences.customFontFamily}
              onChange={event => updatePreference("customFontFamily", event.target.value)}
            >
              {availableFontFamilies.map(font => (
                <option key={font} value={font}>{font}</option>
              ))}
            </select>
            <small>Fonts unavailable on this device use a system fallback.</small>
          </label>
        )}
      </section>

      <section className="settings-panel" aria-labelledby="password-setting-title">
        <div className="settings-section-heading">
          <span className="settings-icon"><LockKeyhole size={18} /></span>
          <div>
            <h2 id="password-setting-title">Change password</h2>
            <p>Verify your current password and choose a new one.</p>
          </div>
        </div>
        <form className="settings-password-form" onSubmit={changePassword}>
          <label>
            <span>Current password</span>
            <input
              type="password"
              name="currentPassword"
              autoComplete="current-password"
              value={passwordForm.currentPassword}
              onChange={updatePasswordField}
              required
              disabled={passwordSaving}
            />
          </label>
          <label>
            <span>New password</span>
            <input
              type="password"
              name="newPassword"
              autoComplete="new-password"
              value={passwordForm.newPassword}
              onChange={updatePasswordField}
              minLength={12}
              required
              disabled={passwordSaving}
            />
          </label>
          <label>
            <span>Confirm new password</span>
            <input
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              value={passwordForm.confirmPassword}
              onChange={updatePasswordField}
              minLength={12}
              required
              disabled={passwordSaving}
            />
          </label>
          {passwordError && (
            <p className="settings-password-error" role="alert">{passwordError}</p>
          )}
          {passwordMessage && (
            <p className="settings-password-success" role="status">{passwordMessage}</p>
          )}
          <button type="submit" disabled={passwordSaving}>
            {passwordSaving ? "Changing password..." : "Update password"}
          </button>
        </form>
      </section>

      <section className="settings-panel" aria-labelledby="sessions-setting-title">
        <div className="settings-section-heading">
          <span className="settings-icon"><Shield size={18} /></span>
          <div>
            <h2 id="sessions-setting-title">Session and device management</h2>
            <p>Review where your WorkSync account is signed in and end sessions you do not recognize.</p>
          </div>
        </div>

        <div className="settings-sessions-actions">
          <button
            type="button"
            className="settings-sessions-refresh"
            onClick={() => loadSessions()}
            disabled={sessionsLoading || revokingOthers || Boolean(revokingSessionId)}
          >
            <RefreshCw size={15} />
            {sessionsLoading ? "Refreshing..." : "Refresh"}
          </button>
          <button
            type="button"
            className="settings-sessions-revoke-all"
            onClick={revokeOtherSessions}
            disabled={
              sessionsLoading ||
              sessions.filter(session => !session.isCurrent).length === 0 ||
              revokingOthers ||
              Boolean(revokingSessionId)
            }
          >
            {revokingOthers ? "Signing out..." : "Sign out other devices"}
          </button>
        </div>

        {sessionsError && (
          <p className="settings-sessions-error" role="alert">{sessionsError}</p>
        )}
        {sessionsMessage && (
          <p className="settings-sessions-success" role="status">{sessionsMessage}</p>
        )}
        {sessionsLoading ? (
          <p className="settings-sessions-empty" role="status">Loading active sessions...</p>
        ) : sessionsError ? null : sessions.length === 0 ? (
          <p className="settings-sessions-empty">No active sessions were found.</p>
        ) : (
          <ul className="settings-sessions-list">
            {sessions.map(session => (
              <li className="settings-session-item" key={session.sessionId}>
                <span className="settings-session-device-icon">
                  <MonitorSmartphone size={19} />
                </span>
                <div className="settings-session-details">
                  <div className="settings-session-title">
                    <strong>{session.deviceName}</strong>
                    {session.isCurrent && (
                      <span className="settings-session-current">This device</span>
                    )}
                  </div>
                  <span>Last active {formatSessionDate(session.lastSeenAt)}</span>
                  <span>Signed in {formatSessionDate(session.createdAt)}</span>
                </div>
                {!session.isCurrent && (
                  <button
                    type="button"
                    className="settings-session-revoke"
                    onClick={() => revokeSession(session.sessionId)}
                    disabled={revokingOthers || Boolean(revokingSessionId)}
                  >
                    {revokingSessionId === session.sessionId
                      ? "Signing out..."
                      : "Sign out"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="settings-page-footer">
        <span>Settings are saved for your account on this device.</span>
        <button
          type="button"
          className="settings-reset-btn"
          onClick={() => onPreferencesChange({ ...DEFAULT_USER_PREFERENCES })}
        >
          <RotateCcw size={15} />
          Reset to defaults
        </button>
      </footer>
    </section>
  );
}
