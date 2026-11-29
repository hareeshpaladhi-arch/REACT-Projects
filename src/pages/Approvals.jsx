
import React, { useEffect, useMemo, useState } from "react";
import {
  Search,
  CheckCircle2,
  XCircle,
  Clock3,
  CalendarDays,
  FileText,
  Briefcase,
  Eye,
  X,
  Check,
  Ban,
  RefreshCw,
  Filter
} from "lucide-react";

import "./Approvals.css";

const LEAVE_API = "http://localhost:8082/api/worksync/leave";
const TIMESHEET_API = "http://localhost:8082/api/worksync/timesheet";

const getValue = (obj, keys, fallback = "") => {
  for (const key of keys) {
    if (obj?.[key] !== undefined && obj?.[key] !== null && obj[key] !== "") {
      return obj[key];
    }
  }
  return fallback;
};

const normalizeStatus = (status) => {
  const value = String(status || "Pending").toLowerCase();

  if (value.includes("approv")) return "Approved";
  if (value.includes("reject")) return "Rejected";

  return "Pending";
};

const normalizeLeave = (item) => ({
  id: getValue(item, ["id", "leaveId", "requestId"]),
  type: "Leave",
  employee: getValue(item, [
    "employeeName",
    "employee",
    "userName",
    "fullName",
    "requestorName",
    "createdBy"
  ], "Employee"),
  employeeId: getValue(item, [
    "employeeId",
    "empId",
    "employeeCode",
    "userId"
  ]),
  department: getValue(item, [
    "department",
    "departmentName",
    "deptName"
  ], "-"),
  leaveType: getValue(item, [
    "leaveType",
    "type",
    "leaveCategory"
  ], "-"),
  fromDate: getValue(item, [
    "fromDate",
    "startDate",
    "leaveFrom"
  ]),
  toDate: getValue(item, [
    "toDate",
    "endDate",
    "leaveTo"
  ]),
  days: getValue(item, [
    "totalDays",
    "days",
    "numberOfDays"
  ], "-"),
  reason: getValue(item, [
    "reason",
    "description",
    "remarks"
  ], "-"),
  status: normalizeStatus(
    getValue(item, ["status", "approvalStatus", "leaveStatus"], "Pending")
  ),
  rejectionReason: getValue(item, [
    "rejectionReason",
    "approverRemarks"
  ]),
  original: item
});

const normalizeTimesheet = (item) => ({
  id: getValue(item, ["id", "timesheetId", "requestId"]),
  type: "Timesheet",
  employee: getValue(item, [
    "employeeName",
    "employee",
    "userName",
    "fullName",
    "createdBy"
  ], "Employee"),
  employeeId: getValue(item, [
    "employeeId",
    "empId",
    "employeeCode",
    "userId"
  ]),
  department: getValue(item, [
    "department",
    "departmentName",
    "deptName"
  ], "-"),
  project: getValue(item, [
    "projectName",
    "project",
    "projectCode"
  ], "-"),
  date: getValue(item, [
    "date",
    "workDate",
    "weekStartDate"
  ]),
  hours: getValue(item, [
    "totalHours",
    "hours",
    "workingHours",
    "loggedHours"
  ], "-"),
  description: getValue(item, [
    "description",
    "taskDescription",
    "remarks",
    "workDescription"
  ], "-"),
  status: normalizeStatus(
    getValue(item, ["status", "approvalStatus", "timesheetStatus"], "Pending")
  ),
  rejectionReason: getValue(item, [
    "rejectionReason",
    "approverRemarks"
  ]),
  original: item
});

