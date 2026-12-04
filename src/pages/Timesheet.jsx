
import { useEffect, useMemo, useState } from "react";
import {
  Plus, Search, Pencil, Trash2, Clock3, CalendarDays,
  CheckCircle2, Timer, X, Save, Download, FileSpreadsheet, Eye
} from "lucide-react";
import {
  createExcelFile,
  createExportFilename,
  exportColumns,
  getTimesheetExportRows
} from "../utils/timesheetExport.js";
import { API_BASE_URL, apiUrl, authenticatedFetch } from "../utils/api.js";
import "./Timesheet.css";

async function timesheetRequest(path, { method = "GET", body, signal } = {}) {
  const token = localStorage.getItem("authToken");
  if (!token) {
    throw new Error("Please sign in again to access your timesheets.");
  }

  const response = await authenticatedFetch(apiUrl(`/timesheets${path}`), {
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
      `Timesheet API returned a non-JSON response (HTTP ${response.status}) from ${API_BASE_URL}. ` +
      "Check the Vercel function logs."
    );
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || "Timesheet request failed.");
  }

  return result;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

const emptyForm = {
  date: "",
  project: "",
  task: "",
  description: "",
  startTime: "09:00",
  endTime: "18:00",
  breakTime: 60,
  status: "Pending"
};

