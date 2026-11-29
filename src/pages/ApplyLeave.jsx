
import React, { useEffect, useMemo, useState } from "react";
import {
  Plus, CalendarDays, Pencil, Search, X, Upload,
  FileText, Palmtree, HeartPulse, Briefcase,
  Save, Paperclip, AlertCircle, Clock3, XCircle
} from "lucide-react";

import "./ApplyLeave.css";

const API_BASE_URL = "http://localhost:8082/api/worksync/leave";

// Leave policy configuration
const leavePolicy = {
  "Casual Leave": {
    total: 12,
    color: "purple",
    icon: Palmtree
  },
  "Sick Leave": {
    total: 10,
    color: "blue",
    icon: HeartPulse
  },
  "Earned Leave": {
    total: 15,
    color: "orange",
    icon: Briefcase
  },
  "Comp Off": {
    total: 5,
    color: "green",
    icon: Clock3
  }
};

const emptyForm = {
  type: "Casual Leave",
  from: "",
  to: "",
  reason: "",
  attachment: null
};

// Calculate working days
function calculateLeaveDays(from, to) {
  if (!from || !to || to < from) return 0;

  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);

  let days = 0;

  while (start <= end) {
    const day = start.getDay();

    if (day !== 0 && day !== 6) {
      days++;
    }

    start.setDate(start.getDate() + 1);
  }

  return days;
}

// Format date
function formatDate(date) {
  if (!date) return "—";

  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

// Normalize API response
function normalizeLeave(item) {
  return {
    id: item.id ?? item.leaveId,
    type: item.type ?? item.leaveType,
    from: item.from ?? item.fromDate,
    to: item.to ?? item.toDate,
    days: Number(item.days ?? item.totalDays ?? 0),
    reason: item.reason ?? "",
    status: (item.status ?? "Pending").toUpperCase(),
    attachment: item.attachment ?? item.taskDocument ?? null
  };
}

function displayStatus(status) {
  if (!status) return "Unknown";

  return status.charAt(0) + status.slice(1).toLowerCase();
}

// Common API request
async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body ? {
        "Content-Type": "application/json"
      } : {}),
      ...options.headers
    }
  });

  const responseText = await response.text();

  let data = null;

  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      data = { message: responseText };
    }
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
      data?.error ||
      `Request failed with status ${response.status}`
    );
  }

  return data;
}

