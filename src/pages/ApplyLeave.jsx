
import { useEffect, useMemo, useState } from "react";
import {
  Plus, CalendarDays, XCircle,
  Pencil, Search, X, Upload, FileText, Palmtree,
  HeartPulse, Briefcase, Save, Paperclip, AlertCircle, Image, Eye
} from "lucide-react";
import { API_BASE_URL, apiUrl, authenticatedFetch } from "../utils/api.js";
import LeaveDocumentPreview from "../components/LeaveDocumentPreview.jsx";
import "./ApplyLeave.css";

const MAX_LEAVE_DOCUMENT_BYTES = 1024 * 1024;
const leaveDocumentTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png"
]);

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Unable to read the selected document."));
      }
    });
    reader.addEventListener("error", () => {
      reject(new Error("Unable to read the selected document."));
    });
    reader.readAsDataURL(file);
  });
}

async function leaveRequest(path, { method = "GET", body, signal } = {}) {
  const token = localStorage.getItem("authToken");
  if (!token) {
    throw new Error("Please sign in again to access your leave requests.");
  }

  const response = await authenticatedFetch(apiUrl(`/leaves${path}`), {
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
      `Leave API returned a non-JSON response (HTTP ${response.status}) from ${API_BASE_URL}. ` +
      "Check the Vercel function logs."
    );
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || "Leave request failed.");
  }

  return result;
}

const balanceCardTemplates = [
  { name: "Casual Leave", color: "purple", icon: Palmtree },
  { name: "Sick Leave", color: "blue", icon: HeartPulse },
  { name: "Earned Leave", color: "orange", icon: Briefcase }
];

function addBalancePresentation(balances) {
  return balances.map(balance => {
    const template = balanceCardTemplates.find(
      item => item.name === balance.name
    );

    if (!template) {
      throw new Error(`Unsupported leave balance type: ${balance.name}`);
    }

    return { ...balance, ...template };
  });
}

const emptyForm = {
  type: "Casual Leave",
  from: "",
  to: "",
  reason: "",
  attachment: null
};

function calculateLeaveDays(from, to) {
  if (!from || !to || to < from) return 0;

  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  let days = 0;

  while (start <= end) {
    const day = start.getDay();
    if (day !== 0 && day !== 6) days++;
    start.setDate(start.getDate() + 1);
  }

  return days;
}

