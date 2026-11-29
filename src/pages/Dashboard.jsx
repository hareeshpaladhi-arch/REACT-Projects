
import React, { useCallback, useEffect, useMemo, useState } from "react";
import ReactECharts from "echarts-for-react";

import {
  Clock3,
  CalendarDays,
  CheckCircle2,
  Timer,
  TrendingUp,
  ArrowUpRight,
  BriefcaseBusiness,
  ChevronDown,
  CalendarCheck,
  RefreshCw
} from "lucide-react";

import "./Dashboard.css";

const TIMESHEET_API = "http://localhost:8082/api/worksync/timesheet";
const LEAVE_API = "http://localhost:8082/api/worksync/leave";

// ------------------------------------
// COMMON HELPERS
// ------------------------------------

const getField = (obj, names, fallback = null) => {
  if (!obj || typeof obj !== "object") return fallback;

  for (const name of names) {
    const key = Object.keys(obj).find(
      item => item.toLowerCase() === name.toLowerCase()
    );

    if (
      key &&
      obj[key] !== null &&
      obj[key] !== undefined &&
      obj[key] !== ""
    ) {
      return obj[key];
    }
  }

  return fallback;
};

const getRecords = response => {
  if (Array.isArray(response)) return response;

  const candidates = [
    response?.data,
    response?.content,
    response?.timesheets,
    response?.leaves,
    response?.records
  ];

  for (const item of candidates) {
    if (Array.isArray(item)) return item;

    if (item && typeof item === "object") {
      const nested = getRecords(item);
      if (nested.length > 0) return nested;
    }
  }

  return [];
};

const getDate = value => {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
};

