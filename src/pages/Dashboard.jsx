
import { useEffect, useState } from "react";
import ReactECharts from "echarts-for-react";

import {
  Clock3,
  CalendarDays,
  CheckCircle2,
  Timer,
  BriefcaseBusiness,
  ChevronDown,
  CalendarCheck,
  XCircle,
} from "lucide-react";

import { API_BASE_URL, apiUrl } from "../utils/api.js";
import "./Dashboard.css";

const summaryCardTemplates = [
  {
    title: "Total Working Hours",
    unit: "hrs",
    icon: Clock3,
    color: "purple",
  },
  {
    title: "Average Daily Hours",
    unit: "hrs",
    icon: Timer,
    color: "blue",
  },
  {
    title: "Available Leave",
    unit: "days",
    icon: CalendarDays,
    color: "orange",
  },
  {
    title: "Approved Leaves",
    unit: "days",
    icon: CheckCircle2,
    color: "green",
  },
];

const leaveCategoryStyles = {
  "Annual Leave": { color: "#21B995", className: "earned" },
  "Sick Leave": { color: "#F2A65A", className: "sick" },
  "Casual Leave": { color: "#7568EA", className: "casual" },
};

const appliedLeaveCardTemplates = [
  {
    key: "total",
    title: "Applied Leaves",
    icon: CalendarDays,
    color: "purple",
  },
  {
    key: "pending",
    title: "Pending",
    icon: Clock3,
    color: "orange",
  },
  {
    key: "approved",
    title: "Approved",
    icon: CheckCircle2,
    color: "green",
  },
  {
    key: "rejected",
    title: "Rejected",
    icon: XCircle,
    color: "red",
  },
];

const appliedLeaveStatusColors = {
  Pending: "#F2A65A",
  Approved: "#21B995",
  Rejected: "#E76F76",
  Cancelled: "#9AA1B2",
  Other: "#7568EA",
};

const createTimesheetOption = weeklyHours => ({
  tooltip: {
    trigger: "axis",
    backgroundColor: "#20243A",
    borderWidth: 0,
    padding: 10,
    textStyle: {
      color: "#fff",
      fontSize: 12,
    },
    formatter: (params) =>
      `${params[0].axisValue}<br/>${params[0].value} working hours`,
  },

  grid: {
    left: 8,
    right: 12,
    top: 20,
    bottom: 12,
    containLabel: true,
  },

  xAxis: {
    type: "category",
    data: weeklyHours.map((item) => item.day),
    axisTick: { show: false },
    axisLine: { show: false },
    axisLabel: {
      color: "#9298AA",
      fontSize: 11,
      margin: 13,
    },
  },

  yAxis: {
    type: "value",
    min: 0,
    max: Math.max(
      10,
      Math.ceil(Math.max(...weeklyHours.map(item => item.hours), 0) / 2) * 2
    ),
    interval: 2,
    axisTick: { show: false },
    axisLine: { show: false },
    axisLabel: {
      color: "#A0A5B5",
      fontSize: 10,
    },
    splitLine: {
      lineStyle: {
        color: "#ECEEF4",
        type: "dashed",
      },
    },
  },

  series: [
    {
      type: "bar",
      data: weeklyHours.map((item) => item.hours),
      barWidth: "42%",
      showBackground: true,

      backgroundStyle: {
        color: "#F2F1FC",
        borderRadius: [7, 7, 0, 0],
      },

      itemStyle: {
        color: "#7568EA",
        borderRadius: [7, 7, 0, 0],
      },

      emphasis: {
        itemStyle: {
          color: "#5144CF",
        },
      },
    },
  ],
});

const createLeaveBalanceOption = (leaveAvailable, leaveUsed) => ({
  tooltip: {
    show: true,
    trigger: "item",
    formatter: "{b}: {c} days",
  },

  series: [
    {
      type: "pie",
      radius: ["76%", "91%"],
      center: ["50%", "50%"],
      avoidLabelOverlap: true,

      label: { show: false },

      itemStyle: {
        borderWidth: 3,
        borderColor: "#fff",
        borderRadius: 8,
      },

      data: [
        {
          value: leaveAvailable,
          name: "Available",
          itemStyle: { color: "#7568EA" },
        },
        {
          value: leaveUsed,
          name: "Used",
          itemStyle: { color: "#EDEBFA" },
        },
      ],
    },
  ],
});

const createAppliedLeavesOption = byStatus => ({
  tooltip: {
    trigger: "item",
    formatter: "{b}: {c} request(s)",
  },
  legend: {
    orient: "vertical",
    right: 6,
    top: "middle",
    itemGap: 10,
    textStyle: { color: "#7F879A", fontSize: 10 },
  },
  series: [
    {
      type: "pie",
      radius: ["48%", "74%"],
      center: ["34%", "50%"],
      label: { show: false },
      itemStyle: {
        borderColor: "#fff",
        borderWidth: 3,
        borderRadius: 6,
      },
      data: byStatus.map(item => ({
        ...item,
        itemStyle: { color: appliedLeaveStatusColors[item.name] || "#7568EA" },
      })),
    },
  ],
});

