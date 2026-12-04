import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, Trash2, X } from "lucide-react";
import { apiUrl, authenticatedFetch } from "../utils/api.js";
import "./NotificationCenter.css";

async function notificationRequest(path = "", options = {}) {
  const token = localStorage.getItem("authToken");
  if (!token) {
    throw new Error("Please sign in again to view notifications.");
  }

  const response = await authenticatedFetch(apiUrl(`/notifications${path}`), {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error(`Notifications API returned HTTP ${response.status}.`);
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || "Unable to update notifications.");
  }

  return result;
}

function formatCreatedAt(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function NotificationCenter() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");

  const refreshNotifications = useCallback(async (signal) => {
    try {
      const result = await notificationRequest("", { signal });
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
      setError("");
    } catch (loadError) {
      if (loadError.name !== "AbortError") {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load notifications."
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => refreshNotifications(controller.signal);

    refresh();
    const intervalId = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);

    return () => {
      controller.abort();
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refresh);
    };
  }, [refreshNotifications]);

  const markAsRead = async (id) => {
    setUpdating(true);
    setError("");
    try {
      await notificationRequest(`/${encodeURIComponent(id)}/read`, {
        method: "PATCH",
      });
      await refreshNotifications();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to mark the notification as read."
      );
    } finally {
      setUpdating(false);
    }
  };

  const markAllAsRead = async () => {
    setUpdating(true);
    setError("");
    try {
      await notificationRequest("/read-all", { method: "PATCH" });
      await refreshNotifications();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to mark notifications as read."
      );
    } finally {
      setUpdating(false);
    }
  };

  const clearReadNotifications = async () => {
    setUpdating(true);
    setError("");
    try {
      await notificationRequest("/read", { method: "DELETE" });
      await refreshNotifications();
    } catch (clearError) {
      setError(
        clearError instanceof Error
          ? clearError.message
          : "Unable to clear read notifications."
      );
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="notification-center">
      <button
        type="button"
        className="notification-trigger"
        aria-label={
          unreadCount > 0
            ? `Notifications, ${unreadCount} unread`
            : "Notifications"
        }
        aria-expanded={isOpen}
        onClick={() => {
          setIsOpen(value => !value);
          if (!isOpen) refreshNotifications();
        }}
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="notification-badge">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className="notification-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsOpen(false);
          }}
        >
          <section
            className="notification-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="notification-title"
            onMouseDown={event => event.stopPropagation()}
          >
            <header className="notification-header">
              <div>
                <h2 id="notification-title">Notifications</h2>
                <p>
                  {unreadCount === 0
                    ? "You are all caught up."
                    : `${unreadCount} unread`}
                </p>
              </div>
              <div className="notification-header-actions">
                <button
                  type="button"
                  className="notification-mark-all"
                  aria-label="Mark all notifications as read"
                  onClick={markAllAsRead}
                  disabled={updating || unreadCount === 0}
                >
                  <CheckCheck size={16} />
                  <span>Mark all read</span>
                </button>
                <button
                  type="button"
                  className="notification-clear-all"
                  aria-label="Clear all read notifications"
                  title={
                    unreadCount > 0
                      ? "Mark all notifications as read before clearing them"
                      : "Clear all read notifications"
                  }
                  onClick={clearReadNotifications}
                  disabled={updating || unreadCount > 0 || notifications.length === 0}
                >
                  <Trash2 size={15} />
                  <span>Clear all</span>
                </button>
                <button
                  type="button"
                  className="notification-close"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close notifications"
                >
                  <X size={19} />
                </button>
              </div>
            </header>

            {error && (
              <div className="notification-error" role="alert">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => refreshNotifications()}
                >
                  Retry
                </button>
              </div>
            )}

            <div className="notification-list" aria-live="polite">
              {loading ? (
                <p className="notification-empty">Loading notifications…</p>
              ) : notifications.length === 0 ? (
                <p className="notification-empty">No notifications yet.</p>
              ) : (
                notifications.map(notification => (
                  <button
                    type="button"
                    className={`notification-item ${
                      notification.isRead ? "" : "unread"
                    }`}
                    key={notification.id}
                    onClick={() => {
                      if (!notification.isRead && !updating) {
                        markAsRead(notification.id);
                      }
                    }}
                    disabled={updating}
                  >
                    <span className="notification-item-indicator" />
                    <span className="notification-item-content">
                      <strong>{notification.title}</strong>
                      <span>{notification.message}</span>
                      <time dateTime={notification.createdAt}>
                        {formatCreatedAt(notification.createdAt)}
                      </time>
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