export default function Timesheet() {
  const [entries, setEntries] = useState([]);
  const [projects, setProjects] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [deleteId, setDeleteId] = useState(null);
  const [viewingEntry, setViewingEntry] = useState(null);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      timesheetRequest("", { signal: controller.signal }),
      timesheetRequest("/projects", { signal: controller.signal })
    ])
      .then(([timesheetEntries, projectNames]) => {
        setEntries(timesheetEntries);
        setProjects(projectNames);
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

  const calculateHours = (start, end, breakTime) => {
    if (!start || !end) return 0;

    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);

    let minutes = (eh * 60 + em) - (sh * 60 + sm);
    if (minutes < 0) minutes += 24 * 60;

    return Math.max(0, (minutes - Number(breakTime || 0)) / 60);
  };

  const totalHours = entries.reduce(
    (sum, item) => sum + Number(item.hours), 0
  );

  const approvedHours = entries
    .filter(item => item.status === "Approved")
    .reduce((sum, item) => sum + Number(item.hours), 0);

  const pendingCount = entries.filter(
    item => item.status === "Pending" || item.status === "Submitted"
  ).length;

  const filteredEntries = useMemo(() => {
    return entries.filter(item => {
      const matchesSearch =
        item.project.toLowerCase().includes(search.toLowerCase()) ||
        item.task.toLowerCase().includes(search.toLowerCase()) ||
        item.description.toLowerCase().includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "All" || item.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [entries, search, statusFilter]);

  const openAdd = () => {
    setEditingId(null);
    setForm({
      ...emptyForm,
      date: new Date().toISOString().slice(0, 10)
    });
    setError("");
    setPageError("");
    setShowModal(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({
      date: item.date,
      project: item.project,
      task: item.task,
      description: item.description,
      startTime: item.startTime,
      endTime: item.endTime,
      breakTime: item.breakTime,
      status: item.status
    });
    setError("");
    setPageError("");
    setShowModal(true);
  };

  const updateField = (field, value) => {
    setForm(previous => ({ ...previous, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.date || !form.project || !form.task ||
        !form.startTime || !form.endTime) {
      setError("Please complete all required fields.");
      return;
    }

    const hours = calculateHours(
      form.startTime,
      form.endTime,
      form.breakTime
    );

    if (hours <= 0) {
      setError("Please enter a valid working time.");
      return;
    }

    setError("");
    setSaving(true);

    try {
      const savedEntry = await timesheetRequest(
        editingId ? `/${encodeURIComponent(editingId)}` : "",
        {
          method: editingId ? "PUT" : "POST",
          body: {
            date: form.date,
            project: form.project,
            task: form.task,
            description: form.description,
            startTime: form.startTime,
            endTime: form.endTime,
            breakTime: Number(form.breakTime)
          }
        }
      );

      if (editingId) {
        setEntries(previous =>
          previous.map(item => item.id === editingId ? savedEntry : item)
        );
      } else {
        setEntries(previous => [savedEntry, ...previous]);
      }

      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);
      setPageError("");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      await timesheetRequest(`/${encodeURIComponent(deleteId)}`, {
        method: "DELETE"
      });
      setEntries(previous => previous.filter(item => item.id !== deleteId));
      setPageError("");
      setDeleteId(null);
    } catch (deleteError) {
      setPageError(deleteError.message);
      setDeleteId(null);
    }
  };

  const formatDate = (date) => {
    return new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  };

  const formatHours = (hours) => `${Number(hours).toFixed(1)}h`;
  const exportRows = getTimesheetExportRows(entries);
  const projectOptions = [...new Set([
    ...projects,
    ...(editingId && form.project ? [form.project] : [])
  ])];

  const exportCsv = () => {
    const header = exportColumns.map(([label]) => label);
    const rows = exportRows.map(row =>
      exportColumns.map(([label]) => row[label])
    );
    const csv = [header, ...rows]
      .map(row => row.map(value => {
        const text = String(value ?? "");
        return `"${text.replace(/"/g, '""')}"`;
      }).join(","))
      .join("\r\n");
    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8"
    });
    downloadBlob(blob, createExportFilename("csv"));
  };

  const exportExcel = () => {
    setPageError("");

    try {
      downloadBlob(
        new Blob([createExcelFile(exportRows)], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        }),
        createExportFilename("xlsx")
      );
    } catch (exportError) {
      setPageError(
        exportError instanceof Error
          ? exportError.message
          : "Unable to export timesheets to Excel."
      );
    }
  };

  return (
    <div className="timesheet-page">

      <div className="timesheet-header">
        <div>
          <span className="timesheet-eyebrow">TIME MANAGEMENT</span>
          <h1>My Timesheet</h1>
          <p>Track your working hours, projects and daily activities.</p>
        </div>

        <div className="ts-header-actions">
          <button
            className="ts-export-btn"
            onClick={exportCsv}
            disabled={loading || entries.length === 0}
          >
            <Download size={16} /> Export CSV
          </button>
          <button
            className="ts-export-btn"
            onClick={exportExcel}
            disabled={loading || entries.length === 0}
          >
            <FileSpreadsheet size={16} /> Export Excel
          </button>
          <button className="ts-primary-btn" onClick={openAdd}>
            <Plus size={17} /> Add Timesheet
          </button>
        </div>
      </div>

      {pageError && <p className="ts-error" role="alert">{pageError}</p>}

      {/* Summary cards */}
      <div className="ts-summary-grid">
        <div className="ts-summary-card">
          <div className="ts-summary-icon purple"><Clock3 /></div>
          <div>
            <h3>{formatHours(totalHours)}</h3>
            <p>Total Working Hours</p>
          </div>
        </div>

        <div className="ts-summary-card">
          <div className="ts-summary-icon blue"><Timer /></div>
          <div>
            <h3>{formatHours(approvedHours)}</h3>
            <p>Approved Hours</p>
          </div>
        </div>

        <div className="ts-summary-card">
          <div className="ts-summary-icon orange"><CalendarDays /></div>
          <div>
            <h3>{entries.length}</h3>
            <p>Total Entries</p>
          </div>
        </div>

        <div className="ts-summary-card">
          <div className="ts-summary-icon green"><CheckCircle2 /></div>
          <div>
            <h3>{pendingCount}</h3>
            <p>Pending Approval</p>
          </div>
        </div>
      </div>

      {/* Table */}
      <section className="ts-table-card">
        <div className="ts-table-heading">
          <div>
            <h2>Timesheet Entries</h2>
            <p>Manage and update your daily work records</p>
          </div>
          <span className="ts-record-count">{filteredEntries.length} Records</span>
        </div>

        <div className="ts-toolbar">
          <div className="ts-search">
            <Search size={17} />
            <input
              placeholder="Search project or task..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <select
            className="ts-filter"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="All">All Status</option>
            <option value="Pending">Pending</option>
            <option value="Draft">Draft</option>
            <option value="Submitted">Submitted</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        <div className="ts-table-wrapper">
          <table className="ts-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Project / Task</th>
                <th>Working Time</th>
                <th>Break</th>
                <th>Total Hours</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading && (
                <tr>
                  <td colSpan="7" className="ts-empty">Loading timesheets...</td>
                </tr>
              )}
              {!loading && filteredEntries.map(item => (
                <tr key={item.id}>
                  <td>
                    <div className="ts-date-cell">
                      <CalendarDays size={15} />
                      {formatDate(item.date)}
                    </div>
                  </td>

                  <td>
                    <strong className="ts-project">{item.project}</strong>
                    <span className="ts-task">{item.task}</span>
                    <span className="ts-description">{item.description}</span>
                  </td>

                  <td>
                    <span className="ts-time">
                      {item.startTime} - {item.endTime}
                    </span>
                  </td>

                  <td>{item.breakTime} min</td>

                  <td>
                    <strong className="ts-hours">{formatHours(item.hours)}</strong>
                  </td>

                  <td>
                    <span className={`ts-status ${item.status.toLowerCase()}`}>
                      {item.status}
                    </span>
                  </td>

                  <td>
                    {item.status === "Approved" ? (
                      <div className="ts-actions">
                        <button
                          type="button"
                          title="View approved timesheet"
                          aria-label="View approved timesheet details"
                          className="ts-view-btn"
                          onClick={() => setViewingEntry(item)}
                        >
                          <Eye size={15} />
                        </button>
                      </div>
                    ) : (
                      <div className="ts-actions">
                        <button
                          title="Edit"
                          className="ts-edit-btn"
                          onClick={() => openEdit(item)}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          title="Delete"
                          className="ts-delete-btn"
                          onClick={() => setDeleteId(item.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}

              {!loading && !pageError && filteredEntries.length === 0 && (
                <tr>
                  <td colSpan="7" className="ts-empty">
                    No timesheet records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="ts-modal-overlay" onClick={() => setShowModal(false)}>
          <div className="ts-modal" onClick={e => e.stopPropagation()}>
            <div className="ts-modal-header">
              <div>
                <span className="timesheet-eyebrow">
                  WORK LOG MANAGEMENT
                </span>
                <h2>{editingId ? "Update Timesheet" : "Add Timesheet"}</h2>
                <p>Enter your daily working details below.</p>
              </div>
              <button
                className="ts-close-btn"
                onClick={() => setShowModal(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="ts-form-grid">
                <div className="ts-form-group">
                  <label>Work Date *</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={e => updateField("date", e.target.value)}
                    required
                  />
                </div>

                <div className="ts-form-group">
                  <label>Project *</label>
                  <select
                    value={form.project}
                    onChange={e => updateField("project", e.target.value)}
                    required
                  >
                    <option value="">
                      {projectOptions.length
                        ? "Select Project"
                        : "No active projects available"}
                    </option>
                    {projectOptions.map(project => (
                      <option key={project} value={project}>{project}</option>
                    ))}
                  </select>
                </div>

                <div className="ts-form-group full">
                  <label>Task Title *</label>
                  <input
                    type="text"
                    placeholder="Enter task title"
                    value={form.task}
                    onChange={e => updateField("task", e.target.value)}
                    required
                  />
                </div>

                <div className="ts-form-group full">
                  <label>Work Description</label>
                  <textarea
                    rows="3"
                    placeholder="Describe the work completed..."
                    value={form.description}
                    onChange={e => updateField("description", e.target.value)}
                  />
                </div>

                <div className="ts-form-group">
                  <label>Start Time *</label>
                  <input
                    type="time"
                    value={form.startTime}
                    onChange={e => updateField("startTime", e.target.value)}
                    required
                  />
                </div>

                <div className="ts-form-group">
                  <label>End Time *</label>
                  <input
                    type="time"
                    value={form.endTime}
                    onChange={e => updateField("endTime", e.target.value)}
                    required
                  />
                </div>

                <div className="ts-form-group">
                  <label>Break (Minutes)</label>
                  <input
                    type="number"
                    min="0"
                    max="1440"
                    value={form.breakTime}
                    onChange={e => updateField("breakTime", e.target.value)}
                  />
                </div>

                <div className="ts-form-group">
                  <label>Status</label>
                  <select
                    value={form.status}
                    disabled
                  >
                    <option value={form.status}>{form.status}</option>
                  </select>
                </div>
              </div>

              <div className="ts-calculated-hours">
                <div>
                  <Clock3 size={18} />
                  <span>Calculated Working Hours</span>
                </div>
                <strong>
                  {formatHours(calculateHours(
                    form.startTime,
                    form.endTime,
                    form.breakTime
                  ))}
                </strong>
              </div>

              {error && <p className="ts-error">{error}</p>}

              <div className="ts-modal-footer">
                <button
                  type="button"
                  className="ts-cancel-btn"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ts-primary-btn"
                  disabled={saving}
                >
                  <Save size={16} />
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Save Timesheet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingEntry && (
        <div
          className="ts-modal-overlay"
          onClick={() => setViewingEntry(null)}
        >
          <div
            className="ts-modal ts-view-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="timesheet-view-title"
            onClick={event => event.stopPropagation()}
          >
            <div className="ts-modal-header">
              <div>
                <span className="timesheet-eyebrow">WORK LOG MANAGEMENT</span>
                <h2 id="timesheet-view-title">Approved Timesheet Details</h2>
                <p>View the details of this approved work entry.</p>
              </div>
              <button
                type="button"
                className="ts-close-btn"
                aria-label="Close timesheet details"
                onClick={() => setViewingEntry(null)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="ts-view-grid">
              <div>
                <label>Work Date</label>
                <strong>{formatDate(viewingEntry.date)}</strong>
              </div>
              <div>
                <label>Status</label>
                <strong>{viewingEntry.status}</strong>
              </div>
              <div>
                <label>Project</label>
                <strong>{viewingEntry.project}</strong>
              </div>
              <div>
                <label>Task</label>
                <strong>{viewingEntry.task}</strong>
              </div>
              <div className="full">
                <label>Description</label>
                <strong>{viewingEntry.description || "—"}</strong>
              </div>
              <div>
                <label>Start Time</label>
                <strong>{viewingEntry.startTime}</strong>
              </div>
              <div>
                <label>End Time</label>
                <strong>{viewingEntry.endTime}</strong>
              </div>
              <div>
                <label>Break</label>
                <strong>{viewingEntry.breakTime} min</strong>
              </div>
              <div>
                <label>Working Hours</label>
                <strong>{formatHours(viewingEntry.hours)}</strong>
              </div>
            </div>

            <div className="ts-modal-footer">
              <button
                type="button"
                className="ts-cancel-btn"
                onClick={() => setViewingEntry(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteId !== null && (
        <div className="ts-modal-overlay">
          <div className="ts-delete-modal">
            <div className="ts-delete-icon"><Trash2 size={24} /></div>
            <h2>Delete Timesheet?</h2>
            <p>Are you sure you want to delete this work entry? This action cannot be undone.</p>
            <div className="ts-modal-footer">
              <button
                className="ts-cancel-btn"
                onClick={() => setDeleteId(null)}
              >
                Cancel
              </button>
              <button className="ts-confirm-delete" onClick={handleDelete}>
                Delete Entry
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
