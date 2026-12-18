
import { useCallback, useEffect, useMemo, useState } from "react";
import WorkSyncChart from "../components/WorkSyncChart.jsx";
import {
  CalendarDays,
  Clock3,
  CalendarCheck,
  CheckCircle2,
  BriefcaseBusiness,
  BarChart3,
  LineChart,
  AreaChart,
  PieChart,
  Circle,
  GitMerge,
} from "lucide-react";
import { apiUrl, authenticatedFetch } from "../utils/api.js";
import "./Dashboard.css";

/* =========================================
   COMMON HELPERS
========================================= */

const num = (value) => {
  const result = Number(value);
  return Number.isFinite(result) ? result : 0;
};

const getPayload = (data) => {
  if (!data || typeof data !== "object") return {};

  let result = data;

  for (let i = 0; i < 5; i++) {
    if (!result || typeof result !== "object" || Array.isArray(result)) {
      break;
    }

    const nested =
      result.data ||
      result.employee ||
      result.user ||
      result.profile;

    if (!nested || typeof nested !== "object") break;

    result = nested;
  }

  return result || {};
};

/* =========================================
   STORED EMPLOYEE
========================================= */

const getStoredUser = () => {
  const keys = [
    "currentEmployee",
    "authUser",
    "currentUser",
    "user",
    "loggedInUser",
    "employee",
  ];

  for (const key of keys) {
    try {
      const value = localStorage.getItem(key);

      if (!value) continue;

      const profile = getPayload(JSON.parse(value));

      if (Object.keys(profile).length > 0) {
        return profile;
      }
    } catch (error) {
      console.warn(`Unable to read ${key}:`, error);
    }
  }

  return {};
};

/* =========================================
   GREETING
========================================= */

const getGreeting = () => {
  const hour = new Date().getHours();

  if (hour >= 5 && hour < 12) return "Good Morning";
  if (hour >= 12 && hour < 17) return "Good Afternoon";
  if (hour >= 17 && hour < 21) return "Good Evening";

  return "Good Night";
};

/* =========================================
   EMPLOYEE NAME
========================================= */

const getEmployeeName = (profile, dashboard) => {
  const user = profile || {};

  const firstName =
    user.firstName ||
    user.first_name ||
    user.firstname ||
    "";

  const lastName =
    user.lastName ||
    user.last_name ||
    user.lastname ||
    "";

  const fullName =
    user.fullName ||
    user.full_name ||
    user.employeeName ||
    user.employee_name ||
    user.displayName ||
    user.display_name ||
    user.name ||
    user.employeeFullName ||
    user.employee_full_name ||
    [firstName, lastName].filter(Boolean).join(" ");

  const dashboardEmployee =
    dashboard?.employee ||
    dashboard?.user ||
    {};

  const possibleNames = [
    fullName,
    user.username,
    user.userName,
    user.email,
    dashboardEmployee.fullName,
    dashboardEmployee.full_name,
    dashboardEmployee.employeeName,
    dashboardEmployee.employee_name,
    dashboardEmployee.name,
    dashboard?.employeeName,
    dashboard?.employee_name,
    dashboard?.userName,
  ];

  const name = possibleNames.find(
    (value) =>
      typeof value === "string" &&
      value.trim().length > 0
  );

  return name?.trim() || "Employee";
};

/* =========================================
   DATE HELPERS
========================================= */

const getRecordDate = (record) => {
  const value =
    record?.date ||
    record?.workDate ||
    record?.work_date ||
    record?.leaveDate ||
    record?.leave_date ||
    record?.appliedDate ||
    record?.applied_date ||
    record?.createdDate ||
    record?.created_date ||
    record?.requestDate ||
    record?.request_date;

  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
};

const getRows = (records) =>
  Array.isArray(records)
    ? records
        .map((record) => ({
          ...record,
          normalizedDate: getRecordDate(record),
        }))
        .filter((record) => record.normalizedDate)
    : [];

const getTimesheetCount = (row) => {
  if (row.filledCount !== undefined) {
    return num(row.filledCount);
  }

  if (row.count !== undefined) {
    return num(row.count);
  }

  return num(row.hours) > 0 ? 1 : 0;
};

const getLeaveCount = (row) => {
  if (row.count !== undefined) return num(row.count);
  if (row.applications !== undefined) return num(row.applications);
  if (row.total !== undefined) return num(row.total);

  return 1;
};

