
import { useEffect, useState } from "react";
import ReactECharts from "echarts-for-react";

import {
  Clock3,
  CalendarDays,
  CheckCircle2,
  Timer,
  BriefcaseBusiness,
  CalendarCheck,
} from "lucide-react";

import { API_BASE_URL, apiUrl, authenticatedFetch } from "../utils/api.js";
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

const createTimesheetOption = (hoursByPeriod, view, isDark) => {
  const maxHours = Math.max(
    ...hoursByPeriod.map(item => Number(item.hours) || 0),
    0
  );
  const interval = Math.max(2, Math.ceil(maxHours / 10) * 2);
  const maxAxisHours = Math.max(
    10,
    Math.ceil(maxHours / interval) * interval
  );

  return {
    backgroundColor: isDark ? "#202838" : "transparent",
    tooltip: {
      trigger: "axis",
      backgroundColor: isDark ? "#141a27" : "#20243A",
      borderColor: isDark ? "#354155" : "#20243A",
      borderWidth: 0,
      padding: 10,
      textStyle: {
        color: "#fff",
        fontSize: 12,
      },
      formatter: params => {
        const item = hoursByPeriod[params[0].dataIndex];
        const label = view === "day" ? item.date : item.year;
        return `${label}<br/>${params[0].value} working hours`;
      },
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
      data: hoursByPeriod.map(item =>
        view === "day" ? item.date.slice(-2) : String(item.year)
      ),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: {
        color: isDark ? "#b1bdce" : "#9298AA",
        fontSize: 10,
        margin: 13,
        interval: view === "day"
          ? Math.max(0, Math.ceil(hoursByPeriod.length / 10) - 1)
          : 0,
      },
    },

    yAxis: {
      type: "value",
      min: 0,
      max: maxAxisHours,
      interval,
      minInterval: 1,
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: {
        color: isDark ? "#a3afc0" : "#A0A5B5",
        fontSize: 10,
      },
      splitLine: {
        lineStyle: {
          color: isDark ? "#354155" : "#ECEEF4",
          type: "dashed",
        },
      },
    },

    series: [
      {
        type: "bar",
        data: hoursByPeriod.map(item => Number(item.hours) || 0),
        barWidth: view === "day" ? "52%" : "38%",
        showBackground: true,
        backgroundStyle: {
          color: isDark ? "#293346" : "#F2F1FC",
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
  };
};

const createLeaveApplicationsOption = (applications, view, isDark) => ({
  backgroundColor: isDark ? "#202838" : "transparent",
  tooltip: {
    trigger: "axis",
    backgroundColor: isDark ? "#141a27" : "#ffffff",
    borderColor: isDark ? "#354155" : "#e5e9f2",
    textStyle: { color: isDark ? "#f0f3f9" : "#30364f" },
    formatter: params => {
      const item = applications[params[0].dataIndex];
      const label = view === "day" ? item.date : item.year;
      return `${label}<br/>${params[0].value} request(s)`;
    },
  },
  grid: {
    left: 18,
    right: 12,
    top: 16,
    bottom: 20,
    containLabel: true,
  },
  xAxis: {
    type: "category",
    data: applications.map(item =>
      view === "day" ? item.date.slice(-2) : String(item.year)
    ),
    axisTick: { show: false },
    axisLine: { show: false },
    axisLabel: {
      color: isDark ? "#b1bdce" : "#9298AA",
      fontSize: 10,
      interval: view === "day" ? Math.max(0, Math.ceil(applications.length / 10) - 1) : 0,
    },
  },
  yAxis: {
    type: "value",
    minInterval: 1,
    axisTick: { show: false },
    axisLine: { show: false },
    axisLabel: { color: isDark ? "#a3afc0" : "#A0A5B5", fontSize: 9 },
    splitLine: {
      lineStyle: {
        color: isDark ? "#354155" : "#ECEEF4",
        type: "dashed",
      },
    },
  },
  series: [
    {
      type: "bar",
      data: applications.map(item => item.count),
      barWidth: view === "day" ? "52%" : "38%",
      itemStyle: {
        color: "#7568EA",
        borderRadius: [6, 6, 0, 0],
      },
    },
  ],
});

export default function Dashboard({ isDark = false }) {
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [leaveChartView, setLeaveChartView] = useState("day");
  const [timesheetChartView, setTimesheetChartView] = useState("day");

  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboard() {
      try {
        const token = localStorage.getItem("authToken");
        if (!token) {
          throw new Error("Please sign in again to load your dashboard.");
        }

        const response = await authenticatedFetch(apiUrl("/dashboard"), {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!response.headers.get("content-type")?.includes("application/json")) {
          throw new Error(
            `Dashboard API returned a non-JSON response (HTTP ${response.status}) from ${API_BASE_URL}. ` +
            "Check the Vercel function logs."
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
    byDay: [],
    byYear: [],
  };
  const leave = dashboardData?.leave || {
    totalAllocated: 0,
    used: 0,
    available: 0,
    categories: [],
  };
  const applications = leave.applications || {
    total: 0,
    byDay: [],
    byYear: [],
  };
  const totalHours = Number(timesheet.weeklyHours) || 0;
  const averageDailyHours = Number(timesheet.averageDailyHours) || 0;
  const weeklyDays = timesheet.days || [];
  const activeWorkDays = weeklyDays.filter(
    day => Number(day.hours) > 0
  ).length;
  const peakWorkDay = weeklyDays.reduce((peak, day) => (
    Number(day.hours) > Number(peak?.hours || 0) ? day : peak
  ), null);
  const maxDayHours = Math.max(
    1,
    ...weeklyDays.map(day => Number(day.hours) || 0)
  );
  const weeklyTarget = 40;
  const weeklyTargetProgress = Math.min(
    100,
    (totalHours / weeklyTarget) * 100
  );
  const weeklyTargetDelta = Number((totalHours - weeklyTarget).toFixed(1));
  const weeklyTargetInsight = weeklyTargetDelta === 0
    ? "Weekly target reached"
    : weeklyTargetDelta > 0
      ? `${weeklyTargetDelta.toFixed(1)} hrs above your weekly target`
      : `${Math.abs(weeklyTargetDelta).toFixed(1)} hrs to your weekly target`;
  const hoursByPeriod =
    timesheetChartView === "day"
      ? timesheet.byDay || []
      : timesheet.byYear || [];
  const displayedHours = hoursByPeriod.reduce(
    (total, item) => total + (Number(item.hours) || 0),
    0
  );
  const leaveUsed = Number(leave.used) || 0;
  const leaveAvailable = Number(leave.available) || 0;
  const leaveCategories = leave.categories || [];
  const leaveTotalAllocated = Number(leave.totalAllocated) ||
    leaveCategories.reduce(
      (total, category) => total + (Number(category.total) || 0),
      0
    );
  const leaveUsagePercentage = leaveTotalAllocated
    ? Math.min(100, (leaveUsed / leaveTotalAllocated) * 100)
    : 0;
  const applicationStatuses = [
    { name: "Pending", value: Number(applications.pending) || 0 },
    { name: "Approved", value: Number(applications.approved) || 0 },
    { name: "Rejected", value: Number(applications.rejected) || 0 },
    { name: "Cancelled", value: Number(applications.cancelled) || 0 },
  ];
  const applicationTimeline =
    leaveChartView === "day"
      ? applications.byDay || []
      : applications.byYear || [];
  const totalApplications = applicationTimeline.reduce(
    (total, item) => total + (Number(item.count) || 0),
    0
  );
  const applicationsOption = createLeaveApplicationsOption(
    applicationTimeline,
    leaveChartView,
    isDark
  );
  const timesheetOption = createTimesheetOption(
    hoursByPeriod,
    timesheetChartView,
    isDark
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
            Review your work patterns, leave balance, and request activity.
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
          <h2>Time &amp; Leave Analysis</h2>
          <p>
            Weekly effort, monthly trends, leave usage, and request outcomes.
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

              <p>
                {timesheetChartView === "day"
                  ? "Daily working hours this month"
                  : "Working hours across all years"}
              </p>
            </div>

            <div
              className="chart-period-toggle"
              role="group"
              aria-label="Timesheet chart period"
            >
              <button
                type="button"
                className={timesheetChartView === "day" ? "active" : ""}
                aria-pressed={timesheetChartView === "day"}
                onClick={() => setTimesheetChartView("day")}
              >
                Day-wise
              </button>
              <button
                type="button"
                className={timesheetChartView === "year" ? "active" : ""}
                aria-pressed={timesheetChartView === "year"}
                onClick={() => setTimesheetChartView("year")}
              >
                Year-wise
              </button>
            </div>
          </div>

          <div className="chart-highlight">
            <div>
              <div className="highlight-label">
                {timesheetChartView === "day"
                  ? "HOURS THIS MONTH"
                  : "HOURS ACROSS ALL YEARS"}
              </div>

              <div className="highlight-value">
                {displayedHours.toFixed(1)} <span>hrs</span>
              </div>
            </div>

            <span className="period-caption">
              {timesheetChartView === "day" ? "Current month" : "All records"}
            </span>
          </div>

          <div className="chart-container">
            {displayedHours > 0 ? (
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
            ) : (
              <div className="timesheet-chart-empty">
                <Clock3 size={25} />
                <span>
                  {timesheetChartView === "day"
                    ? "No hours logged this month."
                    : "No timesheet records found."}
                </span>
              </div>
            )}
          </div>

          <div className="workweek-analysis">
            <div className="analysis-subheading">
              <div>
                <h3>This week</h3>
                <span>{activeWorkDays} of 7 days logged</span>
              </div>
              <strong>{totalHours.toFixed(1)} / {weeklyTarget} hrs</strong>
            </div>

            <div
              className="weekly-target-track"
              role="progressbar"
              aria-label="Weekly work target"
              aria-valuemin={0}
              aria-valuemax={weeklyTarget}
              aria-valuenow={Math.min(totalHours, weeklyTarget)}
            >
              <span style={{ width: `${weeklyTargetProgress}%` }} />
            </div>

            <p className="weekly-target-insight">{weeklyTargetInsight}</p>

            <div className="weekday-analysis">
              {weeklyDays.map(day => {
                const hours = Number(day.hours) || 0;
                const barHeight = hours
                  ? Math.max(10, (hours / maxDayHours) * 100)
                  : 0;

                return (
                  <div
                    className="weekday-analysis-item"
                    key={day.date || day.day}
                    title={`${day.day}: ${hours.toFixed(1)} hours${day.date ? ` on ${day.date}` : ""}`}
                  >
                    <strong>{hours.toFixed(1)}h</strong>
                    <div className="weekday-analysis-track">
                      <span style={{ height: `${barHeight}%` }} />
                    </div>
                    <span>{day.day}</span>
                  </div>
                );
              })}
            </div>

            <div className="workweek-insights">
              <div>
                <span>Peak day</span>
                <strong>
                  {peakWorkDay && Number(peakWorkDay.hours) > 0
                    ? `${peakWorkDay.day} · ${Number(peakWorkDay.hours).toFixed(1)}h`
                    : "No hours yet"}
                </strong>
              </div>
              <div>
                <span>Daily average</span>
                <strong>{averageDailyHours.toFixed(1)} hrs</strong>
              </div>
            </div>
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

              <p>
                {leaveChartView === "day"
                  ? "Daily applications this month"
                  : "Applications across all years"}
              </p>
            </div>

            <div
              className="chart-period-toggle"
              role="group"
              aria-label="Leave chart period"
            >
              <button
                type="button"
                className={leaveChartView === "day" ? "active" : ""}
                aria-pressed={leaveChartView === "day"}
                onClick={() => setLeaveChartView("day")}
              >
                Day-wise
              </button>
              <button
                type="button"
                className={leaveChartView === "year" ? "active" : ""}
                aria-pressed={leaveChartView === "year"}
                onClick={() => setLeaveChartView("year")}
              >
                Year-wise
              </button>
            </div>
          </div>

          <div className="chart-highlight leave-requests-highlight">
            <div>
              <div className="highlight-label">
                {leaveChartView === "day"
                  ? "REQUESTS THIS MONTH"
                  : "REQUESTS ACROSS ALL YEARS"}
              </div>
              <div className="highlight-value">
                {totalApplications} <span>requests</span>
              </div>
            </div>
            <span className="period-caption">
              {leaveChartView === "day" ? "Current month" : "All records"}
            </span>
          </div>

          <div className="leave-analysis-summary">
            <div className="leave-analysis-total">
              <div className="leave-usage-heading">
                <span>Leave utilization</span>
                <strong>{Math.round(leaveUsagePercentage)}%</strong>
              </div>
              <div
                className="leave-usage-track"
                role="progressbar"
                aria-label="Leave balance used"
                aria-valuemin={0}
                aria-valuemax={Math.max(1, leaveTotalAllocated)}
                aria-valuenow={Math.min(leaveUsed, leaveTotalAllocated)}
              >
                <span style={{ width: `${leaveUsagePercentage}%` }} />
              </div>
              <p>
                {leaveUsed} of {leaveTotalAllocated} allocated days used ·{" "}
                {leaveAvailable} days remaining
              </p>
            </div>

            <div className="leave-category-analysis">
              {leaveCategories.map(category => {
                const total = Number(category.total) || 0;
                const used = Number(category.used) || 0;
                const available = Number(category.available) || 0;
                const utilization = total
                  ? Math.min(100, (used / total) * 100)
                  : 0;

                return (
                  <div className="leave-category-row" key={category.key}>
                    <div>
                      <strong>{category.name}</strong>
                      <span>{used} used · {available} available</span>
                    </div>
                    <div
                      className="leave-category-track"
                      role="progressbar"
                      aria-label={`${category.name} used`}
                      aria-valuemin={0}
                      aria-valuemax={Math.max(1, total)}
                      aria-valuenow={Math.min(used, total)}
                    >
                      <span style={{ width: `${utilization}%` }} />
                    </div>
                  </div>
                );
              })}
              {leaveCategories.length === 0 && (
                <p className="leave-analysis-empty">
                  Leave balance details are not available.
                </p>
              )}
            </div>
          </div>

          <div className="leave-request-status-analysis">
            <div className="analysis-subheading">
              <div>
                <h3>Request status</h3>
                <span>{Number(applications.total) || 0} requests in total</span>
              </div>
            </div>
            <div className="leave-status-counts">
              {applicationStatuses.map(status => (
                <div
                  className={`leave-status-count ${status.name.toLowerCase()}`}
                  key={status.name}
                >
                  <span>{status.name}</span>
                  <strong>{status.value}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="leave-application-chart">
            {totalApplications > 0 ? (
              <ReactECharts
                option={applicationsOption}
                notMerge={true}
                lazyUpdate={true}
                opts={{ renderer: "canvas" }}
                style={{
                  width: "100%",
                  height: "100%",
                }}
              />
            ) : (
              <div className="leave-applications-empty">
                <CalendarDays size={26} />
                <span>
                  {leaveChartView === "day"
                    ? "No leave applications this month."
                    : "No leave applications found."}
                </span>
              </div>
            )}
          </div>
        </section>

      </div>

    </div>
  );
}
