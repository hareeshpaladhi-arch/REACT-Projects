import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { apiUrl, authenticatedFetch } from "../utils/api.js";
import "./LeaveDocumentPreview.css";

const supportedDocumentTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png"
]);

export default function LeaveDocumentPreview({
  leaveId,
  fileName,
  onClose
}) {
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let previewUrl = "";

    async function loadDocument() {
      try {
        const token = localStorage.getItem("authToken");
        if (!token) {
          throw new Error("Please sign in again to view this document.");
        }

        const response = await authenticatedFetch(
          apiUrl(`/leaves/${encodeURIComponent(leaveId)}/document`),
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal
          }
        );

        if (!response.ok) {
          let message = `Unable to load the document (HTTP ${response.status}).`;
          if (response.headers.get("content-type")?.includes("application/json")) {
            const result = await response.json();
            message = result.message || message;
          }
          throw new Error(message);
        }

        const contentType = response.headers
          .get("content-type")
          ?.split(";")[0]
          .trim();
        if (!supportedDocumentTypes.has(contentType)) {
          throw new Error("This document format cannot be previewed.");
        }

        const blob = await response.blob();
        previewUrl = URL.createObjectURL(blob);
        if (controller.signal.aborted) {
          URL.revokeObjectURL(previewUrl);
          previewUrl = "";
          return;
        }

        setPreview({ url: previewUrl, contentType });
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof TypeError
              ? "Unable to connect to the server to load this document."
              : loadError instanceof Error
                ? loadError.message
                : "Unable to load the document."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadDocument();
    return () => {
      controller.abort();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [leaveId]);

  return (
    <div
      className="leave-document-preview-overlay"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="leave-document-preview-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="leave-document-preview-title"
      >
        <header className="leave-document-preview-header">
          <div>
            <h2 id="leave-document-preview-title">Supporting document</h2>
            <p>{fileName}</p>
          </div>
          <button
            type="button"
            aria-label="Close document preview"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>

        <div className="leave-document-preview-content">
          {loading && <p role="status">Loading document...</p>}
          {error && <p className="leave-document-preview-error" role="alert">{error}</p>}
          {!loading && !error && preview?.contentType === "application/pdf" && (
            <iframe src={preview.url} title={fileName} />
          )}
          {!loading && !error && preview?.contentType.startsWith("image/") && (
            <img src={preview.url} alt={fileName} />
          )}
        </div>
      </section>
    </div>
  );
}