const getLeaveDays = (row) =>
  num(
    row.days ??
      row.leaveDays ??
      row.leave_days ??
      row.totalDays ??
      row.total_days ??
      row.duration
  );

/* =========================================
   CHART TYPES
========================================= */

const CHART_TYPES = [
  { value: "bar", label: "Bar", Icon: BarChart3 },
  { value: "line", label: "Line", Icon: LineChart },
  { value: "area", label: "Area", Icon: AreaChart },
  { value: "pie", label: "Pie", Icon: PieChart },
  { value: "donut", label: "Doughnut", Icon: Circle },
  { value: "combo", label: "Combo", Icon: GitMerge },
];

/* =========================================
   CHART OPTIONS
========================================= */

const createChartOption = ({
  type,
  labels,
  values,
  secondaryValues = [],
  name,
  secondaryName = "",
  color = "#315da8",
  secondaryColor = "#ed9746",
  isDark = false,
}) => {
  const textColor = isDark ? "#dce8f8" : "#52647c";
  const titleColor = isDark ? "#f5f8ff" : "#24364d";
  const gridColor = isDark ? "#2b3d56" : "#e9eef5";

  const palette = [
    color,
    secondaryColor,
    "#8765c5",
    "#20a779",
    "#e8b04b",
    "#e17c85",
    "#36a6bd",
    "#7185db",
  ];

  const isPie = type === "pie" || type === "donut";

  const base = {
    backgroundColor: "transparent",
    animation: true,
    animationDuration: 500,
    color: palette,

    tooltip: {
      trigger: isPie ? "item" : "axis",
      confine: true,
      backgroundColor: isDark ? "#14243a" : "#ffffff",
      borderColor: isDark ? "#344760" : "#e2e8f0",
      textStyle: {
        color: titleColor,
        fontSize: 11,
      },
    },
  };

  if (isPie) {
    const pieData = labels
      .map((label, index) => ({
        name: label,
        value: num(values[index]),
      }))
      .filter((item) => item.value > 0);

    return {
      ...base,

      legend: {
        type: "scroll",
        bottom: 2,
        left: "center",
        itemWidth: 9,
        itemHeight: 9,
        textStyle: {
          color: textColor,
          fontSize: 10,
        },
      },

      series: [
        {
          name,
          type: "pie",
          radius: type === "donut" ? ["43%", "69%"] : "65%",
          center: ["50%", "44%"],
          avoidLabelOverlap: true,

          itemStyle: {
            borderRadius: 5,
            borderColor: isDark ? "#14243a" : "#ffffff",
            borderWidth: 2,
          },

          label: {
            show: pieData.length <= 7,
            color: titleColor,
            fontSize: 10,
            formatter: "{b}: {c}",
          },

          emphasis: {
            scale: true,
            scaleSize: 7,
          },

          data: pieData,
        },
      ],
    };
  }

  const axis = {
    type: "value",
    min: 0,
    minInterval: 1,

    axisLabel: {
      color: textColor,
      fontSize: 9,
    },

    axisLine: {
      show: false,
    },

    axisTick: {
      show: false,
    },

    splitLine: {
      lineStyle: {
        color: gridColor,
        type: "dashed",
      },
    },
  };

  const option = {
    ...base,

    grid: {
      left: 12,
      right: 15,
      top: type === "combo" ? 38 : 20,
      bottom: 28,
      containLabel: true,
    },

    xAxis: {
      type: "category",
      data: labels,

      axisTick: {
        show: false,
      },

      axisLine: {
        lineStyle: {
          color: gridColor,
        },
      },

      axisLabel: {
        color: textColor,
        fontSize: 9,
        interval: labels.length > 18 ? "auto" : 0,
      },
    },

    yAxis: [axis],
    series: [],
  };

  if (type === "combo") {
    option.legend = {
      top: 0,
      right: 5,
      itemWidth: 9,
      itemHeight: 9,

      textStyle: {
        color: textColor,
        fontSize: 10,
      },
    };

    option.yAxis = [
      axis,
      {
        ...axis,
        splitLine: {
          show: false,
        },
      },
    ];

    option.series = [
      {
        name,
        type: "bar",
        data: values,
        yAxisIndex: 0,
        barMaxWidth: 19,

        itemStyle: {
          color,
          borderRadius: [5, 5, 0, 0],
        },
      },

      {
        name: secondaryName,
        type: "line",
        data: secondaryValues,
        yAxisIndex: 1,
        smooth: true,
        symbol: "circle",
        symbolSize: 5,

        lineStyle: {
          width: 2.5,
          color: secondaryColor,
        },

        itemStyle: {
          color: secondaryColor,
        },
      },
    ];
  } else if (type === "bar") {
    option.series = [
      {
        name,
        type: "bar",
        data: values,
        barMaxWidth: 22,

        itemStyle: {
          color,
          borderRadius: [5, 5, 0, 0],
        },
      },
    ];
  } else {
    option.series = [
      {
        name,
        type: "line",
        data: values,
        smooth: true,
        symbol: "circle",
        symbolSize: 5,
        showSymbol: labels.length < 20,

        lineStyle: {
          width: 2.5,
          color,
        },

        itemStyle: {
          color,
        },

        ...(type === "area"
          ? {
              areaStyle: {
                opacity: 0.2,
                color,
              },
            }
          : {}),
      },
    ];
  }

  return option;
};