export default function Dashboard() {
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboard() {
      try {
        const token = localStorage.getItem("authToken");
        if (!token) {
          throw new Error("Please sign in again to load your dashboard.");
        }

        const response = await fetch(apiUrl("/dashboard"), {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!response.headers.get("content-type")?.includes("application/json")) {
          throw new Error(
            `Dashboard API returned a non-JSON response from ${API_BASE_URL}. ` +
            "Check that the backend is running and VITE_API_URL points to it."
          );
        }
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Unable to load dashboard data.");
        }

        setDashboardData(result);
      } catch (loadError) {
        if (loadError.name !== "AbortError") {
          setError(
            loadError instanceof TypeError
              ? "Unable to connect to the server. Check that the backend is running."
              : loadError instanceof Error
                ? loadError.message
                : "Unable to load dashboard data."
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
  }, []);

  const timesheet = dashboardData?.timesheet || {
    weeklyHours: 0,
    averageDailyHours: 0,
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => ({
      day,
      hours: 0,
    })),
  };
  const leave = dashboardData?.leave || {
    totalAllocated: 0,
    used: 0,
    available: 0,
    categories: [],
  };
  const applications = leave.applications || {
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    byStatus: [],
  };
  const weeklyHours = timesheet.days;
  const totalHours = Number(timesheet.weeklyHours) || 0;
  const averageDailyHours = Number(timesheet.averageDailyHours) || 0;
  const leaveTotal = Number(leave.totalAllocated) || 0;
  const leaveUsed = Number(leave.used) || 0;
  const leaveAvailable = Number(leave.available) || 0;
  const leaveCategories = leave.categories.map(category => ({
    ...category,
    ...(leaveCategoryStyles[category.name] || {
      color: "#7568EA",
      className: "casual",
    }),
  }));
  const balancePercentage = leaveTotal
    ? Math.round((leaveAvailable / leaveTotal) * 100)
    : 0;
  const weeklyTarget = 40;
  const weeklyTargetPercentage = Math.min(
    100,
    (totalHours / weeklyTarget) * 100
  );
  const summaryCards = summaryCardTemplates.map((card, index) => {
    const values = [
      totalHours.toFixed(1),
      averageDailyHours.toFixed(1),
      leaveAvailable,
      leaveUsed,
    ];
    const descriptions = [
      "Logged from timesheets this week",
      "Across logged work days this week",
      "Your remaining leave balance",
      "Approved leave used this year",
    ];
    const changes = ["This week", "Per day", "Available", "This year"];

    return {
      ...card,
      value: values[index],
      description: descriptions[index],
      change: changes[index],
    };
  });
  const timesheetOption = createTimesheetOption(weeklyHours);
  const leaveBalanceOption = createLeaveBalanceOption(
    leaveAvailable,
    leaveUsed
  );
  const appliedLeaveCards = appliedLeaveCardTemplates.map(card => ({
    ...card,
    value: applications[card.key] || 0,
  }));
  const appliedLeavesOption = createAppliedLeavesOption(applications.byStatus);

  const currentDate = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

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
          {currentDate}
        </div>
      </div>

      {loading && (
        <p className="dashboard-status">Loading dashboard data...</p>
      )}
      {error && (
        <p className="dashboard-error" role="alert">{error}</p>
      )}

      {/* SUMMARY CARDS */}

      <div className="summary-grid">
        {summaryCards.map((card) => {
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
                {card.value}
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

      {/* ANALYTICS HEADING */}

      <div className="dashboard-section-heading">
        <div>
          <h2>Work Analytics</h2>
          <p>
            Track your productivity and leave utilization.
          </p>
        </div>
      </div>

      {/* CHARTS */}

      <div className="charts-grid">

        {/* TIMESHEET OVERVIEW */}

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

            <button className="chart-filter">
              This week
              <ChevronDown size={14} />
            </button>
          </div>

          <div className="chart-highlight">
            <div>
              <div className="highlight-label">
                TOTAL LOGGED HOURS
              </div>

              <div className="highlight-value">
                {totalHours.toFixed(1)} <span>hrs</span>
              </div>
            </div>

            <div className="highlight-side">
              <span>Weekly target</span>
              <strong>{weeklyTarget} hrs</strong>

              <div className="progress-track">
                <div
                  className="progress-fill purple-fill"
                  style={{ width: `${weeklyTargetPercentage}%` }}
                />
              </div>
            </div>
          </div>

          <div className="chart-container">
            <ReactECharts
              option={timesheetOption}
              notMerge={true}
              lazyUpdate={true}
              opts={{ renderer: "canvas" }}
              style={{
                width: "100%",
                height: "100%",
              }}
            />
          </div>

        </section>

        {/* LEAVE OVERVIEW */}

        <section className="chart-card leave-overview-card">

          <div className="chart-card-header">
            <div>
              <div className="chart-title-row">
                <div className="chart-heading-icon orange">
                  <CalendarCheck size={17} />
                </div>

                <h2>Leave Overview</h2>
              </div>

              <p>Your annual leave balance and utilization</p>
            </div>

            <button className="chart-filter">
              {new Date().getFullYear()}
              <ChevronDown size={14} />
            </button>
          </div>

          {/* BALANCE */}

          <div className="leave-balance-panel">

            <div className="leave-balance-main">
              <span className="leave-label">
                AVAILABLE LEAVES
              </span>

              <div className="leave-balance-value">
                {leaveAvailable}
                <span>days</span>
              </div>

              <span className="leave-subtitle">
                Remaining leave balance
              </span>
            </div>

            <div className="leave-circle">
              <ReactECharts
                option={leaveBalanceOption}
                notMerge={true}
                lazyUpdate={true}
                style={{
                  width: "100%",
                  height: "100%",
                }}
              />

              <div className="leave-circle-center">
                <strong>{balancePercentage}%</strong>
                <span>Balance</span>
              </div>
            </div>

          </div>

          {/* LEAVE STATS */}

          <div className="leave-stats-grid">

            <div className="leave-stat-box">
              <span className="leave-stat-dot purple-dot" />

              <div>
                <strong>{leaveTotal}</strong>
                <span>Total Allocated</span>
              </div>
            </div>

            <div className="leave-stat-box">
              <span className="leave-stat-dot orange-dot" />

              <div>
                <strong>{leaveUsed}</strong>
                <span>Used Leaves</span>
              </div>
            </div>

            <div className="leave-stat-box">
              <span className="leave-stat-dot green-dot" />

              <div>
                <strong>{leaveAvailable}</strong>
                <span>Available</span>
              </div>
            </div>

          </div>

          {/* CATEGORY BREAKDOWN */}

          <div className="leave-category-heading">
            <strong>Leave Breakdown</strong>
            <span>Used days</span>
          </div>

          <div className="leave-category-list">

            {leaveCategories.map((leave) => {
              const percentage =
                leave.total > 0
                  ? (leave.used / leave.total) * 100
                  : 0;

              return (
                <div
                  className="leave-category-item"
                  key={leave.name}
                >

                  <div className="leave-category-info">

                    <div className="leave-category-name">
                      <span
                        className={`category-dot ${leave.className}`}
                      />

                      {leave.name}
                    </div>

                    <strong>
                      {leave.used} {leave.used === 1 ? "day" : "days"}
                    </strong>

                  </div>

                  <div className="leave-progress">
                    <span
                      style={{
                        width: `${percentage}%`,
                        background: leave.color,
                      }}
                    />
                  </div>

                </div>
              );
            })}

          </div>

        </section>

      </div>

      <section className="applied-leaves-panel">
        <div className="applied-leaves-heading">
          <div>
            <h2>Applied Leave Requests</h2>
            <p>Request counts from your employee leave records.</p>
          </div>
          <span>All requests</span>
        </div>

        <div className="applied-leaves-content">
          <div className="applied-leave-cards">
            {appliedLeaveCards.map(card => {
              const Icon = card.icon;

              return (
                <div className="applied-leave-card" key={card.key}>
                  <div className={`applied-leave-icon ${card.color}`}>
                    <Icon size={16} />
                  </div>
                  <div>
                    <strong>{card.value}</strong>
                    <span>{card.title}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="applied-leaves-chart">
            <h3>Requests by status</h3>
            {applications.total > 0 ? (
              <ReactECharts
                option={appliedLeavesOption}
                notMerge={true}
                lazyUpdate={true}
                style={{ width: "100%", height: "170px" }}
              />
            ) : (
              <p className="applied-leaves-empty">No leave applications yet.</p>
            )}
          </div>
        </div>
      </section>

      {/* BOTTOM INFORMATION */}

      <div className="dashboard-bottom">

        <div className="bottom-info">
          <div className="bottom-info-icon">
            <Clock3 size={17} />
          </div>

          <div>
            <strong>Weekly work summary</strong>

            <p>
              You&apos;ve completed {Math.round(weeklyTargetPercentage)}% of
              your weekly working hour target.
            </p>
          </div>
        </div>

        <div className="bottom-info">
          <div className="bottom-info-icon green-icon">
            <CheckCircle2 size={17} />
          </div>

          <div>
            <strong>Leave balance status</strong>

            <p>
              You have {leaveAvailable} leave days available this year.
            </p>
          </div>
        </div>

      </div>

    </div>
  );
}