export default function ApplyLeave() {

  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState(emptyForm);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [cancelId, setCancelId] = useState(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const [error, setError] = useState("");
  const [apiError, setApiError] = useState("");

  const [saving, setSaving] = useState(false);

  const leaveDays = calculateLeaveDays(form.from, form.to);

  // ==========================================
  // GET LEAVE APPLICATIONS
  // ==========================================

  const fetchLeaves = async () => {
    try {
      setLoading(true);
      setApiError("");

      const response = await apiRequest(API_BASE_URL);

      const records = Array.isArray(response)
        ? response
        : response?.data ?? response?.leaves ?? [];

      setLeaves(records.map(normalizeLeave));

    } catch (err) {
      setApiError(
        err.message || "Unable to load leave applications."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaves();
  }, []);

  // ==========================================
  // OVERALL LEAVE USAGE CARDS
  // ALL STATUSES INCLUDED
  // ==========================================

  const balanceCards = useMemo(() => {

    // Get unique leave types from database
    const leaveTypes = [
      ...new Set(
        leaves
          .map(item => item.type)
          .filter(Boolean)
      )
    ];

    return leaveTypes.map(type => {

      const policy = leavePolicy[type] || {
        total: 0,
        color: "purple",
        icon: FileText
      };

      // Overall leave days for this leave type
      // Includes PENDING, APPROVED, REJECTED and CANCELLED
      const used = leaves
        .filter(item => item.type === type)
        .reduce(
          (sum, item) => sum + Number(item.days || 0),
          0
        );

      // Remaining balance
      const remaining = Math.max(
        0,
        policy.total - used
      );

      // Overall usage percentage
      const percentage = policy.total > 0
        ? Math.min(100, (used / policy.total) * 100)
        : 0;

      // Separate status counts
      const approvedDays = leaves
        .filter(item =>
          item.type === type &&
          item.status === "APPROVED"
        )
        .reduce(
          (sum, item) => sum + Number(item.days || 0),
          0
        );

      const pendingDays = leaves
        .filter(item =>
          item.type === type &&
          item.status === "PENDING"
        )
        .reduce(
          (sum, item) => sum + Number(item.days || 0),
          0
        );

      return {
        name: type,
        total: policy.total,
        used,
        approvedDays,
        pendingDays,
        remaining,
        color: policy.color,
        icon: policy.icon,
        percentage
      };

    });

  }, [leaves]);

  // ==========================================
  // TABLE SEARCH AND FILTER
  // ==========================================

  const filteredLeaves = useMemo(() => {

    const query = search.trim().toLowerCase();

    return leaves
      .filter(item => {

        const matchesSearch =
          item.type?.toLowerCase().includes(query) ||
          item.reason?.toLowerCase().includes(query);

        const matchesStatus =
          filter === "All" ||
          item.status === filter.toUpperCase();

        return matchesSearch && matchesStatus;

      })
      .sort((a, b) =>
        (b.from || "").localeCompare(a.from || "")
      );

  }, [leaves, search, filter]);

  // ==========================================
  // SUMMARY COUNTS
  // ==========================================

  const pendingCount = leaves.filter(
    item => item.status === "PENDING"
  ).length;

  const approvedCount = leaves.filter(
    item => item.status === "APPROVED"
  ).length;

  // ==========================================
  // OPEN ADD MODAL
  // ==========================================

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
    setShowModal(true);
  };

  // ==========================================
  // OPEN EDIT MODAL
  // ==========================================

  const openEdit = leave => {

    if (leave.status !== "PENDING") return;

    setEditingId(leave.id);

    setForm({
      type: leave.type,
      from: leave.from,
      to: leave.to,
      reason: leave.reason,
      attachment: leave.attachment
    });

    setError("");
    setShowModal(true);
  };

  // ==========================================
  // CLOSE MODAL
  // ==========================================

  const closeModal = () => {
    setShowModal(false);
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
  };

  // ==========================================
  // UPDATE FORM
  // ==========================================

  const updateField = (field, value) => {

    setForm(previous => ({
      ...previous,
      [field]: value
    }));

    setError("");
  };

  // ==========================================
  // POST / PUT LEAVE APPLICATION
  // ==========================================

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

    const alreadyUsed = leaves
      .filter(item =>
        item.type === form.type &&
        item.id !== editingId
      )
      .reduce(
        (sum, item) => sum + Number(item.days || 0),
        0
      );

    const totalEntitlement =
      balance?.total ??
      leavePolicy[form.type]?.total ??
      0;

    const available = totalEntitlement - alreadyUsed;

    if (leaveDays > Math.max(0, available)) {
      setError(
        `Insufficient ${form.type} balance. Available: ${Math.max(
          0,
          available
        )} days.`
      );
      return;
    }

    // Check overlapping requests
    const hasOverlap = leaves.some(item => {

      if (item.id === editingId) return false;

      if (
        item.status === "REJECTED" ||
        item.status === "CANCELLED"
      ) {
        return false;
      }

      return form.from <= item.to && form.to >= item.from;

    });

    if (hasOverlap) {
      setError(
        "You already have a pending or approved leave request during these dates."
      );
      return;
    }

    const payload = {
      leaveType: form.type,
      fromDate: form.from,
      toDate: form.to,
      totalDays: leaveDays,
      reason: form.reason.trim(),
      taskDocument:
        typeof form.attachment === "string"
          ? form.attachment
          : form.attachment?.name || null
    };

    try {

      setSaving(true);
      setError("");

      if (editingId) {

        await apiRequest(`${API_BASE_URL}/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload)
        });

      } else {

        await apiRequest(API_BASE_URL, {
          method: "POST",
          body: JSON.stringify(payload)
        });

      }

      closeModal();

      // Refresh table and cards
      await fetchLeaves();

    } catch (err) {

      setError(
        err.message || "Unable to save leave application."
      );

    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // CANCEL LEAVE
  // ==========================================

  const handleCancel = async () => {

    try {

      await apiRequest(
        `${API_BASE_URL}/${cancelId}/cancel`,
        {
          method: "PATCH"
        }
      );

      setCancelId(null);

      // Refresh table and cards
      await fetchLeaves();

    } catch (err) {

      setApiError(
        err.message || "Unable to cancel leave request."
      );

      setCancelId(null);
    }
  };

  // ==========================================
  // DELETE LEAVE
  // ==========================================

  const handleDelete = async id => {

    if (!window.confirm(
      "Are you sure you want to delete this record?"
    )) {
      return;
    }

    try {

      await apiRequest(`${API_BASE_URL}/${id}`, {
        method: "DELETE"
      });

      // Refresh table and cards
      await fetchLeaves();

    } catch (err) {

      setApiError(
        err.message || "Unable to delete leave record."
      );
    }
  };

  // ==========================================
  // ATTACHMENT NAME
  // ==========================================

  const selectedAttachmentName = attachment => {

    if (!attachment) {
      return "Choose a file to upload";
    }

    return typeof attachment === "string"
      ? attachment
      : attachment.name;
  };

  // ==========================================
  // JSX
  // ==========================================

  return (

    <div className="apply-leave-page">

      {/* PAGE HEADER */}

      <header className="leave-page-header">

        <div>
          <span className="leave-eyebrow">
            TIME OFF MANAGEMENT
          </span>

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

      {/* =====================================
          OVERALL LEAVE USAGE CARDS
      ====================================== */}

      <section className="leave-balance-grid">

        {balanceCards.map(item => {

          const Icon = item.icon;

          return (

            <article
              className="leave-balance-card"
              key={item.name}
            >

              <div className="leave-balance-top">

                <div className={`leave-balance-icon ${item.color}`}>
                  <Icon size={19} />
                </div>

                <span className="leave-balance-label">
                  Overall Used
                </span>

              </div>

              <div className="leave-balance-numbers">

                <h2>{item.used}</h2>

                <span>
                  / {item.total} days
                </span>

              </div>

              <p className="leave-balance-name">
                {item.name}
              </p>

              <div className="leave-progress">

                <span
                  className={item.color}
                  style={{
                    width: `${item.percentage}%`
                  }}
                />

              </div>

              <div className="leave-balance-footer">

                <span>
                  {item.approvedDays} approved
                </span>

                <strong>
                  {item.pendingDays} pending
                </strong>

              </div>

              <div className="leave-card-pending">
                {item.remaining} remaining balance
              </div>

            </article>

          );

        })}

        {!loading && balanceCards.length === 0 && (

          <div className="leave-empty">
            <FileText size={24} />
            <strong>No leave records available</strong>
          </div>

        )}

      </section>

      {/* =====================================
          LEAVE APPLICATION TABLE
      ====================================== */}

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

        {/* API ERROR */}

        {apiError && (

          <div className="leave-form-error">

            <AlertCircle size={16} />

            {apiError}

            <button
              type="button"
              onClick={fetchLeaves}
            >
              Retry
            </button>

          </div>

        )}

        {/* SEARCH AND FILTER */}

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

        {/* TABLE */}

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

              {loading ? (

                <tr>
                  <td colSpan="8" className="leave-empty">
                    Loading leave applications...
                  </td>
                </tr>

              ) : (

                filteredLeaves.map(item => (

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

                        <span
                          className="leave-document-name"
                          title={selectedAttachmentName(item.attachment)}
                        >
                          <Paperclip size={14} />
                          {selectedAttachmentName(item.attachment)}
                        </span>

                      ) : (

                        <span className="leave-no-action">
                          —
                        </span>

                      )}

                    </td>

                    <td>

                      <span
                        className={`leave-status ${item.status.toLowerCase()}`}
                      >
                        {displayStatus(item.status)}
                      </span>

                    </td>

                    <td>

                      <div className="leave-row-actions">

                        {item.status === "PENDING" ? (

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

                ))

              )}

              {!loading && filteredLeaves.length === 0 && (

                <tr>
                  <td colSpan="8" className="leave-empty">

                    <FileText size={25} />

                    <strong>
                      No leave applications found
                    </strong>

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

      {/* =====================================
          ADD / EDIT MODAL
      ====================================== */}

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

                <span className="leave-eyebrow">
                  LEAVE REQUEST
                </span>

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

                    {Object.keys(leavePolicy).map(type => (

                      <option key={type} value={type}>
                        {type}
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

                  <label>
                    Supporting Document (Optional)
                  </label>

                  <label className="leave-upload">

                    <Upload size={18} />

                    <span>
                      {selectedAttachmentName(form.attachment)}
                    </span>

                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={event =>
                        updateField(
                          "attachment",
                          event.target.files?.[0] || null
                        )
                      }
                    />

                  </label>

                  <small>
                    Accepted formats: PDF, JPG, PNG
                  </small>

                </div>

              </div>

              {/* CALCULATED DAYS */}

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
                  disabled={saving}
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

      {/* =====================================
          CANCEL CONFIRMATION
      ====================================== */}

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

    </div>
  );
}
