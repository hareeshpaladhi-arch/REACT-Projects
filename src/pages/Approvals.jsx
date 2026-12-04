
import { useEffect, useMemo, useState } from "react";
import {
  Search, CheckCircle2, XCircle, Clock3, CalendarDays, Download,
  FileSpreadsheet,
  FileClock, Eye, X, Check, History, FileText, Image,
  BriefcaseBusiness, Filter
} from "lucide-react";
import { API_BASE_URL, apiUrl, authenticatedFetch } from "../utils/api.js";
import { createExcelFile } from "../utils/timesheetExport.js";
import LeaveDocumentPreview from "../components/LeaveDocumentPreview.jsx";
import "./Approvals.css";

async function approvalsRequest(path = "", { method = "GET", body, signal } = {}) {
  const token = localStorage.getItem("authToken");
  if (!token) {
    throw new Error("Please sign in again to access approvals.");
  }

  const response = await authenticatedFetch(apiUrl(`/approvals${path}`), {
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
      `Approvals API returned a non-JSON response (HTTP ${response.status}) from ${API_BASE_URL}. ` +
      "Check the Vercel function logs."
    );
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || "Approval request failed.");
  }

  return result;
}

const formatDate = (date) => {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return "—";
  }

  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date
  ) {
    return "—";
  }

  return parsedDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  });
};

const approvalExportColumns = [
  ["Request ID", "recordId"],
  ["Employee", "employee"],
  ["Employee ID", "employeeId"],
  ["Department", "department"],
  ["Category", "category"],
  ["Leave Type", "type"],
  ["Project", "project"],
  ["Task", "task"],
  ["Work Date", "week"],
  ["From Date", "from"],
  ["To Date", "to"],
  ["Days", "days"],
  ["Hours", "hours"],
  ["Reason / Description", "reason"],
  ["Submitted", "submitted"],
  ["Status", "status"],
  ["Reviewed Date", "actionDate"]
];

