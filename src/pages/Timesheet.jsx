
import React, { useEffect, useMemo, useState } from "react";

import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Clock3,
  CalendarDays,
  CheckCircle2,
  Timer,
  X,
  Save,
  Download
} from "lucide-react";

import * as XLSX from "xlsx";
import "./Timesheet.css";

const API_BASE_URL = "http://localhost:8082/api/worksync/timesheet";
const PROJECT_API_URL = "http://localhost:8082/api/worksync/timesheet/projects";

const emptyForm = {
  date: new Date().toISOString().slice(0, 10),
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

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // ---------------------------------------
  // COMMON API REQUEST
  // ---------------------------------------

  const apiRequest = async (url, options = {}) => {

    const response = await fetch(url, {
      ...options,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...options.headers
      }
    });

    const responseText = await response.text();

    let data = null;

    try {
      data = responseText ? JSON.parse(responseText) : null;
    } catch {
      data = responseText;
    }

    if (!response.ok) {

      const message =
        typeof data === "string"
          ? data
          : data?.message ||
            data?.error ||
            `Request failed with status ${response.status}`;

      throw new Error(message);
    }

    return data;
  };

  // ---------------------------------------
  // STATUS
  // ---------------------------------------

  const getStatus = (status) => {

    return String(status || "PENDING")
      .trim()
      .toUpperCase() === "APPROVED"
      ? "Approved"
      : "Pending";
  };

  // ---------------------------------------
  // MAP TIMESHEET RESPONSE
  // ---------------------------------------

  const mapTimesheet = (item) => ({

    id: item.timesheetId,

    date: item.workDate,

    project: item.projectName || "",

    task: item.taskTitle || "",

    description: item.taskDescription || "",

    startTime: item.checkIn
      ? String(item.checkIn).substring(0, 5)
      : "",

    endTime: item.checkOut
      ? String(item.checkOut).substring(0, 5)
      : "",

    breakTime: Number(item.breakMinutes || 0),

    hours: Number(item.workingHours || 0),

    status: getStatus(item.status)

  });

  // ---------------------------------------
  // LOAD PROJECT LIST
  // ---------------------------------------

  const loadProjects = async () => {

    try {

      setProjectsLoading(true);

      const data = await apiRequest(PROJECT_API_URL);

      const records = Array.isArray(data)
        ? data
        : data?.data || [];

      setProjects(records);

    } catch (err) {

      setError("Unable to load projects: " + err.message);

    } finally {

      setProjectsLoading(false);

    }
  };

  // ---------------------------------------
  // LOAD TIMESHEETS
  // ---------------------------------------

  const loadTimesheets = async () => {

    try {

      setLoading(true);

      const data = await apiRequest(API_BASE_URL);

      const records = Array.isArray(data)
        ? data
        : data?.data || [];

      setEntries(records.map(mapTimesheet));

    } catch (err) {

      setError(err.message || "Unable to load timesheets.");

    } finally {

      setLoading(false);

    }
  };

  // ---------------------------------------
  // INITIAL LOAD
  // ---------------------------------------

  useEffect(() => {

    loadTimesheets();
    loadProjects();

  }, []);

  // ---------------------------------------
  // CALCULATE WORKING HOURS
  // ---------------------------------------

  const calculateHours = (start, end, breakTime) => {

    if (!start || !end) return 0;

    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);

    let minutes =
      (eh * 60 + em) - (sh * 60 + sm);

    if (minutes < 0) {
      minutes += 24 * 60;
    }

    return Math.max(
      0,
      (minutes - Number(breakTime || 0)) / 60
    );
  };

  // ---------------------------------------
  // SUMMARY
  // ---------------------------------------

  const totalHours = entries.reduce(
    (sum, item) => sum + Number(item.hours || 0),
    0
  );

  const approvedHours = entries
    .filter(item => item.status === "Approved")
    .reduce(
      (sum, item) => sum + Number(item.hours || 0),
      0
    );

  const pendingCount = entries.filter(
    item => item.status === "Pending"
  ).length;

  // ---------------------------------------
  // SEARCH AND FILTER
  // ---------------------------------------

  const filteredEntries = useMemo(() => {

    return entries.filter(item => {

      const searchValue = search.toLowerCase().trim();

      const matchesSearch =
        (item.project || "").toLowerCase().includes(searchValue) ||
        (item.task || "").toLowerCase().includes(searchValue) ||
        (item.description || "").toLowerCase().includes(searchValue);

      const matchesStatus =
        statusFilter === "All" ||
        item.status === statusFilter;

      return matchesSearch && matchesStatus;

    });

  }, [entries, search, statusFilter]);

  // ---------------------------------------
  // DOWNLOAD EXCEL
  // ---------------------------------------

  const downloadExcel = () => {

    if (filteredEntries.length === 0) {
      setError("No timesheet records available to export.");
      return;
    }

    setError("");

    const excelData = filteredEntries.map((item, index) => ({

      "S.No": index + 1,

      "Work Date": item.date || "",

      "Project": item.project || "",

      "Task Title": item.task || "",

      "Work Description": item.description || "",

      "Start Time": item.startTime || "",

      "End Time": item.endTime || "",

      "Break Minutes": Number(item.breakTime || 0),

      "Working Hours": Number(item.hours || 0).toFixed(2),

      "Status": item.status || "Pending"

    }));

    const worksheet = XLSX.utils.json_to_sheet(excelData);

    worksheet["!cols"] = [
      { wch: 8 },
      { wch: 15 },
      { wch: 25 },
      { wch: 30 },
      { wch: 50 },
      { wch: 15 },
      { wch: 15 },
      { wch: 15 },
      { wch: 18 },
      { wch: 15 }
    ];

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Timesheet"
    );

    const fileName = `Timesheet_${new Date()
      .toISOString()
      .slice(0, 10)}.xlsx`;

    XLSX.writeFile(workbook, fileName);
  };

  // ---------------------------------------
  // OPEN ADD MODAL
  // ---------------------------------------

  const openAdd = () => {

    setEditingId(null);

    setForm({
      ...emptyForm,
      date: new Date().toISOString().slice(0, 10),
      status: "Pending"
    });

    setError("");
    setShowModal(true);
  };

  // ---------------------------------------
  // OPEN EDIT MODAL
  // ---------------------------------------

  const openEdit = (item) => {

    if (item.status === "Approved") {
      setError("Approved timesheets cannot be modified.");
      return;
    }

    setEditingId(item.id);

    setForm({
      date: item.date,
      project: item.project,
      task: item.task,
      description: item.description,
      startTime: item.startTime,
      endTime: item.endTime,
      breakTime: item.breakTime,
      status: "Pending"
    });

    setError("");
    setShowModal(true);
  };

  // ---------------------------------------
  // UPDATE FORM
  // ---------------------------------------

  const updateField = (field, value) => {

    setForm(previous => ({
      ...previous,
      [field]: value
    }));

  };

  // ---------------------------------------
  // INSERT / UPDATE TIMESHEET
  // ---------------------------------------

  const handleSubmit = async (e) => {

    e.preventDefault();

    if (
      !form.date ||
      !form.project.trim() ||
      !form.task.trim() ||
      !form.startTime ||
      !form.endTime
    ) {

      setError("Please complete all required fields.");
      return;
    }

    const hours = calculateHours(
      form.startTime,
      form.endTime,
      form.breakTime
    );

    if (hours <= 0) {

      setError("Please enter valid working hours.");
      return;
    }

    const payload = {

      workDate: form.date,

      projectName: form.project.trim(),

      taskTitle: form.task.trim(),

      taskDescription: form.description,

      checkIn: form.startTime,

      checkOut: form.endTime,

      breakMinutes: Number(form.breakTime || 0),

      status: "PENDING"

    };

    try {

      setSaving(true);
      setError("");

      if (editingId !== null) {

        await apiRequest(
          `${API_BASE_URL}/${editingId}`,
          {
            method: "PUT",
            body: JSON.stringify(payload)
          }
        );

      } else {

        await apiRequest(
          API_BASE_URL,
          {
            method: "POST",
            body: JSON.stringify(payload)
          }
        );

      }

      await loadTimesheets();

      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);

    } catch (err) {

      setError(err.message || "Unable to save timesheet.");

    } finally {

      setSaving(false);

    }
  };

  // ---------------------------------------
  // DELETE TIMESHEET
  // ---------------------------------------

  const handleDelete = async () => {

    try {

      setDeleting(true);

      await apiRequest(
        `${API_BASE_URL}/${deleteId}`,
        {
          method: "DELETE"
        }
      );

      setDeleteId(null);

      await loadTimesheets();

    } catch (err) {

      setError(err.message || "Unable to delete timesheet.");

      setDeleteId(null);

    } finally {

      setDeleting(false);

    }
  };

  // ---------------------------------------
  // FORMAT DATE
  // ---------------------------------------

  const formatDate = (date) => {

    if (!date) return "-";

    return new Date(date + "T00:00:00").toLocaleDateString(
      "en-IN",
      {
        day: "2-digit",
        month: "short",
        year: "numeric"
      }
    );
  };

  // ---------------------------------------
  // FORMAT HOURS
  // ---------------------------------------

  const formatHours = (hours) => {
    return `${Number(hours || 0).toFixed(1)}h`;
  };

  // ---------------------------------------
  // UI
  // ---------------------------------------

  return (

    <div className="timesheet-page">

      {/* HEADER */}

      <div className="timesheet-header">

        <div>
          <span className="timesheet-eyebrow">
            TIME MANAGEMENT
          </span>

          <h1>My Timesheet</h1>

          <p>
            Track your working hours, projects and daily activities.
          </p>
        </div>

        <button
          className="ts-primary-btn"
          onClick={openAdd}
        >
          <Plus size={17} />
          Add Timesheet
        </button>

      </div>

      {/* ERROR */}

      {error && !showModal && (

        <div className="ts-error">

          {error}

          <button onClick={() => setError("")}>
            <X size={15} />
          </button>

        </div>

      )}

      {/* SUMMARY */}

      <div className="ts-summary-grid">

        <div className="ts-summary-card">

          <div className="ts-summary-icon purple">
            <Clock3 />
          </div>

          <div>
            <h3>{formatHours(totalHours)}</h3>
            <p>Total Working Hours</p>
          </div>

        </div>

        <div className="ts-summary-card">

          <div className="ts-summary-icon blue">
            <Timer />
          </div>

          <div>
            <h3>{formatHours(approvedHours)}</h3>
            <p>Approved Hours</p>
          </div>

        </div>

        <div className="ts-summary-card">

          <div className="ts-summary-icon orange">
            <CalendarDays />
          </div>

          <div>
            <h3>{entries.length}</h3>
            <p>Total Entries</p>
          </div>

        </div>

        <div className="ts-summary-card">

          <div className="ts-summary-icon green">
            <CheckCircle2 />
          </div>

          <div>
            <h3>{pendingCount}</h3>
            <p>Pending Approval</p>
          </div>

        </div>

      </div>

      {/* TIMESHEET TABLE */}

      <section className="ts-table-card">

        {/* TABLE HEADER */}

        <div className="ts-table-heading">

          <div>
            <h2>Timesheet Entries</h2>
            <p>Manage and update your daily work records</p>
          </div>

          <div className="ts-heading-actions">

            <span className="ts-record-count">
              {filteredEntries.length} Records
            </span>

            <button
              className="ts-export-btn"
              onClick={downloadExcel}
              disabled={loading || filteredEntries.length === 0}
            >
              <Download size={16} />
              Download Excel
            </button>

          </div>

        </div>

        {/* SEARCH AND FILTER */}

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
            <option value="Approved">Approved</option>

          </select>

        </div>

        {/* TABLE */}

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
                  <td colSpan="7" className="ts-empty">
                    Loading timesheets...
                  </td>
                </tr>

              )}

              {!loading && filteredEntries.map(item => (

                <tr key={item.id}>

                  {/* DATE */}

                  <td>

                    <div className="ts-date-cell">

                      <CalendarDays size={15} />

                      {formatDate(item.date)}

                    </div>

                  </td>

                  {/* PROJECT AND TASK */}

                  <td>

                    <strong className="ts-project">
                      {item.project}
                    </strong>

                    <span className="ts-task">
                      {item.task}
                    </span>

                    <span className="ts-description">
                      {item.description}
                    </span>

                  </td>

                  {/* WORKING TIME */}

                  <td>

                    <span className="ts-time">
                      {item.startTime} - {item.endTime}
                    </span>

                  </td>

                  {/* BREAK */}

                  <td>
                    {item.breakTime} min
                  </td>

                  {/* HOURS */}

                  <td>

                    <strong className="ts-hours">
                      {formatHours(item.hours)}
                    </strong>

                  </td>

                  {/* STATUS */}

                  <td>

                    <span
                      className={`ts-status ${
                        item.status === "Approved"
                          ? "approved"
                          : "pending"
                      }`}
                    >
                      {item.status}
                    </span>

                  </td>

                  {/* ACTIONS */}

                  <td>

                    <div className="ts-actions">

                      <button
                        title="Edit"
                        className="ts-edit-btn"
                        disabled={item.status === "Approved"}
                        onClick={() => openEdit(item)}
                      >
                        <Pencil size={15} />
                      </button>

                      <button
                        title="Delete"
                        className="ts-delete-btn"
                        disabled={item.status === "Approved"}
                        onClick={() => setDeleteId(item.id)}
                      >
                        <Trash2 size={15} />
                      </button>

                    </div>

                  </td>

                </tr>

              ))}

              {!loading && filteredEntries.length === 0 && (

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

      {/* ADD / EDIT MODAL */}

      {showModal && (

        <div
          className="ts-modal-overlay"
          onClick={() => setShowModal(false)}
        >

          <div
            className="ts-modal"
            onClick={e => e.stopPropagation()}
          >

            {/* MODAL HEADER */}

            <div className="ts-modal-header">

              <div>

                <span className="timesheet-eyebrow">
                  WORK LOG MANAGEMENT
                </span>

                <h2>
                  {editingId ? "Update Timesheet" : "Add Timesheet"}
                </h2>

                <p>Enter your daily working details below.</p>

              </div>

              <button
                className="ts-close-btn"
                onClick={() => setShowModal(false)}
              >
                <X size={20} />
              </button>

            </div>

            {/* FORM */}

            <form onSubmit={handleSubmit}>

              <div className="ts-form-grid">

                {/* WORK DATE */}

                <div className="ts-form-group">

                  <label>Work Date *</label>

                  <input
                    type="date"
                    value={form.date}
                    onChange={e => updateField("date", e.target.value)}
                    required
                  />

                </div>

                {/* PROJECT DROPDOWN */}

                <div className="ts-form-group">

                  <label>Project *</label>

                  <select
                    value={form.project}
                    onChange={e => updateField("project", e.target.value)}
                    required
                    disabled={projectsLoading}
                  >

                    <option value="">

                      {projectsLoading
                        ? "Loading projects..."
                        : projects.length
                          ? "Select Project"
                          : "No Projects Available"}

                    </option>

                    {projects.map(project => {

                      const projectId =
                        project.projectId ?? project.id;

                      const projectName =
                        project.projectName ??
                        project.name ??
                        "";

                      return (

                        <option
                          key={projectId}
                          value={projectName}
                        >
                          {projectName}
                        </option>

                      );

                    })}

                  </select>

                </div>

                {/* TASK */}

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

                {/* DESCRIPTION */}

                <div className="ts-form-group full">

                  <label>Work Description</label>

                  <textarea
                    rows="3"
                    placeholder="Describe the work completed..."
                    value={form.description}
                    onChange={e => updateField("description", e.target.value)}
                  />

                </div>

                {/* START TIME */}

                <div className="ts-form-group">

                  <label>Start Time *</label>

                  <input
                    type="time"
                    value={form.startTime}
                    onChange={e => updateField("startTime", e.target.value)}
                    required
                  />

                </div>

                {/* END TIME */}

                <div className="ts-form-group">

                  <label>End Time *</label>

                  <input
                    type="time"
                    value={form.endTime}
                    onChange={e => updateField("endTime", e.target.value)}
                    required
                  />

                </div>

                {/* BREAK */}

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

                {/* STATUS */}

                <div className="ts-form-group">

                  <label>Status</label>

                  <select value="Pending" disabled>
                    <option value="Pending">Pending</option>
                  </select>

                </div>

              </div>

              {/* CALCULATED HOURS */}

              <div className="ts-calculated-hours">

                <div>

                  <Clock3 size={18} />

                  <span>Calculated Working Hours</span>

                </div>

                <strong>

                  {formatHours(
                    calculateHours(
                      form.startTime,
                      form.endTime,
                      form.breakTime
                    )
                  )}

                </strong>

              </div>

              {/* FORM ERROR */}

              {error && (

                <p className="ts-error">
                  {error}
                </p>

              )}

              {/* MODAL FOOTER */}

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
                  disabled={saving || projectsLoading || projects.length === 0}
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

      {/* DELETE CONFIRMATION */}

      {deleteId !== null && (

        <div className="ts-modal-overlay">

          <div className="ts-delete-modal">

            <div className="ts-delete-icon">
              <Trash2 size={24} />
            </div>

            <h2>Delete Timesheet?</h2>

            <p>
              Are you sure you want to delete this work entry?
              This action cannot be undone.
            </p>

            <div className="ts-modal-footer">

              <button
                className="ts-cancel-btn"
                onClick={() => setDeleteId(null)}
                disabled={deleting}
              >
                Cancel
              </button>

              <button
                className="ts-confirm-delete"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? "Deleting..." : "Delete Entry"}
              </button>

            </div>

          </div>

        </div>

      )}

    </div>

  );

}
