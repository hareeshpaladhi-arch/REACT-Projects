import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { PopupContext } from "./PopupContext.js";
import "./PopupProvider.css";

export default function PopupProvider({ children }) {
  const [toast, setToast] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const toastTimerRef = useRef(null);
  const toastIdRef = useRef(0);
  const confirmationResolverRef = useRef(null);
  const dialogRef = useRef(null);
  const cancelButtonRef = useRef(null);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const notify = useCallback((message, type = "success") => {
    if (typeof message !== "string" || !message.trim()) {
      throw new TypeError("Popup notifications require a message.");
    }
    if (!["success", "error", "info"].includes(type)) {
      throw new TypeError(`Unsupported popup notification type: ${type}`);
    }

    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }

    const id = ++toastIdRef.current;
    setToast({ id, message: message.trim(), type });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(current => current?.id === id ? null : current);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  const settleConfirmation = useCallback(confirmed => {
    const resolve = confirmationResolverRef.current;
    confirmationResolverRef.current = null;
    setConfirmation(null);
    resolve?.(confirmed);
  }, []);

  const confirm = useCallback(options => new Promise(resolve => {
    confirmationResolverRef.current?.(false);
    confirmationResolverRef.current = resolve;
    setConfirmation({
      title: options.title,
      message: options.message,
      confirmLabel: options.confirmLabel || "Confirm",
      cancelLabel: options.cancelLabel || "Cancel",
      tone: options.tone === "primary" ? "primary" : "danger"
    });
  }), []);

  useEffect(() => {
    if (!confirmation) return undefined;

    const previousFocus = document.activeElement;
    const handleKeyDown = event => {
      if (event.key === "Escape") {
        event.preventDefault();
        settleConfirmation(false);
        return;
      }

      if (event.key !== "Tab") return;
      const buttons = Array.from(
        dialogRef.current?.querySelectorAll("button:not(:disabled)") || []
      );
      if (!buttons.length) return;

      if (event.shiftKey && document.activeElement === buttons[0]) {
        event.preventDefault();
        buttons[buttons.length - 1].focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === buttons[buttons.length - 1]
      ) {
        event.preventDefault();
        buttons[0].focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    cancelButtonRef.current?.focus();

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, [confirmation, settleConfirmation]);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    confirmationResolverRef.current?.(false);
    confirmationResolverRef.current = null;
  }, []);

  const ToastIcon = toast?.type === "error"
    ? AlertTriangle
    : toast?.type === "info"
      ? Info
      : CheckCircle2;
  const popupActions = useMemo(
    () => ({ notify, confirm }),
    [notify, confirm]
  );

  return (
    <PopupContext.Provider value={popupActions}>
      {children}

      <div className="popup-toast-viewport">
        {toast && (
          <div
            key={toast.id}
            className={`popup-toast is-${toast.type}`}
            role={toast.type === "error" ? "alert" : "status"}
            aria-live={toast.type === "error" ? "assertive" : "polite"}
            aria-atomic="true"
          >
            <ToastIcon size={20} aria-hidden="true" />
            <p>{toast.message}</p>
            <button
              type="button"
              className="popup-toast-dismiss"
              aria-label="Dismiss notification"
              onClick={dismissToast}
            >
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {confirmation && (
        <div
          className="popup-confirm-overlay"
          onMouseDown={event => {
            if (event.target === event.currentTarget) {
              settleConfirmation(false);
            }
          }}
        >
          <section
            ref={dialogRef}
            className={`popup-confirm-dialog is-${confirmation.tone}`}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="popup-confirm-title"
            aria-describedby="popup-confirm-message"
          >
            <div className="popup-confirm-icon" aria-hidden="true">
              <AlertTriangle size={21} />
            </div>
            <h2 id="popup-confirm-title">{confirmation.title}</h2>
            <p id="popup-confirm-message">{confirmation.message}</p>
            <div className="popup-confirm-actions">
              <button
                ref={cancelButtonRef}
                type="button"
                className="popup-confirm-cancel"
                onClick={() => settleConfirmation(false)}
              >
                {confirmation.cancelLabel}
              </button>
              <button
                type="button"
                className="popup-confirm-accept"
                onClick={() => settleConfirmation(true)}
              >
                {confirmation.confirmLabel}
              </button>
            </div>
          </section>
        </div>
      )}
    </PopupContext.Provider>
  );
}