export default function Approvals() {
  const [activeTab, setActiveTab] = useState("Leave");
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [timesheetRequests, setTimesheetRequests] = useState([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");

  const loadApprovals = async () => {
    setLoading(true);
    setError("");

    try {
      const [leaveResponse, timesheetResponse] = await Promise.all([
        fetch(`${LEAVE_API}/all`, {
          method: "GET",
          credentials: "include",
          headers: {
            Accept: "application/json"
          }
        }),

        fetch(`${TIMESHEET_API}/all`, {
          method: "GET",
          credentials: "include",
          headers: {
            Accept: "application/json"
          }
        })
      ]);

      if (leaveResponse.status === 401 || timesheetResponse.status === 401) {
        throw new Error("Please login first.");
      }

      if (leaveResponse.status === 403 || timesheetResponse.status === 403) {
        throw new Error("You do not have permission to view all approvals.");
      }

      if (!leaveResponse.ok || !timesheetResponse.ok) {
        throw new Error("Unable to load approval requests.");
      }

      const leaveData = await leaveResponse.json();
      const timesheetData = await timesheetResponse.json();

      setLeaveRequests(
        (Array.isArray(leaveData) ? leaveData : []).map(normalizeLeave)
      );

      setTimesheetRequests(
        (Array.isArray(timesheetData) ? timesheetData : []).map(normalizeTimesheet)
      );
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApprovals();
  }, []);

  const allRequests = useMemo(
    () => [...leaveRequests, ...timesheetRequests],
    [leaveRequests, timesheetRequests]
  );

  const activeRequests = activeTab === "Leave"
    ? leaveRequests
    : timesheetRequests;

  const counts = useMemo(() => ({
    total: allRequests.length,
    pending: allRequests.filter(r => r.status === "Pending").length,
    approved: allRequests.filter(r => r.status === "Approved").length,
    rejected: allRequests.filter(r => r.status === "Rejected").length
  }), [allRequests]);

  const filteredRequests = useMemo(() => {
    return activeRequests.filter(request => {
      const searchText = [
        request.employee,
        request.employeeId,
        request.department,
        request.type,
        request.leaveType,
        request.project
      ].join(" ").toLowerCase();

      const matchesSearch = searchText.includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "All" || request.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [activeRequests, search, statusFilter]);

  const updateRequestStatus = async (request, newStatus) => {
    if (!request?.id) {
      alert("Request ID is missing.");
      return;
    }

    if (newStatus === "Rejected" && !rejectionReason.trim()) {
      alert("Please enter a rejection reason.");
      return;
    }

    setActionLoading(true);

    try {
      const api = request.type === "Leave"
        ? LEAVE_API
        : TIMESHEET_API;

      /*
       * IMPORTANT:
       * The request body must match your actual
       * LeaveRequestWorkSync / TimesheetRequest DTO.
       *
       * This is a placeholder payload. See the DTO
       * integration note below before using it.
       */
      const payload = {
        status: newStatus,
        rejectionReason: newStatus === "Rejected"
          ? rejectionReason.trim()
          : null
      };

      const response = await fetch(`${api}/${request.id}`, {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || "Unable to update approval.");
      }

      setSelectedRequest(null);
      setRejectionReason("");

      await loadApprovals();

      alert(`Request ${newStatus.toLowerCase()} successfully.`);
    } catch (err) {
      alert(err.message || "Failed to update request.");
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusClass = (status) => {
    if (status === "Approved") return "approval-status approved";
    if (status === "Rejected") return "approval-status rejected";
    return "approval-status pending";
  };

  const formatDate = (date) => {
    if (!date) return "-";

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) return date;

    return parsed.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  };

  return (
    <div className="approvals-page">

      <div className="approvals-header">
        <div>
          <h2>Approvals</h2>
          <p>Review and manage employee leave and timesheet requests.</p>
        </div>

        <button
          className="approval-refresh-btn"
          onClick={loadApprovals}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <div className="approval-stats">

        <div className="approval-stat-card">
          <div className="approval-stat-icon total-icon">
            <FileText size={20} />
          </div>
          <div>
            <span>Total Requests</span>
            <h3>{counts.total}</h3>
          </div>
        </div>

        <div className="approval-stat-card">
          <div className="approval-stat-icon pending-icon">
            <Clock3 size={20} />
          </div>
          <div>
            <span>Pending</span>
            <h3>{counts.pending}</h3>
          </div>
        </div>

        <div className="approval-stat-card">
          <div className="approval-stat-icon approved-icon">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <span>Approved</span>
            <h3>{counts.approved}</h3>
          </div>
        </div>

        <div className="approval-stat-card">
          <div className="approval-stat-icon rejected-icon">
            <XCircle size={20} />
          </div>
          <div>
            <span>Rejected</span>
            <h3>{counts.rejected}</h3>
          </div>
        </div>

      </div>

      <div className="approval-content">

        <div className="approval-toolbar">

          <div className="approval-tabs">
            <button
              className={activeTab === "Leave" ? "active" : ""}
              onClick={() => {
                setActiveTab("Leave");
                setStatusFilter("All");
              }}
            >
              <CalendarDays size={16} />
              Leave Requests
              <span>{leaveRequests.length}</span>
            </button>

            <button
              className={activeTab === "Timesheet" ? "active" : ""}
              onClick={() => {
                setActiveTab("Timesheet");
                setStatusFilter("All");
              }}
            >
              <Briefcase size={16} />
              Timesheet Requests
              <span>{timesheetRequests.length}</span>
            </button>
          </div>

          <div className="approval-filters">

            <div className="approval-search">
              <Search size={17} />
              <input
                type="text"
                placeholder="Search employee, project..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="approval-status-filter">
              <Filter size={16} />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All Status</option>
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>

          </div>
        </div>

        {error && (
          <div className="approval-error">
            {error}
          </div>
        )}

        {loading ? (
          <div className="approval-empty">
            <RefreshCw className="approval-spin" size={25} />
            <p>Loading approval requests...</p>
          </div>
        ) : (
          <div className="approval-table-wrapper">
            <table className="approval-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>{activeTab === "Leave" ? "Leave Type" : "Project"}</th>
                  <th>{activeTab === "Leave" ? "Duration" : "Work Date"}</th>
                  <th>{activeTab === "Leave" ? "Days" : "Hours"}</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredRequests.map(request => (
                  <tr key={`${request.type}-${request.id}`}>

                    <td>
                      <div className="approval-employee">
                        <div className="approval-avatar">
                          {request.employee?.charAt(0)?.toUpperCase() || "E"}
                        </div>

                        <div>
                          <strong>{request.employee}</strong>
                          <small>
                            {request.employeeId || request.department}
                          </small>
                        </div>
                      </div>
                    </td>

                    <td>
                      {activeTab === "Leave"
                        ? request.leaveType
                        : request.project}
                    </td>

                    <td>
                      {activeTab === "Leave"
                        ? `${formatDate(request.fromDate)} - ${formatDate(request.toDate)}`
                        : formatDate(request.date)}
                    </td>

                    <td>
                      {activeTab === "Leave"
                        ? request.days
                        : request.hours}
                    </td>

                    <td>
                      <span className={getStatusClass(request.status)}>
                        {request.status}
                      </span>
                    </td>

                    <td>
                      <button
                        className="approval-view-btn"
                        onClick={() => {
                          setSelectedRequest(request);
                          setRejectionReason("");
                        }}
                        title="View details"
                      >
                        <Eye size={17} />
                      </button>
                    </td>

                  </tr>
                ))}

                {filteredRequests.length === 0 && (
                  <tr>
                    <td colSpan="6">
                      <div className="approval-empty">
                        <FileText size={30} />
                        <p>No {activeTab.toLowerCase()} requests found.</p>
                      </div>
                    </td>
                  </tr>
                )}

              </tbody>
            </table>
          </div>
        )}

      </div>

      {selectedRequest && (
        <div
          className="approval-modal-overlay"
          onClick={() => setSelectedRequest(null)}
        >
          <div
            className="approval-modal"
            onClick={(e) => e.stopPropagation()}
          >

            <div className="approval-modal-header">
              <div>
                <h3>{selectedRequest.type} Request</h3>
                <p>Request ID: {selectedRequest.id}</p>
              </div>

              <button
                className="approval-close-btn"
                onClick={() => setSelectedRequest(null)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="approval-modal-body">

              <div className="approval-detail-grid">

                <div className="approval-detail-item">
                  <label>Employee Name</label>
                  <strong>{selectedRequest.employee}</strong>
                </div>

                <div className="approval-detail-item">
                  <label>Employee ID</label>
                  <strong>{selectedRequest.employeeId || "-"}</strong>
                </div>

                <div className="approval-detail-item">
                  <label>Department</label>
                  <strong>{selectedRequest.department || "-"}</strong>
                </div>

                <div className="approval-detail-item">
                  <label>Status</label>
                  <span className={getStatusClass(selectedRequest.status)}>
                    {selectedRequest.status}
                  </span>
                </div>

                {selectedRequest.type === "Leave" ? (
                  <>
                    <div className="approval-detail-item">
                      <label>Leave Type</label>
                      <strong>{selectedRequest.leaveType}</strong>
                    </div>

                    <div className="approval-detail-item">
                      <label>Total Days</label>
                      <strong>{selectedRequest.days}</strong>
                    </div>

                    <div className="approval-detail-item">
                      <label>From Date</label>
                      <strong>{formatDate(selectedRequest.fromDate)}</strong>
                    </div>

                    <div className="approval-detail-item">
                      <label>To Date</label>
                      <strong>{formatDate(selectedRequest.toDate)}</strong>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="approval-detail-item">
                      <label>Project</label>
                      <strong>{selectedRequest.project}</strong>
                    </div>

                    <div className="approval-detail-item">
                      <label>Work Date</label>
                      <strong>{formatDate(selectedRequest.date)}</strong>
                    </div>

                    <div className="approval-detail-item">
                      <label>Total Hours</label>
                      <strong>{selectedRequest.hours}</strong>
                    </div>
                  </>
                )}

              </div>

              <div className="approval-description">
                <label>
                  {selectedRequest.type === "Leave"
                    ? "Reason"
                    : "Work Description"}
                </label>
                <p>
                  {selectedRequest.reason ||
                    selectedRequest.description ||
                    "-"}
                </p>
              </div>

              {selectedRequest.status === "Rejected" &&
                selectedRequest.rejectionReason && (
                  <div className="approval-description">
                    <label>Rejection Reason</label>
                    <p>{selectedRequest.rejectionReason}</p>
                  </div>
                )}

              {selectedRequest.status === "Pending" && (
                <div className="approval-rejection-field">
                  <label>Rejection Reason (required when rejecting)</label>
                  <textarea
                    rows="3"
                    placeholder="Enter reason for rejection..."
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                  />
                </div>
              )}

            </div>

            <div className="approval-modal-footer">

              <button
                className="approval-cancel-btn"
                onClick={() => setSelectedRequest(null)}
                disabled={actionLoading}
              >
                Close
              </button>

              {selectedRequest.status === "Pending" && (
                <>
                  <button
                    className="approval-reject-btn"
                    onClick={() =>
                      updateRequestStatus(selectedRequest, "Rejected")
                    }
                    disabled={actionLoading}
                  >
                    <Ban size={16} />
                    Reject
                  </button>

                  <button
                    className="approval-approve-btn"
                    onClick={() =>
                      updateRequestStatus(selectedRequest, "Approved")
                    }
                    disabled={actionLoading}
                  >
                    <Check size={16} />
                    Approve
                  </button>
                </>
              )}

            </div>

          </div>
        </div>
      )}

    </div>
  );
}
