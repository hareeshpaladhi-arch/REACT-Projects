
import { useEffect, useRef, useState } from "react";

import {
  LayoutDashboard,
  Clock,
  CalendarPlus,
  ClipboardCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  UserRound,
  Mail,
  Briefcase,
  CalendarDays as CalendarIcon,
  Camera,
  Pencil,
  X,
  Save,
  Building2,
  User,
  IdCard,
  LogOut,
  Settings2
} from "lucide-react";

import NotificationCenter from "../components/NotificationCenter.jsx";
import { usePopup } from "../components/PopupContext.js";
import { API_BASE_URL, apiUrl, authenticatedFetch } from "../utils/api.js";
import { clearAuthSession } from "../utils/authSession.js";
import "./Sidebar.css";

const menuItems = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Timesheet", icon: Clock },
  { name: "Leaves", icon: CalendarPlus },
  { name: "Approvals", icon: ClipboardCheck },
  { name: "Calendar", icon: CalendarDays },
  { name: "Settings", icon: Settings2 }
];

function isAdminEmployee() {
  try {
    const currentEmployee = JSON.parse(
      localStorage.getItem("currentEmployee") || "{}"
    );

    return String(currentEmployee.role || "").trim().toLowerCase() === "admin";
  } catch (error) {
    console.error("Unable to read employee role:", error);
    return false;
  }
}

const defaultProfile = {
  name: "Employee",
  employeeId: "",
  designation: "",
  department: "",
  email: "",
  joiningDate: "",
  role: "",
  profileImage: ""
};

const MAX_PROFILE_IMAGE_SIZE_BYTES = 1024 * 1024;
const PROFILE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function mapEmployeeProfile(employee) {
  return {
    ...defaultProfile,
    name: employee.employeeName || "",
    employeeId: employee.employeeId || "",
    designation: employee.designation || "",
    department: employee.department || "",
    email: employee.email || "",
    joiningDate: employee.joiningDate || "",
    role: employee.role || "",
    profileImage: employee.profileImage || ""
  };
}

async function profileRequest({ method = "GET", body, signal } = {}) {
  const token = localStorage.getItem("authToken");
  if (!token) {
    throw new Error("Please sign in again to access your profile.");
  }

  const response = await authenticatedFetch(apiUrl("/auth/profile"), {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal
  });

  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error(
      `Profile API returned a non-JSON response (HTTP ${response.status}) from ${API_BASE_URL}. ` +
      "Check the Vercel function logs."
    );
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || "Unable to load employee profile.");
  }

  return result;
}

