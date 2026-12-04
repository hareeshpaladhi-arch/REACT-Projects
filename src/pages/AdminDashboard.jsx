import { useEffect, useState } from "react";
import { LayoutDashboard } from "lucide-react";
import ReactECharts from "echarts-for-react";
import { API_BASE_URL, apiUrl, authenticatedFetch } from "../utils/api.js";
import "./AdminDashboard.css";

function formatNumber(value) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function getCurrentMonthRange() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");

  return {
    startDate: `${year}-${month}-01`,
    endDate: `${year}-${month}-${String(today.getDate()).padStart(2, "0")}`,
  };
}

function getDatesInRange(startDate, endDate) {
  const dates = [];
  const current = new Date(`${startDate}T00:00:00.000Z`);
  const last = new Date(`${endDate}T00:00:00.000Z`);

  while (current <= last) {
    dates.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return dates;
}

function formatDayLabel(date) {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function escapeTooltipText(value) {
  return String(value).replace(/[&<>"']/g, character => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

export default function AdminDashboard({ isDark = false }) {
  const [dateRange, setDateRange] = useState(getCurrentMonthRange);
  const [appliedRange, setAppliedRange] = useState(dateRange);
  const [rangeMode, setRangeMode] = useState("current-month");
  const [rangeError, setRangeError] = useState("");
  const [dashboard, setDashboard] = useState({
    timesheets: [],
    dailyTimesheets: [],
    leaves: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboard() {
      setLoading(true);
      setError("");

      try {
        const token = localStorage.getItem("authToken");
        if (!token) {
          throw new Error("Please sign in again to view the admin dashboard.");
        }

        const query = new URLSearchParams(appliedRange);
        const response = await authenticatedFetch(apiUrl(`/dashboard/admin?${query}`), {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        if (!response.headers.get("content-type")?.includes("application/json")) {
          throw new Error(
            `Admin dashboard API returned a non-JSON response (HTTP ${response.status}) from ${API_BASE_URL}.`
          );
        }

        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.message || "Unable to load the admin dashboard.");
        }

        setDashboard(result);
      } catch (loadError) {
        if (loadError.name !== "AbortError") {
          setError(
            loadError instanceof TypeError
              ? "Unable to connect to the server. Check that the backend is running."
              : loadError instanceof Error
                ? loadError.message
                : "Unable to load the admin dashboard."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadDashboard();
    return () => controller.abort();
  }, [appliedRange]);

  function applyDateRange(event) {
    event.preventDefault();
    if (!dateRange.startDate || !dateRange.endDate) {
      setRangeError("Select both a start date and an end date.");
      return;
    }
    if (dateRange.startDate > dateRange.endDate) {
      setRangeError("The start date must be on or before the end date.");
      return;
    }

    setRangeError("");
    setAppliedRange({ ...dateRange });
  }

  function showCurrentMonth() {
    const currentMonth = getCurrentMonthRange();
    setDateRange(currentMonth);
    setAppliedRange(currentMonth);
    setRangeMode("current-month");
    setRangeError("");
  }

  function showCustomRange() {
    setRangeMode("custom");
    setRangeError("");
  }

  const totalHours = dashboard.timesheets.reduce(
    (total, employee) => total + employee.totalHours,
    0
  );
  const totalEntries = dashboard.timesheets.reduce(
    (total, employee) => total + employee.entries,
    0
  );
  const totalLeaveRequests = dashboard.leaves.reduce(
    (total, leave) => total + leave.requests,
    0
  );
  const dateLabels = getDatesInRange(
    appliedRange.startDate,
    appliedRange.endDate
  );
  const dailyTimesheetsByCell = new Map(
    dashboard.dailyTimesheets.map(entry => [
      `${entry.employeeId}:${entry.date}`,
      entry,
    ])
  );
  const fillData = dateLabels.flatMap((date, dateIndex) =>
    dashboard.timesheets.map((employee, employeeIndex) => {
      const entry = dailyTimesheetsByCell.get(`${employee.employeeId}:${date}`);
      return {
        value: [dateIndex, employeeIndex, entry?.entries || 0],
        statuses: entry?.statuses || {},
      };
    })
  );
  const maxDailyEntries = dashboard.dailyTimesheets.reduce(
    (maximum, entry) => Math.max(maximum, entry.entries),
    1
  );
  const chartLabelColor = isDark ? "#b1bdce" : "#9298AA";
  const chartMutedColor = isDark ? "#a3afc0" : "#8990A3";
  const chartGridColor = isDark ? "#354155" : "#ECEEF4";
  const timesheetOption = {
    backgroundColor: isDark ? "#202838" : "transparent",
    tooltip: {
      position: "top",
      backgroundColor: isDark ? "#141a27" : "#ffffff",
      borderColor: isDark ? "#354155" : "#e5e9f2",
      textStyle: { color: isDark ? "#f0f3f9" : "#30364f" },
      formatter: params => {
        const [dateIndex, employeeIndex, entries] = params.data.value;
        const employee = dashboard.timesheets[employeeIndex];
        const statuses = params.data.statuses;
        const statusLines = [
          ["Draft", statuses.draft],
          ["Pending", statuses.pending],
          ["Submitted", statuses.submitted],
          ["Approved", statuses.approved],
          ["Rejected", statuses.rejected],
          ["Other", statuses.other],
        ]
          .filter(([, count]) => count > 0)
          .map(([name, count]) => `${name}: ${formatNumber(count)}`);

        return [
          `<strong>${escapeTooltipText(employee.employeeName || employee.employeeId)}</strong>`,
          escapeTooltipText(formatDayLabel(dateLabels[dateIndex])),
          `Timesheet entries: ${formatNumber(entries)}`,
          ...(statusLines.length ? statusLines : ["No timesheet entries"]),
        ].join("<br/>");
      },
    },
    visualMap: {
      min: 0,
      max: maxDailyEntries,
      calculable: false,
      orient: "horizontal",
      left: "center",
      bottom: 0,
      itemWidth: 120,
      itemHeight: 10,
      text: ["More entries", "None"],
      textStyle: { color: chartMutedColor, fontSize: 9 },
      inRange: {
        color: isDark
          ? ["#293346", "#665bbd", "#a59af6"]
          : ["#F1F0FF", "#B6AEF3", "#7568E8"]
      },
    },
    grid: { left: 12, right: 12, top: 12, bottom: 52, containLabel: true },
    xAxis: {
      type: "category",
      data: dateLabels,
      axisLabel: {
        color: chartLabelColor,
        fontSize: 9,
        rotate: dateLabels.length > 14 ? 35 : 0,
        formatter: formatDayLabel,
      },
      axisLine: { show: false },
      axisTick: { show: false },
      splitArea: {
        show: true,
        areaStyle: {
          color: isDark ? ["#202838", "#252f40"] : ["#ffffff", "#f8f8fc"]
        }
      },
    },
    yAxis: {
      type: "category",
      inverse: true,
      data: dashboard.timesheets.map(
        employee => employee.employeeName || employee.employeeId
      ),
      axisLabel: {
        color: isDark ? "#c4ccda" : "#68748B",
        fontSize: 10,
        width: 110,
        overflow: "truncate",
      },
      axisLine: { show: false },
      axisTick: { show: false },
      splitArea: {
        show: true,
        areaStyle: {
          color: isDark ? ["#202838", "#252f40"] : ["#ffffff", "#f8f8fc"]
        }
      },
    },
    series: [
      {
        name: "Timesheet entries",
        type: "heatmap",
        data: fillData,
        itemStyle: {
          borderWidth: 2,
          borderColor: isDark ? "#202838" : "#fff"
        },
        emphasis: {
          itemStyle: {
            shadowBlur: 6,
            shadowColor: "rgba(37, 42, 64, 0.2)",
          },
        },
      },
    ],
  };
  const leaveOption = {
    backgroundColor: isDark ? "#202838" : "transparent",
    tooltip: {
      trigger: "axis",
      backgroundColor: isDark ? "#141a27" : "#ffffff",
      borderColor: isDark ? "#354155" : "#e5e9f2",
      textStyle: { color: isDark ? "#f0f3f9" : "#30364f" },
      axisPointer: { type: "shadow" },
      formatter: params => [
        params[0]?.axisValue,
        ...params.map(
          item => `${item.marker}${item.seriesName}: ${formatNumber(item.value)}`
        ),
      ].join("<br/>"),
    },
    legend: {
      top: 0,
      textStyle: { color: chartLabelColor, fontSize: 11 },
    },
    grid: { left: 12, right: 24, top: 42, bottom: 12, containLabel: true },
    xAxis: {
      type: "value",
      name: "Requests",
      nameTextStyle: { color: chartMutedColor, fontSize: 10 },
      axisLabel: { color: chartLabelColor, fontSize: 10 },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: chartGridColor, type: "dashed" } },
    },
    yAxis: {
      type: "category",
      inverse: true,
      data: dashboard.leaves.map(leave => leave.type),
      axisLabel: { color: isDark ? "#c4ccda" : "#68748B", fontSize: 11 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      {
        name: "Approved",
        type: "bar",
        stack: "requests",
        data: dashboard.leaves.map(leave => leave.approved),
        itemStyle: { color: "#21B995" },
      },
      {
        name: "Pending",
        type: "bar",
        stack: "requests",
        data: dashboard.leaves.map(leave => leave.pending),
        itemStyle: { color: "#F2A65A" },
      },
      {
        name: "Rejected",
        type: "bar",
        stack: "requests",
        data: dashboard.leaves.map(leave => leave.rejected),
        itemStyle: { color: "#E76F76" },
      },
      {
        name: "Cancelled",
        type: "bar",
        stack: "requests",
        data: dashboard.leaves.map(leave => leave.cancelled),
        itemStyle: { color: "#9AA1B2" },
      },
    ],
  };

  return (
    <div className="admin-dashboard-page">
      <header className="admin-dashboard-header">
        <div>
          <span className="admin-dashboard-eyebrow">ADMINISTRATION</span>
          <h1>Admin Dashboard</h1>
          <p>View daily timesheet submissions by employee and leave usage.</p>
        </div>
        <form
          className="admin-dashboard-filters"
          onSubmit={applyDateRange}
          aria-label="Timesheet date range"
        >
          <div
            className="admin-dashboard-range-presets"
            role="group"
            aria-label="Select dashboard date range"
          >
            <button
              type="button"
              className={rangeMode === "current-month" ? "active" : ""}
              aria-pressed={rangeMode === "current-month"}
              onClick={showCurrentMonth}
            >
              Current month
            </button>
            <button
              type="button"
              className={rangeMode === "custom" ? "active" : ""}
              aria-pressed={rangeMode === "custom"}
              onClick={showCustomRange}
            >
              Custom
            </button>
          </div>
          {rangeMode === "custom" && (
            <div className="admin-dashboard-date-range">
              <label>
                <span>From</span>
                <input
                  type="date"
                  value={dateRange.startDate}
                  onChange={event =>
                    setDateRange(current => ({
                      ...current,
                      startDate: event.target.value,
                    }))
                  }
                />
              </label>
              <label>
                <span>To</span>
                <input
                  type="date"
                  value={dateRange.endDate}
                  onChange={event =>
                    setDateRange(current => ({
                      ...current,
                      endDate: event.target.value,
                    }))
                  }
                />
              </label>
              <button type="submit">Apply</button>
            </div>
          )}
          {rangeError && (
            <span className="admin-dashboard-range-error" role="alert">
              {rangeError}
            </span>
          )}
        </form>
      </header>

      {loading && (
        <p className="admin-dashboard-status">Loading dashboard...</p>
      )}
      {error && (
        <p className="admin-dashboard-error" role="alert">{error}</p>
      )}

      {!loading && !error && (
        <>
          <section className="admin-dashboard-summary" aria-label="Dashboard totals">
            <article>
              <span>Employees</span>
              <strong>{dashboard.timesheets.length}</strong>
            </article>
            <article>
              <span>Timesheet entries</span>
              <strong>{formatNumber(totalEntries)}</strong>
            </article>
            <article>
              <span>Hours logged</span>
              <strong>{formatNumber(totalHours)}</strong>
            </article>
            <article>
              <span>Leave requests</span>
              <strong>{formatNumber(totalLeaveRequests)}</strong>
            </article>
          </section>

          <div className="admin-dashboard-charts">
            <section className="admin-dashboard-card">
              <div className="admin-dashboard-card-heading">
                <div className="admin-dashboard-icon">
                  <LayoutDashboard size={18} />
                </div>
                <div>
                  <h2>Timesheet fill by employee</h2>
                  <p>Daily entries; hover for each day’s approval status.</p>
                </div>
              </div>
              {dashboard.timesheets.length > 0 ? (
                <div className="admin-dashboard-chart">
                  <ReactECharts
                    option={timesheetOption}
                    notMerge
                    lazyUpdate
                    style={{ width: "100%", height: "100%" }}
                  />
                </div>
              ) : (
                <p className="admin-dashboard-empty">
                  No employees found for this dashboard.
                </p>
              )}
            </section>

            <section className="admin-dashboard-card">
              <div className="admin-dashboard-card-heading">
                <div className="admin-dashboard-icon leave">
                  <LayoutDashboard size={18} />
                </div>
                <div>
                  <h2>Leave by category</h2>
                  <p>All-time requests grouped by leave type and status.</p>
                </div>
              </div>
              {dashboard.leaves.length > 0 ? (
                <div className="admin-dashboard-chart">
                  <ReactECharts
                    option={leaveOption}
                    notMerge
                    lazyUpdate
                    style={{ width: "100%", height: "100%" }}
                  />
                </div>
              ) : (
                <p className="admin-dashboard-empty">
                  No leave applications found.
                </p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