function escapeCsvCell(value) {
  const text = String(value ?? "");
  const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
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

function createApprovalExportFilename(extension) {
  return `approvals-${new Date().toISOString().slice(0, 10)}.${extension}`;
}

export default function Approvals() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [rejectRequest, setRejectRequest] = useState(null);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState("");
  const [documentPreview, setDocumentPreview] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    approvalsRequest("", { signal: controller.signal })
      .then(setRequests)
      .catch(loadError => {
        if (loadError.name !== "AbortError") {
          setError(loadError.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, []);

  const pendingCount = requests.filter(r => r.status === "Pending").length;
  const approvedCount = requests.filter(r => r.status === "Approved").length;
  const rejectedCount = requests.filter(r => r.status === "Rejected").length;

  const filteredRequests = useMemo(() => {
    return requests.filter(request => {
      const matchesTab =
        activeTab === "All" || request.category === activeTab;

      const matchesStatus =
        statusFilter === "All" || request.status === statusFilter;

      const query = search.toLowerCase();

      const matchesSearch =
        request.employee.toLowerCase().includes(query) ||
        request.employeeId.toLowerCase().includes(query) ||
        request.department.toLowerCase().includes(query) ||
        (request.project || "").toLowerCase().includes(query) ||
        (request.type || "").toLowerCase().includes(query);

      return matchesTab && matchesStatus && matchesSearch;
    });
  }, [requests, activeTab, statusFilter, search]);

  const exportFilteredRequests = () => {
    setError("");

    try {
      const header = approvalExportColumns.map(([label]) => label);
      const rows = filteredRequests.map(request =>
        approvalExportColumns.map(([, key]) => request[key])
      );
      const csv = [header, ...rows]
        .map(row => row.map(escapeCsvCell).join(","))
        .join("\r\n");

      downloadBlob(
        new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
        createApprovalExportFilename("csv")
      );
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "Unable to export approval requests."
      );
    }
  };

  const exportFilteredRequestsToExcel = () => {
    setError("");

    try {
      const rows = filteredRequests.map(request =>
        Object.fromEntries(
          approvalExportColumns.map(([label, key]) => [
            label,
            request[key] ?? ""
          ])
        )
      );

      downloadBlob(
        new Blob([createExcelFile(rows, approvalExportColumns, "Approvals")], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        }),
        createApprovalExportFilename("xlsx")
      );
    } catch (exportError) {
      setError(
        exportError instanceof Error
          ? exportError.message
          : "Unable to export approval requests to Excel."
      );
    }
  };

  const updateStatus = async (id, status) => {
    const request = requests.find(item => item.id === id);
    if (!request) return;

    setSavingId(id);
    setError("");

    try {
      const result = await approvalsRequest(
        `/${request.category.toLowerCase()}/${encodeURIComponent(request.recordId)}`,
        { method: "PATCH", body: { status } }
      );

      setRequests(previous =>
        previous.map(item =>
          item.id === id
            ? { ...item, status: result.status, actionDate: result.actionDate }
            : item
        )
      );
      setSelectedRequest(null);
      setRejectRequest(null);
    } catch (updateError) {
      setError(updateError.message);
    } finally {
      setSavingId("");
    }
  };

  const openReject = (request) => {
    setRejectRequest(request);
    setError("");
  };

  const submitRejection = () => {
    if (rejectRequest) {
      updateStatus(rejectRequest.id, "Rejected");
    }
  };

  const openDetails = (request) => {
    setSelectedRequest(request);
  };

  return (
    <div className="approvals-page">

      <div className="approvals-header">
        <div>
          <h1>Approvals</h1>
          <p>Review and manage employee leave and timesheet requests.</p>
        </div>

        <div className="approval-header-date">
          <CalendarDays size={16} />
          {new Date().toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
          })}
        </div>
      </div>

      {error && <p className="approval-error" role="alert">{error}</p>}

      {/* Summary cards */}
      <div className="approval-stats">
        <div className="approval-stat-card">
          <div className="approval-stat-icon pending-icon">
            <Clock3 size={19} />
          </div>
          <div>
            <span>Pending Requests</span>
            <h2>{pendingCount}</h2>
          </div>
        </div>

        <div className="approval-stat-card">
          <div className="approval-stat-icon approved-icon">
            <CheckCircle2 size={19} />
          </div>
          <div>
            <span>Approved</span>
            <h2>{approvedCount}</h2>
          </div>
        </div>

        <div className="approval-stat-card">
          <div className="approval-stat-icon rejected-icon">
            <XCircle size={19} />
          </div>
          <div>
            <span>Rejected</span>
            <h2>{rejectedCount}</h2>
          </div>
        </div>

        <div className="approval-stat-card">
          <div className="approval-stat-icon total-icon">
            <FileClock size={19} />
          </div>
          <div>
            <span>Total Requests</span>
            <h2>{requests.length}</h2>
          </div>
        </div>
      </div>

      {/* Main approval panel */}
      <section className="approval-panel">

        <div className="approval-panel-heading">
          <div>
            <h2>Approval Requests</h2>
            <p>Manage all employee submissions in one place.</p>
          </div>

          <div className="approval-history-label">
            <History size={15} />
            Approval History
          </div>
        </div>

        {/* Category tabs */}
        <div className="approval-tabs">
          {["All", "Leave", "Timesheet"].map(tab => (
            <button
              key={tab}
              className={activeTab === tab ? "active" : ""}
              onClick={() => setActiveTab(tab)}
            >
              {tab === "All" && <FileClock size={15} />}
              {tab === "Leave" && <CalendarDays size={15} />}
              {tab === "Timesheet" && <BriefcaseBusiness size={15} />}
              {tab === "All" ? "All Requests" : `${tab} Approvals`}
              {tab === "All" && (
                <span className="tab-count">{requests.length}</span>
              )}
              {tab === "Leave" && (
                <span className="tab-count">
                  {requests.filter(r => r.category === "Leave").length}
                </span>
              )}
              {tab === "Timesheet" && (
                <span className="tab-count">
                  {requests.filter(r => r.category === "Timesheet").length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Toolbar */}
        <div className="approval-toolbar">
          <div className="approval-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Search employee, ID, project..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div className="approval-toolbar-actions">
            <div className="approval-filter">
              <Filter size={15} />
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
              >
                <option value="All">All Status</option>
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
                <option value="Draft">Draft</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            <button
              className="approval-export-button"
              type="button"
              title="Download the currently filtered requests as a CSV file"
              onClick={exportFilteredRequests}
              disabled={loading || filteredRequests.length === 0}
            >
              <Download size={15} />
              Export CSV
            </button>
            <button
              className="approval-export-button"
              type="button"
              title="Download the currently filtered requests as an Excel file"
              onClick={exportFilteredRequestsToExcel}
              disabled={loading || filteredRequests.length === 0}
            >
              <FileSpreadsheet size={15} />
              Export Excel
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="approval-table-wrapper">
          <table className="approval-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Request Type</th>
                <th>Details</th>
                <th>Submitted</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading && (
                <tr>
                  <td colSpan="6">
                    <div className="approval-empty">Loading requests...</div>
                  </td>
                </tr>
              )}

              {!loading && filteredRequests.map(request => (
                <tr key={request.id}>
                  <td>
                    <div className="approval-employee">
                      <div className="employee-avatar">
                        {request.employee
                          .split(" ")
                          .map(word => word[0])
                          .slice(0, 2)
                          .join("")
                        }
                      </div>
                      <div>
                        <strong>{request.employee}</strong>
                        <span>{request.employeeId} · {request.department}</span>
                      </div>
                    </div>
                  </td>

                  <td>
                    <span className={`request-type ${request.category.toLowerCase()}`}>
                      {request.category === "Leave"
                        ? <CalendarDays size={13} />
                        : <BriefcaseBusiness size={13} />}
                      {request.category}
                    </span>
                  </td>

                  <td>
                    {request.category === "Leave" ? (
                      <div className="request-details">
                        <strong>{request.type}</strong>
                        <span>
                          {formatDate(request.from)} – {formatDate(request.to)}
                        </span>
                        <small>{request.days} day(s)</small>
                      </div>
                    ) : (
                      <div className="request-details">
                        <strong>{request.project} Project</strong>
                        <span>{formatDate(request.week)}</span>
                        <small>{request.hours} hours</small>
                      </div>
                    )}
                  </td>

                  <td
                    className="submitted-date"
                    title={
                      request.submissionDateFallback
                        ? "Submission date unavailable; showing the request date."
                        : undefined
                    }
                  >
                    {formatDate(request.submitted)}
                  </td>

                  <td>
                    <span className={`approval-status ${request.status.toLowerCase()}`}>
                      <span className="status-dot" />
                      {request.status}
                    </span>
                  </td>

                  <td>
                    <div className="approval-actions">
                      <button
                        className="action-view"
                        title="View details"
                        onClick={() => openDetails(request)}
                      >
                        <Eye size={16} />
                      </button>

                      {request.category === "Leave" && request.attachment && (
                        <button
                          className="action-view-document"
                          title="View supporting document"
                          aria-label={`View document ${request.attachment}`}
                          onClick={() => setDocumentPreview({
                            id: request.recordId,
                            fileName: request.attachment
                          })}
                        >
                          {/\.pdf$/i.test(request.attachment)
                            ? <FileText size={16} />
                            : <Image size={16} />}
                        </button>
                      )}

                      {request.status === "Pending" && (
                        <>
                          <button
                            className="action-approve"
                            title="Approve"
                            disabled={savingId === request.id}
                            onClick={() => updateStatus(request.id, "Approved")}
                          >
                            <Check size={16} />
                          </button>

                          <button
                            className="action-reject"
                            title="Reject"
                            disabled={savingId === request.id}
                            onClick={() => openReject(request)}
                          >
                            <X size={16} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}

              {!loading && filteredRequests.length === 0 && (
                <tr>
                  <td colSpan="6">
                    <div className="approval-empty">
                      <FileClock size={30} />
                      <strong>{error ? "Unable to load requests" : "No requests found"}</strong>
                      {!error && <span>Try changing your search or filters.</span>}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="approval-table-footer">
          Showing {filteredRequests.length} of {requests.length} requests
          <span>
            {pendingCount} requests awaiting your action
          </span>
        </div>
      </section>

      {/* Details modal */}
      {selectedRequest && (
        <div className="approval-modal-overlay" onClick={() => setSelectedRequest(null)}>
          <div
            className="approval-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="approval-modal-header">
              <div>
                <h2>Request Details</h2>
                <p>Request #{selectedRequest.id}</p>
              </div>
              <button onClick={() => setSelectedRequest(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="approval-detail-employee">
              <div className="employee-avatar large">
                {selectedRequest.employee.split(" ").map(w => w[0]).slice(0, 2).join("")}
              </div>
              <div>
                <strong>{selectedRequest.employee}</strong>
                <span>
                  {selectedRequest.employeeId} · {selectedRequest.department}
                </span>
              </div>
              <span className={`approval-status ${selectedRequest.status.toLowerCase()}`}>
                <span className="status-dot" />
                {selectedRequest.status}
              </span>
            </div>

            <div className="approval-detail-grid">
              <div>
                <label>Request Category</label>
                <strong>{selectedRequest.category}</strong>
              </div>

              <div>
                <label>Submitted Date</label>
                <strong>{formatDate(selectedRequest.submitted)}</strong>
              </div>

              {selectedRequest.category === "Leave" ? (
                <>
                  <div>
                    <label>Leave Type</label>
                    <strong>{selectedRequest.type}</strong>
                  </div>
                  <div>
                    <label>Duration</label>
                    <strong>{selectedRequest.days} day(s)</strong>
                  </div>
                  <div>
                    <label>From Date</label>
                    <strong>{formatDate(selectedRequest.from)}</strong>
                  </div>
                  <div>
                    <label>To Date</label>
                    <strong>{formatDate(selectedRequest.to)}</strong>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label>Project</label>
                    <strong>{selectedRequest.project}</strong>
                  </div>
                  <div>
                    <label>Total Hours</label>
                    <strong>{selectedRequest.hours} hours</strong>
                  </div>
                  <div>
                    <label>Task</label>
                    <strong>{selectedRequest.task || "—"}</strong>
                  </div>
                  <div className="detail-full">
                    <label>Work Date</label>
                    <strong>{formatDate(selectedRequest.week)}</strong>
                  </div>
                </>
              )}

              <div className="detail-full">
                <label>{selectedRequest.category === "Leave" ? "Reason" : "Description"}</label>
                <strong>{selectedRequest.reason || "—"}</strong>
              </div>
              {selectedRequest.category === "Leave" && (
                <div className="detail-full">
                  <label>Supporting Document</label>
                  {selectedRequest.attachment ? (
                    <button
                      type="button"
                      className="approval-document-open"
                      onClick={() => setDocumentPreview({
                        id: selectedRequest.recordId,
                        fileName: selectedRequest.attachment
                      })}
                    >
                      {/\.pdf$/i.test(selectedRequest.attachment)
                        ? <FileText size={15} />
                        : <Image size={15} />}
                      <span>{selectedRequest.attachment}</span>
                    </button>
                  ) : (
                    <strong>—</strong>
                  )}
                </div>
              )}
            </div>

            {selectedRequest.category === "Timesheet" &&
              selectedRequest.dailyHours && (
                <div className="daily-hours-section">
                  <h3>Daily Working Hours</h3>
                  {selectedRequest.dailyHours.map((day, index) => (
                    <div className="daily-hours-row" key={index}>
                      <span>{day.day} <small>{formatDate(day.date)}</small></span>
                      <strong>{day.hours} hrs</strong>
                    </div>
                  ))}
                </div>
              )}

            {error && <span className="approval-error" role="alert">{error}</span>}

            {selectedRequest.status === "Pending" && (
              <div className="approval-modal-actions">
                <button
                  className="modal-reject-button"
                  onClick={() => {
                    const request = selectedRequest;
                    setSelectedRequest(null);
                    openReject(request);
                  }}
                >
                  Reject Request
                </button>
                <button
                  className="modal-approve-button"
                  disabled={savingId === selectedRequest.id}
                  onClick={() => updateStatus(selectedRequest.id, "Approved")}
                >
                  <Check size={16} /> Approve Request
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reject modal */}
      {rejectRequest && (
        <div className="approval-modal-overlay" onClick={() => setRejectRequest(null)}>
          <div
            className="approval-reject-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="approval-modal-header">
              <div>
                <h2>Reject Request</h2>
                <p>{rejectRequest.employee} · {rejectRequest.category}</p>
              </div>
              <button onClick={() => setRejectRequest(null)}>
                <X size={20} />
              </button>
            </div>

            {error && <span className="approval-error" role="alert">{error}</span>}

            <p>This request will be marked as rejected in the database.</p>

            <div className="approval-modal-actions">
              <button
                className="modal-cancel-button"
                onClick={() => setRejectRequest(null)}
              >
                Cancel
              </button>
              <button
                className="modal-reject-button"
                disabled={savingId === rejectRequest.id}
                onClick={submitRejection}
              >
                Confirm Rejection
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