function formatDate(date) {
  if (!date) return "—";

  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function getAttachmentKind(attachment) {
  if (!attachment) return "file";

  const name = typeof attachment === "string"
    ? attachment
    : attachment.name || "";
  const type = typeof attachment === "string"
    ? ""
    : attachment.type || "";

  if (type === "application/pdf" || /\.pdf$/i.test(name)) return "pdf";
  if (type.startsWith("image/") || /\.(jpe?g|png)$/i.test(name)) return "image";
  return "file";
}

export default function ApplyLeave() {
  const [leaves, setLeaves] = useState([]);
  const [balances, setBalances] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [cancelId, setCancelId] = useState(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState("");
  const [documentPreview, setDocumentPreview] = useState(null);
  const [viewingLeave, setViewingLeave] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    leaveRequest("/", { signal: controller.signal })
      .then(result => {
        setLeaves(result.leaves);
        setBalances(addBalancePresentation(result.balances));
      })
      .catch(loadError => {
        if (loadError.name !== "AbortError") {
          setPageError(loadError.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    return () => {
      if (attachmentPreviewUrl) {
        URL.revokeObjectURL(attachmentPreviewUrl);
      }
    };
  }, [attachmentPreviewUrl]);

  const leaveDays = calculateLeaveDays(form.from, form.to);

  const balanceCards = balances;

  const filteredLeaves = useMemo(() => {
    const query = search.trim().toLowerCase();

    return leaves
      .filter(item => {
        const matchesSearch =
          item.type.toLowerCase().includes(query) ||
          item.reason.toLowerCase().includes(query);

        const matchesStatus =
          filter === "All" || item.status === filter;

        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => b.from.localeCompare(a.from));
  }, [leaves, search, filter]);

  const pendingCount = leaves.filter(
    item => item.status === "Pending"
  ).length;

  const approvedCount = leaves.filter(
    item => item.status === "Approved"
  ).length;

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
    setAttachmentPreviewUrl("");
    setError("");
    setPageError("");
    setShowModal(true);
  };

  const openEdit = leave => {
    if (leave.status !== "Pending") return;

    setEditingId(leave.id);
    setForm({
      type: leave.type,
      from: leave.from,
      to: leave.to,
      reason: leave.reason,
      attachment: leave.attachment || null
    });
    setAttachmentPreviewUrl("");
    setError("");
    setPageError("");
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingId(null);
    setForm({ ...emptyForm });
    setAttachmentPreviewUrl("");
    setError("");
  };

  const updateField = (field, value) => {
    setForm(previous => ({
      ...previous,
      [field]: value
    }));
    setError("");
  };

  const handleAttachmentChange = event => {
    const attachment = event.target.files?.[0] || null;
    event.target.value = "";
    if (attachment && !leaveDocumentTypes.has(attachment.type)) {
      setError("Choose a PDF, JPG, or PNG document.");
      return;
    }
    if (attachment && attachment.size > MAX_LEAVE_DOCUMENT_BYTES) {
      setError("Leave documents must be 1 MB or smaller.");
      return;
    }
    updateField("attachment", attachment);
    setAttachmentPreviewUrl(
      attachment && getAttachmentKind(attachment) === "image"
        ? URL.createObjectURL(attachment)
        : ""
    );
  };

  const handleSubmit = async event => {
    event.preventDefault();

    if (!form.from || !form.to || !form.reason.trim()) {
      setError("Please complete all required fields.");
      return;
    }

    if (form.to < form.from) {
      setError("End date cannot be earlier than start date.");
      return;
    }

    if (leaveDays <= 0) {
      setError("Selected dates contain no working days.");
      return;
    }

    const balance = balanceCards.find(
      item => item.name === form.type
    );

    const pendingDays = leaves
      .filter(item =>
        item.type === form.type &&
        item.status === "Pending" &&
        item.id !== editingId
      )
      .reduce((sum, item) => sum + item.days, 0);

    const available = balance
      ? balance.remaining - pendingDays
      : 0;

    if (leaveDays > Math.max(0, available)) {
      setError(
        `Insufficient ${form.type} balance. Available: ${Math.max(
          0,
          available
        )} days.`
      );
      return;
    }

    const hasOverlap = leaves.some(item => {
      if (item.id === editingId) return false;
      if (item.status === "Rejected" || item.status === "Cancelled") {
        return false;
      }

      return (
        form.from <= item.to &&
        form.to >= item.from
      );
    });

    if (hasOverlap) {
      setError(
        "You already have a pending or approved leave request during these dates."
      );
      return;
    }

    setSaving(true);
    setError("");

    try {
      const attachment = typeof form.attachment === "string"
        ? form.attachment
        : form.attachment?.name || null;
      const attachmentData = form.attachment && typeof form.attachment !== "string"
        ? await readFileAsDataUrl(form.attachment)
        : null;
      const savedLeave = await leaveRequest(
        editingId ? `/${encodeURIComponent(editingId)}` : "",
        {
          method: editingId ? "PUT" : "POST",
          body: {
            type: form.type,
            from: form.from,
            to: form.to,
            reason: form.reason.trim(),
            attachment,
            attachmentData
          }
        }
      );

      if (editingId) {
        setLeaves(previous =>
          previous.map(item => item.id === editingId ? savedLeave : item)
        );
      } else {
        setLeaves(previous => [savedLeave, ...previous]);
      }

      closeModal();
      setPageError("");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    try {
      const updatedLeave = await leaveRequest(
        `/${encodeURIComponent(cancelId)}/cancel`,
        { method: "PATCH" }
      );
      setLeaves(previous =>
        previous.map(item => item.id === cancelId ? updatedLeave : item)
      );
      setCancelId(null);
      setPageError("");
    } catch (cancelError) {
      setPageError(cancelError.message);
      setCancelId(null);
    }
  };

  const handleDelete = async id => {
    try {
      await leaveRequest(`/${encodeURIComponent(id)}`, { method: "DELETE" });
      setLeaves(previous => previous.filter(item => item.id !== id));
      setPageError("");
      try {
        const refreshed = await leaveRequest("");
        setBalances(addBalancePresentation(refreshed.balances));
      } catch (refreshError) {
        setPageError(refreshError.message);
      }
    } catch (deleteError) {
      setPageError(deleteError.message);
    }
  };

  const selectedAttachmentName = attachment => {
    if (!attachment) return "Choose a file to upload";
    return typeof attachment === "string"
      ? attachment
      : attachment.name;
  };

  return (
    <div className="apply-leave-page">

      {/* Header */}
      <header className="leave-page-header">
        <div>
          <span className="leave-eyebrow">TIME OFF MANAGEMENT</span>
          <h1>Apply Leave</h1>
          <p>
            Manage your leave requests and track your available balance.
          </p>
        </div>

        <button
          className="leave-primary-btn"
          type="button"
          onClick={openAdd}
        >
          <Plus size={17} />
          Apply for Leave
        </button>
      </header>

      {loading && <p className="leave-page-status">Loading leave data...</p>}
      {pageError && (
        <p className="leave-page-error" role="alert">{pageError}</p>
      )}

      {/* Single row of leave balance cards */}
      <section className="leave-balance-grid">
        {balanceCards.map(item => {
          const Icon = item.icon;

          return (
            <article className="leave-balance-card" key={item.name}>
              <div className={`leave-balance-icon ${item.color}`}>
                <Icon size={19} />
              </div>

              <div className="leave-balance-content">
                <div className="leave-balance-numbers">
                  <h2>{item.remaining}</h2>
                  <span>/ {item.total} days</span>
                </div>

                <p className="leave-balance-name">
                  {item.name}
                  <span>{item.used} used</span>
                </p>
              </div>
            </article>
          );
        })}
      </section>

      {/* Applications table */}
      <section className="leave-application-card">
        <div className="leave-table-heading">
          <div>
            <h2>My Leave Applications</h2>
            <p>
              {leaves.length} applications · {pendingCount} pending ·{" "}
              {approvedCount} approved
            </p>
          </div>

          <span className="leave-record-count">
            {filteredLeaves.length} Records
          </span>
        </div>

        <div className="leave-toolbar">
          <div className="leave-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Search leave type or reason..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
            {search && (
              <button
                type="button"
                title="Clear search"
                onClick={() => setSearch("")}
              >
                <X size={15} />
              </button>
            )}
          </div>

          <select
            className="leave-filter"
            value={filter}
            onChange={event => setFilter(event.target.value)}
          >
            <option value="All">All Status</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        <div className="leave-table-wrapper">
          <table className="leave-table">
            <thead>
              <tr>
                <th>Leave Type</th>
                <th>From Date</th>
                <th>To Date</th>
                <th>Days</th>
                <th>Reason</th>
                <th>Document</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading && (
                <tr>
                  <td colSpan="8" className="leave-empty">Loading leave requests...</td>
                </tr>
              )}
              {!loading && filteredLeaves.map(item => (
                <tr key={item.id}>
                  <td>
                    <strong className="leave-type-text">
                      {item.type}
                    </strong>
                  </td>

                  <td>{formatDate(item.from)}</td>
                  <td>{formatDate(item.to)}</td>

                  <td>
                    <strong>{item.days} days</strong>
                  </td>

                  <td className="leave-reason">
                    {item.reason}
                  </td>

                  <td>
                    {item.attachment ? (
                      <button
                        type="button"
                        className="leave-document-name leave-document-preview-trigger"
                        title={selectedAttachmentName(item.attachment)}
                        onClick={() => setDocumentPreview({
                          id: item.id,
                          fileName: selectedAttachmentName(item.attachment)
                        })}
                      >
                        {getAttachmentKind(item.attachment) === "pdf" ? (
                          <span className="leave-pdf-symbol">
                            <FileText size={15} />
                            <small>PDF</small>
                          </span>
                        ) : getAttachmentKind(item.attachment) === "image" ? (
                          <Image size={15} className="leave-image-symbol" />
                        ) : (
                          <Paperclip size={14} />
                        )}
                        <span className="leave-document-filename">
                          {selectedAttachmentName(item.attachment)}
                        </span>
                      </button>
                    ) : (
                      <span className="leave-no-action">—</span>
                    )}
                  </td>

                  <td>
                    <span
                      className={`leave-status ${item.status.toLowerCase()}`}
                    >
                      {item.status}
                    </span>
                  </td>

                  <td>
                    <div className="leave-row-actions">
                      {item.status === "Pending" ? (
                        <>
                          <button
                            type="button"
                            title="Edit application"
                            className="leave-edit-action"
                            onClick={() => openEdit(item)}
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            type="button"
                            title="Cancel application"
                            className="leave-delete-action"
                            onClick={() => setCancelId(item.id)}
                          >
                            <XCircle size={16} />
                          </button>
                        </>
                      ) : item.status === "Approved" ? (
                        <button
                          type="button"
                          title="View approved leave"
                          aria-label="View approved leave details"
                          className="leave-view-action"
                          onClick={() => setViewingLeave(item)}
                        >
                          <Eye size={15} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          title="Delete record"
                          className="leave-delete-action"
                          onClick={() => handleDelete(item.id)}
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}

              {!loading && !pageError && filteredLeaves.length === 0 && (
                <tr>
                  <td colSpan="8" className="leave-empty">
                    <FileText size={25} />
                    <strong>No leave applications found</strong>
                    <span>
                      Try changing your search or status filter.
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit modal */}
      {showModal && (
        <div
          className="leave-modal-overlay"
          onClick={closeModal}
        >
          <div
            className="leave-modal"
            onClick={event => event.stopPropagation()}
          >
            <div className="leave-modal-header">
              <div>
                <span className="leave-eyebrow">LEAVE REQUEST</span>
                <h2>
                  {editingId
                    ? "Update Leave Application"
                    : "Apply for Leave"}
                </h2>
                <p>
                  Enter your leave details below.
                </p>
              </div>

              <button
                className="leave-close-btn"
                type="button"
                onClick={closeModal}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="leave-form-grid">

                <div className="leave-form-group full">
                  <label>Leave Type *</label>
                  <select
                    value={form.type}
                    onChange={event =>
                      updateField("type", event.target.value)
                    }
                    required
                  >
                    {balanceCards.map(item => (
                      <option key={item.name} value={item.name}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="leave-form-group">
                  <label>From Date *</label>
                  <input
                    type="date"
                    value={form.from}
                    onChange={event =>
                      updateField("from", event.target.value)
                    }
                    required
                  />
                </div>

                <div className="leave-form-group">
                  <label>To Date *</label>
                  <input
                    type="date"
                    min={form.from || undefined}
                    value={form.to}
                    onChange={event =>
                      updateField("to", event.target.value)
                    }
                    required
                  />
                </div>

                <div className="leave-form-group full">
                  <label>Reason for Leave *</label>
                  <textarea
                    rows="3"
                    placeholder="Enter your reason for leave..."
                    value={form.reason}
                    onChange={event =>
                      updateField("reason", event.target.value)
                    }
                    required
                  />
                </div>

                <div className="leave-form-group full">
                  <label>Supporting Document (Optional)</label>

                  <label className="leave-upload">
                    <div className="leave-upload-preview" aria-hidden="true">
                      {attachmentPreviewUrl ? (
                        <img src={attachmentPreviewUrl} alt="" />
                      ) : getAttachmentKind(form.attachment) === "pdf" ? (
                        <span className="leave-pdf-symbol">
                          <FileText size={22} />
                          <small>PDF</small>
                        </span>
                      ) : getAttachmentKind(form.attachment) === "image" ? (
                        <Image size={23} className="leave-image-symbol" />
                      ) : (
                        <Upload size={18} />
                      )}
                    </div>
                    <span>
                      {selectedAttachmentName(form.attachment)}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={handleAttachmentChange}
                    />
                  </label>

                  <small>
                    Accepted formats: PDF, JPG, PNG. Files up to 1 MB can be
                    previewed by you and your administrator.
                  </small>
                </div>
              </div>

              <div className="leave-days-preview">
                <div>
                  <CalendarDays size={19} />
                  <span>Calculated Leave Days</span>
                </div>
                <strong>
                  {leaveDays} {leaveDays === 1 ? "Day" : "Days"}
                </strong>
              </div>

              <p className="leave-calculation-note">
                Weekends are excluded. Public holidays and half-day
                leave are not included in this calculation.
              </p>

              {error && (
                <div className="leave-form-error">
                  <AlertCircle size={16} />
                  {error}
                </div>
              )}

              <div className="leave-modal-footer">
                <button
                  type="button"
                  className="leave-cancel-btn"
                  onClick={closeModal}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="leave-primary-btn"
                  disabled={saving}
                >
                  <Save size={16} />
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Update Request"
                      : "Submit Application"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingLeave && (
        <div
          className="leave-modal-overlay"
          onClick={() => setViewingLeave(null)}
        >
          <div
            className="leave-modal leave-view-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="leave-view-title"
            onClick={event => event.stopPropagation()}
          >
            <div className="leave-modal-header">
              <div>
                <span className="leave-eyebrow">LEAVE REQUEST</span>
                <h2 id="leave-view-title">Approved Leave Details</h2>
                <p>View the details of this approved request.</p>
              </div>
              <button
                className="leave-close-btn"
                type="button"
                aria-label="Close leave details"
                onClick={() => setViewingLeave(null)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="leave-view-details">
              <div>
                <label>Leave Type</label>
                <strong>{viewingLeave.type}</strong>
              </div>
              <div>
                <label>Status</label>
                <strong>{viewingLeave.status}</strong>
              </div>
              <div>
                <label>From Date</label>
                <strong>{formatDate(viewingLeave.from)}</strong>
              </div>
              <div>
                <label>To Date</label>
                <strong>{formatDate(viewingLeave.to)}</strong>
              </div>
              <div>
                <label>Duration</label>
                <strong>{viewingLeave.days} day(s)</strong>
              </div>
              <div className="full">
                <label>Reason</label>
                <strong>{viewingLeave.reason || "—"}</strong>
              </div>
              <div className="full">
                <label>Supporting Document</label>
                {viewingLeave.attachment ? (
                  <button
                    type="button"
                    className="leave-view-document"
                    onClick={() => setDocumentPreview({
                      id: viewingLeave.id,
                      fileName: selectedAttachmentName(viewingLeave.attachment)
                    })}
                  >
                    {getAttachmentKind(viewingLeave.attachment) === "pdf"
                      ? <FileText size={15} />
                      : <Image size={15} />}
                    <span>{selectedAttachmentName(viewingLeave.attachment)}</span>
                  </button>
                ) : (
                  <strong>—</strong>
                )}
              </div>
            </div>

            <div className="leave-modal-footer">
              <button
                type="button"
                className="leave-cancel-btn"
                onClick={() => setViewingLeave(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel confirmation */}
      {cancelId !== null && (
        <div className="leave-modal-overlay">
          <div className="leave-confirm-modal">
            <div className="leave-confirm-icon">
              <XCircle size={25} />
            </div>

            <h2>Cancel Leave Request?</h2>
            <p>
              Are you sure you want to cancel this pending leave
              application?
            </p>

            <div className="leave-modal-footer">
              <button
                type="button"
                className="leave-cancel-btn"
                onClick={() => setCancelId(null)}
              >
                Keep Request
              </button>

              <button
                type="button"
                className="leave-confirm-delete"
                onClick={handleCancel}
              >
                Yes, Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {documentPreview && (
        <LeaveDocumentPreview
          key={documentPreview.id}
          leaveId={documentPreview.id}
          fileName={documentPreview.fileName}
          onClose={() => setDocumentPreview(null)}
        />
      )}
    </div>
  );
}