/* =========================================
   CHART TYPE SELECTOR
========================================= */

function ChartTypeSelector({ value, onChange, label }) {
  return (
    <div
      className="chart-type-switcher"
      role="group"
      aria-label={`${label} chart type`}
    >
      {CHART_TYPES.map(({ value: type, label: typeLabel, Icon }) => (
        <button
          key={type}
          type="button"
          className={`chart-type-button ${
            value === type ? "active" : ""
          }`}
          onClick={() => onChange(type)}
          title={`${typeLabel} chart`}
          aria-label={`${typeLabel} chart`}
          aria-pressed={value === type}
        >
          <Icon size={15} />
        </button>
      ))}
    </div>
  );
}

/* =========================================
   CHART PANEL
========================================= */

function ChartPanel({
  title,
  subtitle,
  icon: Icon,
  iconClass,
  chartType,
  setChartType,
  option,
  loading,
  hasData,
  emptyTitle,
  periodLabel,
  chartId,
}) {
  return (
    <article className="dashboard-panel chart-panel">
      <div className="panel-header">
        <div className={`panel-heading-icon ${iconClass}`}>
          <Icon size={17} />
        </div>

        <div className="panel-heading-text">
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>

        <ChartTypeSelector
          value={chartType}
          onChange={setChartType}
          label={title}
        />
      </div>

      <div className="dashboard-chart-container">
        {loading ? (
          <div className="chart-message">
            Loading chart...
          </div>
        ) : hasData ? (
          <WorkSyncChart
            key={`${chartId}-${chartType}`}
            option={option}
            notMerge
            lazyUpdate={false}
            autoResize
            opts={{ renderer: "canvas" }}
            style={{
              width: "100%",
              height: "100%",
            }}
          />
        ) : (
          <div className="chart-message">
            <Icon size={26} />
            <strong>{emptyTitle}</strong>
            <span>
              No data available for {periodLabel}.
            </span>
          </div>
        )}
      </div>
    </article>
  );
}

/* =========================================
   MAIN DASHBOARD
========================================= */