const getDateOnly = date => {
  if (!date) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const formatHours = value => Number(value || 0).toFixed(1);

const formatDate = value => {
  if (!value) return "--";

  return value.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
};

// ------------------------------------
// TIMESHEET HELPERS
// ------------------------------------

const getTimesheetDate = item =>
  getDate(
    getField(item, [
      "workDate",
      "date",
      "timesheetDate",
      "entryDate"
    ])
  );

const parseTime = value => {
  if (!value) return null;

  const parts = String(value).split(":");

  if (parts.length < 2) return null;

  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  const seconds = Number(parts[2] || 0);

  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {
    return null;
  }

  return hours * 60 + minutes + seconds / 60;
};

const getWorkingHours = item => {
  const directHours = getField(item, [
    "workingHours",
    "totalHours",
    "loggedHours",
    "hoursWorked",
    "durationHours"
  ]);

  if (directHours !== null) {
    const value = Number(directHours);

    if (Number.isFinite(value)) {
      return Math.max(0, value);
    }
  }

  const checkIn = getField(item, [
    "checkIn",
    "checkInTime",
    "inTime"
  ]);

  const checkOut = getField(item, [
    "checkOut",
    "checkOutTime",
    "outTime"
  ]);

  if (checkIn && checkOut) {
    const start = parseTime(checkIn);
    const end = parseTime(checkOut);

    if (start !== null && end !== null) {
      let minutes = end - start;

      if (minutes < 0) minutes += 1440;

      const breakMinutes = Number(
        getField(item, ["breakMinutes"], 0)
      );

      minutes -= Number.isFinite(breakMinutes)
        ? breakMinutes
        : 0;

      return Math.max(0, minutes / 60);
    }
  }

  return 0;
};

// ------------------------------------
// LEAVE HELPERS
// ------------------------------------

const getLeaveFromDate = item =>
  getDate(
    getField(item, [
      "fromDate",
      "startDate",
      "leaveStartDate"
    ])
  );

const getLeaveToDate = item =>
  getDate(
    getField(item, [
      "toDate",
      "endDate",
      "leaveEndDate"
    ])
  );

const getLeaveStatus = item =>
  String(
    getField(item, ["status", "leaveStatus"], "")
  ).trim().toUpperCase();

const getLeaveType = item =>
  String(
    getField(
      item,
      ["leaveType", "type", "leaveCategory"],
      "Other"
    )
  );

const getLeaveDays = item => {
  const directDays = Number(
    getField(item, [
      "totalDays",
      "numberOfDays",
      "leaveDays"
    ])
  );

  if (Number.isFinite(directDays) && directDays > 0) {
    return directDays;
  }

  const from = getLeaveFromDate(item);
  const to = getLeaveToDate(item);

  if (!from || !to) return 0;

  return Math.max(
    0,
    Math.round((to - from) / 86400000) + 1
  );
};

const getLeaveAllocation = response => {
  const source = response?.data || response;

  const direct = getField(source, [
    "totalAllocated",
    "allocatedDays",
    "totalLeaveAllocation",
    "annualLeaveAllocation",
    "leaveEntitlement"
  ]);

  if (
    direct !== null &&
    Number.isFinite(Number(direct))
  ) {
    return Number(direct);
  }

  const allocations = getField(source, [
    "leaveBalances",
    "leaveAllocations"
  ]);

  if (Array.isArray(allocations)) {
    return allocations.reduce((total, item) => {
      const value = Number(
        getField(item, [
          "allocatedDays",
          "totalAllocated",
          "entitledDays"
        ], 0)
      );

      return total + (
        Number.isFinite(value) ? value : 0
      );
    }, 0);
  }

  return null;
};

const getWeekStart = date => {
  const result = new Date(date);

  result.setHours(0, 0, 0, 0);

  const day = result.getDay();

  result.setDate(
    result.getDate() - (day === 0 ? 6 : day - 1)
  );

  return result;
};

const getLeaveColor = name => {
  const type = name.toLowerCase();

  if (type.includes("casual")) return "#7568EA";
  if (type.includes("sick")) return "#F2A65A";
  if (type.includes("earned") || type.includes("annual")) {
    return "#21B995";
  }
  if (type.includes("comp")) return "#E77DA9";

  return "#6B9CEB";
};

// ------------------------------------
// DASHBOARD
// ------------------------------------

export default function Dashboard() {
  const [timesheets, setTimesheets] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [leaveAllocation, setLeaveAllocation] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const currentYear = new Date().getFullYear();

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [weekOffset, setWeekOffset] = useState(0);

  // ------------------------------------
  // API FETCH
  // ------------------------------------

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [timesheetResponse, leaveResponse] =
        await Promise.all([
          fetch(TIMESHEET_API, {
            method: "GET",
            credentials: "include",
            headers: {
              Accept: "application/json"
            }
          }),

          fetch(LEAVE_API, {
            method: "GET",
            credentials: "include",
            headers: {
              Accept: "application/json"
            }
          })
        ]);

      if (!timesheetResponse.ok) {
        throw new Error(
          `Timesheet API failed: ${timesheetResponse.status}`
        );
      }

      if (!leaveResponse.ok) {
        throw new Error(
          `Leave API failed: ${leaveResponse.status}`
        );
      }

      const timesheetData = await timesheetResponse.json();
      const leaveData = await leaveResponse.json();

      setTimesheets(getRecords(timesheetData));
      setLeaves(getRecords(leaveData));
      setLeaveAllocation(getLeaveAllocation(leaveData));

    } catch (err) {
      console.error("Dashboard API error:", err);

      setError(
        err.message || "Unable to load dashboard data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // ------------------------------------
  // WEEKLY TIMESHEET DATA
  // ------------------------------------

  const weeklyData = useMemo(() => {
    const start = getWeekStart(new Date());

    start.setDate(start.getDate() + weekOffset * 7);

    const dayNames = [
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
      "Sun"
    ];

    const days = dayNames.map((day, index) => {
      const date = new Date(start);

      date.setDate(date.getDate() + index);

      const entries = timesheets.filter(item => {
        const workDate = getTimesheetDate(item);

        return (
          workDate &&
          getDateOnly(workDate) === getDateOnly(date)
        );
      });

      const hours = entries.reduce(
        (total, item) => total + getWorkingHours(item),
        0
      );

      return {
        day,
        date,
        hours
      };
    });

    const total = days.reduce(
      (sum, item) => sum + item.hours,
      0
    );

    const workingDays = days.filter(
      item => item.hours > 0
    ).length;

    return {
      days,
      total,
      workingDays,
      average: workingDays ? total / workingDays : 0,
      percentage: Math.min((total / 40) * 100, 100)
    };
  }, [timesheets, weekOffset]);

  // ------------------------------------
  // YEARLY LEAVE APPLICATIONS
  // ------------------------------------

  const yearlyLeaves = useMemo(() => {
    const yearStart = new Date(selectedYear, 0, 1);
    const yearEnd = new Date(selectedYear + 1, 0, 1);

    return leaves.filter(item => {
      const from = getLeaveFromDate(item);
      const to = getLeaveToDate(item);

      if (!from || !to) return false;

      return from < yearEnd && to >= yearStart;
    });
  }, [leaves, selectedYear]);

  // ALL APPLIED LEAVES
  const appliedLeaves = yearlyLeaves;

  // APPROVED LEAVES
  const approvedLeaves = useMemo(
    () =>
      yearlyLeaves.filter(
        item => getLeaveStatus(item) === "APPROVED"
      ),
    [yearlyLeaves]
  );

  // PENDING LEAVES
  const pendingLeaves = useMemo(
    () =>
      yearlyLeaves.filter(
        item => getLeaveStatus(item) === "PENDING"
      ),
    [yearlyLeaves]
  );

  // REJECTED LEAVES
  const rejectedLeaves = useMemo(
    () =>
      yearlyLeaves.filter(
        item => getLeaveStatus(item) === "REJECTED"
      ),
    [yearlyLeaves]
  );

  // TOTAL APPLIED DAYS
  const appliedLeaveDays = useMemo(
    () =>
      appliedLeaves.reduce(
        (total, item) => total + getLeaveDays(item),
        0
      ),
    [appliedLeaves]
  );

  // TOTAL APPROVED DAYS
  const leaveUsed = useMemo(
    () =>
      approvedLeaves.reduce(
        (total, item) => total + getLeaveDays(item),
        0
      ),
    [approvedLeaves]
  );

  // AVAILABLE LEAVE
  const leaveAvailable =
    leaveAllocation !== null
      ? Math.max(0, leaveAllocation - leaveUsed)
      : null;

  // ------------------------------------
  // LEAVE TYPE BREAKDOWN
  // ALL APPLIED LEAVES
  // ------------------------------------

  const leaveCategories = useMemo(() => {
    const categories = {};

    appliedLeaves.forEach(item => {
      const name = getLeaveType(item);
      const key = name.toLowerCase();

      if (!categories[key]) {
        categories[key] = {
          name,
          used: 0,
          color: getLeaveColor(name)
        };
      }

      categories[key].used += getLeaveDays(item);
    });

    return Object.values(categories);
  }, [appliedLeaves]);

  // ------------------------------------
  // TIMESHEET CHART
  // ------------------------------------

  const timesheetOption = useMemo(() => ({
    tooltip: {
      trigger: "axis",
      backgroundColor: "#20243A",
      borderWidth: 0,
      textStyle: {
        color: "#FFFFFF",
        fontSize: 12
      },
      formatter: params =>
        `${params[0].axisValue}<br/>${formatHours(
          params[0].value
        )} working hours`
    },

    grid: {
      left: 8,
      right: 12,
      top: 20,
      bottom: 12,
      containLabel: true
    },

    xAxis: {
      type: "category",
      data: weeklyData.days.map(item => item.day),
      axisTick: {
        show: false
      },
      axisLine: {
        show: false
      },
      axisLabel: {
        color: "#9298AA",
        fontSize: 11,
        margin: 13
      }
    },

    yAxis: {
      type: "value",
      min: 0,
      max: 10,
      interval: 2,
      axisTick: {
        show: false
      },
      axisLine: {
        show: false
      },
      axisLabel: {
        color: "#A0A5B5",
        fontSize: 10
      },
      splitLine: {
        lineStyle: {
          color: "#ECEEF4",
          type: "dashed"
        }
      }
    },

    series: [
      {
        type: "bar",
        data: weeklyData.days.map(item => item.hours),
        barWidth: "42%",
        showBackground: true,

        backgroundStyle: {
          color: "#F2F1FC",
          borderRadius: [7, 7, 0, 0]
        },

        itemStyle: {
          color: "#7568EA",
          borderRadius: [7, 7, 0, 0]
        }
      }
    ]
  }), [weeklyData]);

  // ------------------------------------
  // LEAVE DONUT CHART
  // ------------------------------------

  const leaveBalanceOption = useMemo(() => ({
    tooltip: {
      trigger: "item",
      formatter: "{b}: {c} days"
    },

    series: [
      {
        type: "pie",
        radius: ["76%", "91%"],
        center: ["50%", "50%"],
        label: {
          show: false
        },
        itemStyle: {
          borderWidth: 3,
          borderColor: "#FFFFFF",
          borderRadius: 8
        },
        data: [
          {
            name: "Applied",
            value: appliedLeaveDays,
            itemStyle: {
              color: "#7568EA"
            }
          },
          {
            name: "Approved",
            value: leaveUsed,
            itemStyle: {
              color: "#21B995"
            }
          },
          {
            name: "Pending",
            value: pendingLeaves.reduce(
              (sum, item) => sum + getLeaveDays(item),
              0
            ),
            itemStyle: {
              color: "#F2A65A"
            }
          },
          {
            name: "Rejected",
            value: rejectedLeaves.reduce(
              (sum, item) => sum + getLeaveDays(item),
              0
            ),
            itemStyle: {
              color: "#E77DA9"
            }
          }
        ]
      }
    ]
  }), [
    appliedLeaveDays,
    leaveUsed,
    pendingLeaves,
    rejectedLeaves
  ]);

  // ------------------------------------
  // EXISTING FOUR SUMMARY CARDS
  // ------------------------------------

  const summaryCards = [
    {
      title: "Total Working Hours",
      value: formatHours(weeklyData.total),
      unit: "hrs",
      description: "This week's logged hours",
      icon: Clock3,
      color: "purple",
      change: `${weeklyData.workingDays} working days`
    },
    {
      title: "Average Daily Hours",
      value: formatHours(weeklyData.average),
      unit: "hrs",
      description: "Average per working day",
      icon: Timer,
      color: "blue",
      change: "This week"
    },
    {
      title: "Applied Leaves",
      value: appliedLeaves.length,
      unit: "requests",
      description: `${formatHours(appliedLeaveDays)} days requested`,
      icon: CalendarDays,
      color: "orange",
      change: `${pendingLeaves.length} pending`
    },
    {
      title: "Approved Leaves",
      value: approvedLeaves.length,
      unit: "requests",
      description: `${formatHours(leaveUsed)} days approved`,
      icon: CheckCircle2,
      color: "green",
      change: `${rejectedLeaves.length} rejected`
    }
  ];

  // ------------------------------------
  // DISPLAY VALUES
  // ------------------------------------

  const balancePercentage =
    leaveAllocation !== null && leaveAllocation > 0
      ? Math.round(
          (leaveAvailable / leaveAllocation) * 100
        )
      : 0;

  const displayDate = new Date().toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "long",
      year: "numeric"
    }
  );

  // ------------------------------------
  // UI
  // ------------------------------------

  return (
    <div className="dashboard-page">

      {/* HEADER */}

      <div className="dashboard-header">
        <div>
          <div className="dashboard-eyebrow">
            <span className="eyebrow-dot" />
            WORKSPACE OVERVIEW
          </div>

          <h1>Dashboard</h1>

          <p>
            Welcome back! Here's your work and leave summary.
          </p>
        </div>

        <div className="dashboard-date">
          <CalendarDays size={16} />

          {displayDate}

          <button
            type="button"
            onClick={fetchDashboardData}
            disabled={loading}
            title="Refresh dashboard"
            style={{
              border: 0,
              background: "transparent",
              cursor: "pointer",
              color: "inherit",
              display: "flex",
              alignItems: "center"
            }}
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {error && (
        <div style={{
          padding: "10px 14px",
          borderRadius: 8,
          background: "#FFF0F0",
          color: "#C0392B",
          fontSize: 13
        }}>
          {error}
        </div>
      )}

      {/* FOUR EXISTING CARDS */}

      <div className="summary-grid">
        {summaryCards.map(card => {
          const Icon = card.icon;

          return (
            <div className="summary-card" key={card.title}>

              <div className="summary-card-top">
                <div className={`summary-icon ${card.color}`}>
                  <Icon size={19} />
                </div>

                <span className={`summary-change ${card.color}`}>
                  {card.change}
                </span>
              </div>

              <div className="summary-value">
                {loading ? "..." : card.value}
                <span>{card.unit}</span>
              </div>

              <div className="summary-title">
                {card.title}
              </div>

              <div className="summary-description">
                {card.description}
              </div>

            </div>
          );
        })}
      </div>

      {/* EXISTING ANALYTICS HEADING */}

      <div className="dashboard-section-heading">
        <div>
          <h2>Work Analytics</h2>

          <p>
            Track your productivity and leave utilization.
          </p>
        </div>
      </div>

      {/* TWO EXISTING CHARTS */}

      <div className="charts-grid">

        {/* TIMESHEET CHART */}

        <section className="chart-card">

          <div className="chart-card-header">
            <div>
              <div className="chart-title-row">
                <div className="chart-heading-icon purple">
                  <BriefcaseBusiness size={17} />
                </div>

                <h2>Timesheet Overview</h2>
              </div>

              <p>Daily working hours and productivity</p>
            </div>

            <div className="chart-filter">

              <button
                type="button"
                onClick={() =>
                  setWeekOffset(value => value - 1)
                }
                style={{
                  border: 0,
                  background: "transparent",
                  cursor: "pointer"
                }}
              >
                ‹
              </button>

              {weekOffset === 0
                ? "This week"
                : `${Math.abs(weekOffset)} week(s) ago`}

              <button
                type="button"
                onClick={() =>
                  setWeekOffset(value => Math.min(0, value + 1))
                }
                disabled={weekOffset === 0}
                style={{
                  border: 0,
                  background: "transparent",
                  cursor: "pointer"
                }}
              >
                ›
              </button>

            </div>
          </div>

          <div className="chart-highlight">
            <div>
              <div className="highlight-label">
                TOTAL LOGGED HOURS
              </div>

              <div className="highlight-value">
                {loading ? "..." : formatHours(weeklyData.total)}
                <span>hrs</span>

                <span className="highlight-growth">
                  <ArrowUpRight size={13} />
                  {formatHours(weeklyData.percentage)}%
                </span>
              </div>
            </div>

            <div className="highlight-side">
              <span>Weekly target</span>

              <strong>40 hrs</strong>

              <div className="progress-track">
                <div
                  className="progress-fill purple-fill"
                  style={{
                    width: `${weeklyData.percentage}%`
                  }}
                />
              </div>
            </div>
          </div>

          <div className="chart-container">
            <ReactECharts
              option={timesheetOption}
              notMerge={true}
              lazyUpdate={true}
              style={{
                width: "100%",
                height: "100%"
              }}
            />
          </div>

        </section>

        {/* LEAVE CHART */}

        <section className="chart-card leave-overview-card">

          <div className="chart-card-header">
            <div>
              <div className="chart-title-row">
                <div className="chart-heading-icon orange">
                  <CalendarCheck size={17} />
                </div>

                <h2>Leave Overview</h2>
              </div>

              <p>Your applied leave and utilization</p>
            </div>

            <div className="chart-filter">
              <select
                value={selectedYear}
                onChange={event =>
                  setSelectedYear(Number(event.target.value))
                }
                style={{
                  border: 0,
                  outline: "none",
                  background: "transparent",
                  cursor: "pointer",
                  color: "inherit"
                }}
              >
                {[currentYear, currentYear - 1, currentYear - 2].map(year => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>

              <ChevronDown size={14} />
            </div>
          </div>

          {/* LEAVE BALANCE */}

          <div className="leave-balance-panel">

            <div className="leave-balance-main">

              <span className="leave-label">
                APPLIED LEAVE DAYS
              </span>

              <div className="leave-balance-value">
                {loading ? "..." : formatHours(appliedLeaveDays)}
                <span>days</span>
              </div>

              <span className="leave-subtitle">
                {appliedLeaves.length} leave requests
              </span>

            </div>

            <div className="leave-circle">

              <ReactECharts
                option={leaveBalanceOption}
                notMerge={true}
                lazyUpdate={true}
                style={{
                  width: "100%",
                  height: "100%"
                }}
              />

              <div className="leave-circle-center">
                <strong>
                  {loading ? "..." : appliedLeaves.length}
                </strong>

                <span>Applied</span>
              </div>

            </div>

          </div>

          {/* LEAVE STATS */}

          <div className="leave-stats-grid">

            <div className="leave-stat-box">
              <span className="leave-stat-dot purple-dot" />

              <div>
                <strong>{appliedLeaves.length}</strong>
                <span>Applied</span>
              </div>
            </div>

            <div className="leave-stat-box">
              <span className="leave-stat-dot orange-dot" />

              <div>
                <strong>{approvedLeaves.length}</strong>
                <span>Approved</span>
              </div>
            </div>

            <div className="leave-stat-box">
              <span className="leave-stat-dot green-dot" />

              <div>
                <strong>{pendingLeaves.length}</strong>
                <span>Pending</span>
              </div>
            </div>

          </div>

          {/* LEAVE BREAKDOWN */}

          <div className="leave-category-heading">
            <strong>Leave Breakdown</strong>
            <span>Applied days</span>
          </div>

          <div className="leave-category-list">

            {leaveCategories.length === 0 ? (
              <div style={{
                padding: 15,
                textAlign: "center",
                color: "#9298AA",
                fontSize: 12
              }}>
                {loading
                  ? "Loading leave data..."
                  : "No leave applications for this year."}
              </div>
            ) : (
              leaveCategories.map(item => {
                const percentage = appliedLeaveDays > 0
                  ? (item.used / appliedLeaveDays) * 100
                  : 0;

                return (
                  <div
                    className="leave-category-item"
                    key={item.name}
                  >

                    <div className="leave-category-info">
                      <div className="leave-category-name">
                        <span
                          className="category-dot"
                          style={{
                            background: item.color
                          }}
                        />

                        {item.name}
                      </div>

                      <strong>
                        {formatHours(item.used)} days
                      </strong>
                    </div>

                    <div className="leave-progress">
                      <span
                        style={{
                          width: `${percentage}%`,
                          background: item.color
                        }}
                      />
                    </div>

                  </div>
                );
              })
            )}

          </div>

        </section>

      </div>

    </div>
  );
}