export default function Sidebar({
  activeMenu,
  onMenuClick,
  onLogout
}) {
  const { notify } = usePopup();
  const profileImageInputRef = useRef(null);

  const [profile, setProfile] = useState(defaultProfile);
  const [formData, setFormData] = useState(profile);
  const [isAdmin, setIsAdmin] = useState(isAdminEmployee);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const [showProfile, setShowProfile] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    profileRequest({ signal: controller.signal })
      .then(employee => {
        const liveProfile = mapEmployeeProfile(employee);
        setProfile(liveProfile);
        setFormData(liveProfile);
        setIsAdmin(liveProfile.role.trim().toLowerCase() === "admin");
      })
      .catch(loadError => {
        if (loadError.name !== "AbortError") {
          setProfileError(
            loadError instanceof TypeError
              ? "Unable to connect to the server to load your profile."
              : loadError instanceof Error
                ? loadError.message
                : "Unable to load employee profile."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setProfileLoading(false);
        }
      });

    return () => controller.abort();
  }, []);

  // OPEN PROFILE
  const openProfile = () => {
    setFormData(profile);
    setIsEditing(false);
    setProfileError("");
    setShowProfile(true);
  };

  // CLOSE PROFILE
  const closeProfile = () => {
    setShowProfile(false);
    setIsEditing(false);
    setFormData(profile);
    setProfileError("");
  };

  // PROFILE INPUT CHANGE
  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const handleProfileImageChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!PROFILE_IMAGE_TYPES.includes(file.type)) {
      setProfileError("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_PROFILE_IMAGE_SIZE_BYTES) {
      setProfileError("Profile images must be 1 MB or smaller.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setProfileError("Unable to read the selected profile image.");
        return;
      }

      setFormData(current => ({ ...current, profileImage: reader.result }));
      setProfileError("");
    };
    reader.onerror = () => {
      setProfileError("Unable to read the selected profile image.");
    };
    reader.readAsDataURL(file);
  };

  // SAVE PROFILE
  const saveProfile = async () => {
    setProfileError("");
    setProfileSaving(true);

    try {
      const employee = await profileRequest({
        method: "PUT",
        body: {
          department: formData.department.trim(),
          designation: formData.designation.trim(),
          joiningDate: formData.joiningDate,
          profileImage: formData.profileImage
        }
      });
      const liveProfile = mapEmployeeProfile(employee);

      setProfile(liveProfile);
      setFormData(liveProfile);
      setIsAdmin(liveProfile.role.trim().toLowerCase() === "admin");
      setIsEditing(false);
      notify("Profile updated successfully.");
    } catch (saveError) {
      setProfileError(
        saveError instanceof TypeError
          ? "Unable to connect to the server to save your profile."
          : saveError instanceof Error
            ? saveError.message
            : "Unable to update employee profile."
      );
    } finally {
      setProfileSaving(false);
    }
  };

  // CANCEL PROFILE EDITING
  const cancelEditing = () => {
    setFormData(profile);
    setIsEditing(false);
    setProfileError("");
  };

  // OPEN LOGOUT CONFIRMATION
  const handleLogout = () => {
    setLogoutError("");
    setShowLogoutConfirm(true);
  };

  // CANCEL LOGOUT
  const cancelLogout = () => {
    setShowLogoutConfirm(false);
    setLogoutError("");
  };

  // CONFIRM LOGOUT
  const completeLocalLogout = () => {
    setShowLogoutConfirm(false);
    if (typeof onLogout === "function") {
      onLogout();
    } else {
      clearAuthSession();
      window.location.replace("/login");
    }
  };

  const confirmLogout = async () => {
    if (isLoggingOut) return;

    setIsLoggingOut(true);
    setLogoutError("");

    try {
      const token = localStorage.getItem("authToken");
      if (token) {
        const response = await authenticatedFetch(apiUrl("/sessions/logout"), {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` }
        });

        if (!response.ok && response.status !== 401) {
          const result = response.headers
            .get("content-type")
            ?.includes("application/json")
            ? await response.json()
            : {};
          throw new Error(result.message || "Unable to revoke this session.");
        }
      }

      setShowProfile(false);
      completeLocalLogout();
    } catch (error) {
      setLogoutError(
        error instanceof Error
          ? `Could not revoke this session: ${error.message}`
          : "Could not revoke this session. You can still sign out on this device."
      );
      setIsLoggingOut(false);
    }
  };

  // DYNAMIC LOGGED-IN USER NAME
  const displayName = profile.name || "Employee";

  // USER INITIALS
  const initials = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  // PROFILE FIELDS
  const fields = [
    {
      label: "Full Name",
      name: "name",
      icon: User,
      type: "text",
      editable: false
    },
    {
      label: "Employee ID",
      name: "employeeId",
      icon: IdCard,
      type: "text",
      editable: false
    },
    {
      label: "Designation",
      name: "designation",
      icon: Briefcase,
      type: "text",
      editable: true
    },
    {
      label: "Department",
      name: "department",
      icon: Building2,
      type: "text",
      editable: true
    },
    {
      label: "Email Address",
      name: "email",
      icon: Mail,
      type: "email",
      editable: false
    },
    {
      label: "Joining Date",
      name: "joiningDate",
      icon: CalendarIcon,
      type: "date",
      editable: true
    },
    {
      label: "Role",
      name: "role",
      icon: UserRound,
      type: "text",
      editable: false
    }
  ];

  return (
    <>
      {/* SIDEBAR */}
      <aside className={`sidebar${isCollapsed ? " sidebar-collapsed" : ""}`}>

        {/* BRAND */}
        <div className="sidebar-brand">
          <div className="sidebar-brand-identity">
            <svg
              className="brand-icon"
              viewBox="0 0 64 64"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient
                  id="workSyncLogo"
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="1"
                >
                  <stop offset="0%" stopColor="var(--app-accent-color)" />
                  <stop offset="100%" stopColor="var(--app-accent-color)" />
                </linearGradient>
              </defs>

              <rect
                width="64"
                height="64"
                rx="17"
                fill="url(#workSyncLogo)"
              />

              <path
                d="M13 19 L22 44 L32 27 L42 44 L51 19"
                fill="none"
                stroke="#ffffff"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              <circle
                cx="48"
                cy="47"
                r="10"
                fill="#22B889"
                stroke="#ffffff"
                strokeWidth="2"
              />

              <path
                d="M43.5 47 L47 50.5 L53 43.5"
                fill="none"
                stroke="#ffffff"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            <span>WorkSync</span>
          </div>
          <NotificationCenter />
        </div>

        {/* MENU */}
        <div className="sidebar-section-header">
          <div className="sidebar-label">WORKSPACE</div>
          <button
            type="button"
            className="sidebar-toggle-btn"
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!isCollapsed}
            aria-controls="sidebar-menu"
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setIsCollapsed(collapsed => !collapsed)}
          >
            {isCollapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
        </div>

        <nav className="sidebar-menu" id="sidebar-menu">
          {menuItems
            .filter(item => item.name !== "Approvals" || isAdmin)
            .map((item) => {
              const Icon = item.icon;
              const menuName =
                isAdmin && item.name === "Dashboard"
                  ? "Admin Dashboard"
                  : item.name;

              return (
                <button
                  key={item.name}
                  type="button"
                  aria-label={menuName}
                  title={menuName}
                  className={`sidebar-item ${
                    activeMenu === item.name ? "active" : ""
                  }`}
                  onClick={() => onMenuClick?.(item.name)}
                >
                  <Icon size={19} />
                  <span>{menuName}</span>
                </button>
              );
            })}
        </nav>

        {/* SIDEBAR BOTTOM */}
        <div className="sidebar-bottom">

          {/* MY ACCOUNT */}
          <button
            type="button"
            className="sidebar-footer"
            aria-label="Open my account"
            title="My Account"
            onClick={openProfile}
          >
            <div className="user-avatar">
              {profile.profileImage
                ? <img src={profile.profileImage} alt="" />
                : initials}
            </div>

            <div className="sidebar-user-info">
              <strong>{displayName}</strong>
              <small>My Account</small>
            </div>

            <Pencil
              className="account-edit-icon"
              size={15}
            />
          </button>

          {/* SIGN OUT */}
          <button
            type="button"
            className="sidebar-logout-btn"
            aria-label="Sign out"
            title="Sign Out"
            onClick={handleLogout}
          >
            <LogOut size={19} />
            <span>Sign Out</span>
          </button>

        </div>
      </aside>

      {/* PROFILE MODAL */}
      {showProfile && (
        <div
          className="profile-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              closeProfile();
            }
          }}
        >
          <section
            className="profile-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-title"
          >

            {/* HEADER */}
            <div className="profile-modal-header">
              <div>
                <h2 id="profile-title">My Profile</h2>
                <p>
                  View employee records and update editable details
                </p>
              </div>

              <button
                type="button"
                className="profile-close-btn"
                onClick={closeProfile}
                aria-label="Close profile"
              >
                <X size={21} />
              </button>
            </div>

            {/* CONTENT */}
            <div className="profile-modal-content">

              {/* PROFILE HERO */}
              <div className="profile-hero">
                <div className="profile-photo-wrap">
                  {formData.profileImage ? (
                    <img
                      className="profile-photo"
                      src={formData.profileImage}
                      alt={`${formData.name || "Employee"} profile`}
                    />
                  ) : (
                    <div className="profile-photo-placeholder">{initials}</div>
                  )}
                  {isEditing && (
                    <>
                      <input
                        ref={profileImageInputRef}
                        className="profile-image-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleProfileImageChange}
                        disabled={profileSaving}
                      />
                      <button
                        type="button"
                        className="profile-camera-btn"
                        aria-label="Change profile image"
                        title="Change profile image"
                        onClick={() => profileImageInputRef.current?.click()}
                        disabled={profileSaving}
                      >
                        <Camera size={15} />
                      </button>
                    </>
                  )}
                </div>

                <div className="profile-hero-details">
                  <h3>{formData.name || "Employee Name"}</h3>

                  <p>
                    {formData.designation || "Designation"}
                  </p>

                  <span className="profile-employee-badge">
                    {formData.employeeId || "Employee ID"}
                  </span>
                </div>

                {!isEditing && (
                  <button
                    type="button"
                    className="profile-edit-btn"
                    disabled={profileLoading || !profile.employeeId}
                    onClick={() => {
                      setProfileError("");
                      setIsEditing(true);
                    }}
                  >
                    <Pencil size={15} />
                    Edit Profile
                  </button>
                )}
              </div>

              {/* PROFILE FIELDS */}
              <div className="profile-section-heading">
                  <h3>Employee Table Details</h3>

                {isEditing && (
                  <span>Editing mode</span>
                )}
              </div>

              {profileLoading && (
                <p className="profile-status">Loading profile from the employee table...</p>
              )}
              {profileError && (
                <p className="profile-error" role="alert">{profileError}</p>
              )}

              <div className="profile-fields-grid">
                {fields.map((field) => {
                  const Icon = field.icon;

                  return (
                    <div
                      className="profile-field"
                      key={field.name}
                    >
                      <label htmlFor={`profile-${field.name}`}>
                        <Icon size={15} />
                        {field.label}
                      </label>

                      {isEditing && field.editable ? (
                        <input
                          id={`profile-${field.name}`}
                          type={field.type}
                          name={field.name}
                          value={formData[field.name] || ""}
                          onChange={handleChange}
                          placeholder={`Enter ${field.label.toLowerCase()}`}
                          disabled={profileSaving}
                        />
                      ) : (
                        <div className="profile-field-value">
                          {field.type === "date" &&
                          formData[field.name]
                            ? new Date(
                                formData[field.name] + "T00:00:00"
                              ).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric"
                              })
                            : formData[field.name] || "Not provided"}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* FOOTER */}
            <div className="profile-modal-footer">
              {isEditing ? (
                <>
                  <button
                    type="button"
                    className="profile-cancel-btn"
                    onClick={cancelEditing}
                    disabled={profileSaving}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className="profile-save-btn"
                    onClick={saveProfile}
                    disabled={profileSaving}
                  >
                    <Save size={16} />
                    {profileSaving ? "Saving..." : "Save Changes"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="profile-done-btn"
                  onClick={closeProfile}
                >
                  Done
                </button>
              )}
            </div>

          </section>
        </div>
      )}

      {/* SIGN OUT CONFIRMATION MODAL */}
      {showLogoutConfirm && (
        <div
          className="logout-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              cancelLogout();
            }
          }}
        >
          <section
            className="logout-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
          >

            {/* LOGOUT ICON */}
            <div className="logout-icon-wrapper">
              <LogOut size={27} />
            </div>

            {/* MESSAGE */}
            <h2 id="logout-title">Sign Out?</h2>

            <p>
              Are you sure you want to sign out of your
              WorkSync account?
            </p>
            {logoutError && (
              <p className="logout-error" role="alert">{logoutError}</p>
            )}

            {/* ACTION BUTTONS */}
            <div className="logout-modal-actions">

              <button
                type="button"
                className="logout-cancel-btn"
                onClick={cancelLogout}
                disabled={isLoggingOut}
              >
                Cancel
              </button>

              <button
                type="button"
                className="logout-confirm-btn"
                onClick={confirmLogout}
                disabled={isLoggingOut}
              >
                <LogOut size={16} />
                Yes, Sign Out
              </button>

              {logoutError && (
                <button
                  type="button"
                  className="logout-local-btn"
                  onClick={completeLocalLogout}
                  disabled={isLoggingOut}
                >
                  Sign out here only
                </button>
              )}

            </div>
          </section>
        </div>
      )}

    </>
  );
}