export default function Dashboard({ isDark = false }) {
  const [dashboardData, setDashboardData] = useState(null);
  const [profile, setProfile] = useState(getStoredUser);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [period, setPeriod] = useState("month");

  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();

    return `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;
  });

  const [selectedYear, setSelectedYear] = useState(
    String(new Date().getFullYear())
  );

  const [timesheetType, setTimesheetType] = useState("bar");
  const [leaveType, setLeaveType] = useState("combo");
  const [activityType, setActivityType] = useState("donut");
  const [balanceType, setBalanceType] = useState("donut");

  /* =========================================
     LOAD DASHBOARD
  ========================================= */

  const loadDashboard = useCallback(async (signal) => {
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("authToken");

      if (!token) {
        throw new Error(
          "Session expired. Please sign in again."
        );
      }

      setProfile(getStoredUser());

      const options = {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        ...(signal ? { signal } : {}),
      };

      const [dashboardResponse, profileResponse] =
        await Promise.all([
          authenticatedFetch(apiUrl("/dashboard"), options),
          authenticatedFetch(apiUrl("/me"), options).catch(
            () => null
          ),
        ]);

      if (signal?.aborted) return;

      const contentType =
        dashboardResponse.headers.get("content-type") || "";

      if (!contentType.includes("application/json")) {
        throw new Error(
          `Invalid dashboard response (${dashboardResponse.status}).`
        );
      }

      const result = await dashboardResponse.json();

      if (!dashboardResponse.ok) {
        throw new Error(
          result.message ||
            "Unable to load dashboard information."
        );
      }

      setDashboardData(getPayload(result));

      if (profileResponse?.ok) {
        const profileContentType =
          profileResponse.headers.get("content-type") || "";

        if (profileContentType.includes("application/json")) {
          const profileResult = await profileResponse.json();

          if (signal?.aborted) return;

          const userProfile = getPayload(profileResult);

          setProfile((previous) => ({
            ...previous,
            ...userProfile,
          }));

          try {
            localStorage.setItem(
              "authUser",
              JSON.stringify(userProfile)
            );
          } catch {
            // Ignore storage errors.
          }
        }
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        setError(
          err.message || "Unable to load dashboard."
        );
      }
    } finally {
      if (!signal || !signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    loadDashboard(controller.signal);

    return () => controller.abort();
  }, [loadDashboard]);

  /* =========================================
     EMPLOYEE DETAILS
  ========================================= */

  const employeeName = getEmployeeName(
    profile,
    dashboardData
  );

  const greeting = getGreeting();

  /* =========================================
     API DATA
  ========================================= */

  const timesheet = dashboardData?.timesheet || {};
  const leave = dashboardData?.leave || {};
  const applications = leave.applications || {};

  const timesheetRows = useMemo(
    () => getRows(timesheet.byDay || timesheet.days),
    [timesheet.byDay, timesheet.days]
  );

  const leaveRows = useMemo(
    () => getRows(applications.byDay),
    [applications.byDay]
  );

  /* =========================================
     PERIOD FILTER
  ========================================= */

  const matchesPeriod = useCallback(
    (date) => {
      if (period === "all") return true;

      if (period === "month") {
        return date.startsWith(selectedMonth);
      }

      return date.startsWith(selectedYear);
    },
    [period, selectedMonth, selectedYear]
  );

  const filteredTimesheet = useMemo(
    () =>
      timesheetRows.filter((row) =>
        matchesPeriod(row.normalizedDate)
      ),
    [timesheetRows, matchesPeriod]
  );

  const filteredLeaves = useMemo(
    () =>
      leaveRows.filter((row) =>
        matchesPeriod(row.normalizedDate)
      ),
    [leaveRows, matchesPeriod]
  );

  /* =========================================
     PERIOD LABEL
  ========================================= */

  const periodLabel =
    period === "month"
      ? new Date(
          `${selectedMonth}-01T00:00:00`
        ).toLocaleDateString("en-IN", {
          month: "long",
          year: "numeric",
        })
      : period === "year"
        ? selectedYear
        : "All time";

  /* =========================================
     SUMMARY CALCULATIONS
  ========================================= */

  const timesheetFilled = filteredTimesheet.reduce(
    (sum, row) => sum + getTimesheetCount(row),
    0
  );

  const hoursLogged = filteredTimesheet.reduce(
    (sum, row) => sum + num(row.hours),
    0
  );

  const leaveApplied = filteredLeaves.reduce(
    (sum, row) => sum + getLeaveCount(row),
    0
  );

  const availableLeaves = num(leave.available);
  const usedLeaves = num(leave.used);

  const totalLeaves = num(
    leave.totalAllocated ??
      leave.total_allocated ??
      availableLeaves + usedLeaves
  );

  /* =========================================
     CHART DATA
  ========================================= */

  const chartData = useMemo(() => {
    const buckets = new Map();

    const getBucket = (date) => {
      const key =
        period === "month"
          ? date.slice(8, 10)
          : period === "year"
            ? date.slice(5, 7)
            : date.slice(0, 4);

      if (!buckets.has(key)) {
        buckets.set(key, {
          timesheets: 0,
          hours: 0,
          leaveRequests: 0,
          leaveDays: 0,
        });
      }

      return buckets.get(key);
    };

    filteredTimesheet.forEach((row) => {
      const bucket = getBucket(row.normalizedDate);

      bucket.timesheets += getTimesheetCount(row);
      bucket.hours += num(row.hours);
    });

    filteredLeaves.forEach((row) => {
      const bucket = getBucket(row.normalizedDate);

      bucket.leaveRequests += getLeaveCount(row);
      bucket.leaveDays += getLeaveDays(row);
    });

    let keys = [...buckets.keys()].sort();

    if (period === "month") {
      const [year, month] = selectedMonth
        .split("-")
        .map(Number);

      keys = Array.from(
        { length: new Date(year, month, 0).getDate() },
        (_, index) => String(index + 1).padStart(2, "0")
      );
    } else if (period === "year") {
      keys = Array.from(
        { length: 12 },
        (_, index) => String(index + 1).padStart(2, "0")
      );
    }

    const labels = keys.map((key) =>
      period === "year"
        ? new Date(
            2000,
            Number(key) - 1,
            1
          ).toLocaleDateString("en-IN", {
            month: "short",
          })
        : key
    );

    return {
      labels,

      timesheets: keys.map(
        (key) => buckets.get(key)?.timesheets || 0
      ),

      hours: keys.map((key) =>
        Number((buckets.get(key)?.hours || 0).toFixed(1))
      ),

      leaveRequests: keys.map(
        (key) => buckets.get(key)?.leaveRequests || 0
      ),

      leaveDays: keys.map((key) =>
        Number((buckets.get(key)?.leaveDays || 0).toFixed(1))
      ),
    };
  }, [
    filteredTimesheet,
    filteredLeaves,
    period,
    selectedMonth,
  ]);

  /* =========================================
     CHART DATA CHECKS
  ========================================= */

  const isTimesheetData = filteredTimesheet.length > 0;
  const isLeaveData = filteredLeaves.length > 0;

  const isActivityData =
    timesheetFilled > 0 || leaveApplied > 0;

  const isBalanceData =
    totalLeaves > 0 ||
    availableLeaves > 0 ||
    usedLeaves > 0;

  /* =========================================
     AVAILABLE YEARS
  ========================================= */

  const years = Array.from(
    new Set([
      String(new Date().getFullYear()),

      ...timesheetRows.map((row) =>
        row.normalizedDate.slice(0, 4)
      ),

      ...leaveRows.map((row) =>
        row.normalizedDate.slice(0, 4)
      ),
    ])
  ).sort((a, b) => Number(b) - Number(a));

  /* =========================================
     CHART OPTIONS
  ========================================= */

  const timesheetOption = useMemo(
    () =>
      createChartOption({
        type: timesheetType,
        labels: chartData.labels,
        values: chartData.timesheets,
        secondaryValues: chartData.hours,
        name: "Timesheets",
        secondaryName: "Working Hours",
        color: "#315da8",
        secondaryColor: "#ed9746",
        isDark,
      }),
    [timesheetType, chartData, isDark]
  );

  const leaveOption = useMemo(
    () =>
      createChartOption({
        type: leaveType,
        labels: chartData.labels,
        values: chartData.leaveRequests,
        secondaryValues: chartData.leaveDays,
        name: "Leave Applications",
        secondaryName: "Leave Days",
        color: "#20a779",
        secondaryColor: "#ed9746",
        isDark,
      }),
    [leaveType, chartData, isDark]
  );

  const activityOption = useMemo(
    () =>
      createChartOption({
        type: activityType,
        labels: ["Timesheets", "Leave Applications"],
        values: [timesheetFilled, leaveApplied],
        name: "Employee Activity",
        color: "#315da8",
        secondaryColor: "#ed9746",
        isDark,
      }),
    [activityType, timesheetFilled, leaveApplied, isDark]
  );

  const balanceOption = useMemo(
    () =>
      createChartOption({
        type: balanceType,
        labels: ["Leaves Used", "Leaves Remaining"],
        values: [usedLeaves, availableLeaves],
        name: "Leave Balance",
        color: "#ed9746",
        secondaryColor: "#20a779",
        isDark,
      }),
    [balanceType, usedLeaves, availableLeaves, isDark]
  );

  /* =========================================
     RENDER
  ========================================= */

  return (
    <main
      className={`dashboard-page ${
        isDark ? "dark-mode" : ""
      }`}
    >
      {/* EMPLOYEE WELCOME HEADER */}

      <header className="dashboard-header">
        <div className="dashboard-welcome">
          <div className="welcome-icon">
            <BriefcaseBusiness size={23} />
          </div>

          <div className="welcome-content">
            
            <h1>
              {greeting}, <span>{employeeName}</span>
            </h1>

            <p>
              Here's your personal work activity and leave overview.
            </p>
          </div>
        </div>
      </header>

      {/* ERROR */}

      {error && (
        <div className="dashboard-error" role="alert">
          {error}
        </div>
      )}

      {/* FILTERS */}

      <section className="dashboard-filter">
        <div className="filter-controls">
          <div className="filter-period-group">
            {[
              ["month", "Monthly"],
              ["year", "Yearly"],
              ["all", "All Time"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={period === value ? "active" : ""}
                onClick={() => setPeriod(value)}
                aria-pressed={period === value}
              >
                {label}
              </button>
            ))}
          </div>

          {period === "month" && (
            <input
              className="dashboard-filter-input"
              type="month"
              value={selectedMonth}
              onChange={(event) =>
                setSelectedMonth(event.target.value)
              }
              aria-label="Select month"
            />
          )}

          {period === "year" && (
            <select
              className="dashboard-filter-input"
              value={selectedYear}
              onChange={(event) =>
                setSelectedYear(event.target.value)
              }
              aria-label="Select year"
            >
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          )}

          <span className="filter-current-period">
            {periodLabel}
          </span>
        </div>
      </section>

      {/* SUMMARY CARDS - ICON LEFT, COUNT RIGHT */}

      <section className="dashboard-summary-grid">

        <article className="dashboard-stat-card blue-stat">
          <div className="stat-icon">
            <Clock3 size={23} />
          </div>

          <div className="stat-content">
            <span className="stat-period">{periodLabel}</span>
            <div className="stat-value">{timesheetFilled}</div>
            <h3>Timesheets Submitted</h3>
          </div>
        </article>

        <article className="dashboard-stat-card orange-stat">
          <div className="stat-icon">
            <CalendarCheck size={23} />
          </div>

          <div className="stat-content">
            <span className="stat-period">{periodLabel}</span>
            <div className="stat-value">{leaveApplied}</div>
            <h3>Leave Applications</h3>
          </div>
        </article>

        <article className="dashboard-stat-card green-stat">
          <div className="stat-icon">
            <CheckCircle2 size={23} />
          </div>

          <div className="stat-content">
            <span className="stat-period">Current Balance</span>
            <div className="stat-value">
              {availableLeaves}<small> days</small>
            </div>
            <h3>Leaves Remaining</h3>
          </div>
        </article>

        <article className="dashboard-stat-card purple-stat">
          <div className="stat-icon">
            <BriefcaseBusiness size={23} />
          </div>

          <div className="stat-content">
            <span className="stat-period">{periodLabel}</span>
            <div className="stat-value">
              {hoursLogged.toFixed(1)}<small> hrs</small>
            </div>
            <h3>Working Hours</h3>
          </div>
        </article>

      </section>

      {/* LOADING */}

      {loading && (
        <div className="dashboard-loading">
          Loading your dashboard...
        </div>
      )}

      {/* CHARTS */}

      <section className="dashboard-charts-grid">

        <ChartPanel
          chartId="timesheet-chart"
          title="Timesheets & Working Hours"
          subtitle="Submitted timesheets and hours logged"
          icon={Clock3}
          iconClass="blue-icon"
          chartType={timesheetType}
          setChartType={setTimesheetType}
          option={timesheetOption}
          loading={loading}
          hasData={isTimesheetData}
          emptyTitle="No timesheet records"
          periodLabel={periodLabel}
        />

        <ChartPanel
          chartId="leave-chart"
          title="Leave Applications & Days"
          subtitle="Leave requests and applied leave days"
          icon={CalendarCheck}
          iconClass="orange-icon"
          chartType={leaveType}
          setChartType={setLeaveType}
          option={leaveOption}
          loading={loading}
          hasData={isLeaveData}
          emptyTitle="No leave applications"
          periodLabel={periodLabel}
        />

        <ChartPanel
          chartId="activity-chart"
          title="Work Activity Distribution"
          subtitle="Timesheet submissions compared with leave requests"
          icon={BarChart3}
          iconClass="blue-icon"
          chartType={activityType}
          setChartType={setActivityType}
          option={activityOption}
          loading={loading}
          hasData={isActivityData}
          emptyTitle="No activity to display"
          periodLabel={periodLabel}
        />

        <ChartPanel
          chartId="balance-chart"
          title="Leave Balance"
          subtitle={`Total allocated leaves: ${totalLeaves}`}
          icon={CalendarDays}
          iconClass="orange-icon"
          chartType={balanceType}
          setChartType={setBalanceType}
          option={balanceOption}
          loading={loading}
          hasData={isBalanceData}
          emptyTitle="No leave balance available"
          periodLabel={periodLabel}
        />

      </section>
    </main>
  );
}
