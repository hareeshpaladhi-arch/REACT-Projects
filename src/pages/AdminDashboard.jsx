import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts/core";
import { BarChart, HeatmapChart, LineChart, PieChart, ScatterChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import {
  CalendarDays,
  Clock3,
  Download,
  FileCheck2,
  LayoutDashboard,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  Users,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import AdminWorkSyncChart from "../components/AdminWorkSyncChart.jsx";
import { API_BASE_URL, apiUrl, authenticatedFetch } from "../utils/api.js";
import "./AdminDashboard.css";

// Register every chart type used below (ECharts is tree-shaken).
echarts.use([
  BarChart,
  HeatmapChart,
  LineChart,
  PieChart,
  ScatterChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer,
]);

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

const EMPTY_DASHBOARD = { timesheets: [], dailyTimesheets: [], leaves: [] };

/** One card = one chart topic with at most two views. */
const CARDS = [
  {
    id: "activity",
    category: "Timesheet",
    title: "Timesheet activity",
    description: "Who logged timesheets and how much.",
    variants: [
      { id: "heatmap", label: "Heatmap" },
      { id: "combo", label: "Entries + Hours" },
    ],
  },
  {
    id: "employeeStatus",
    category: "Timesheet",
    title: "Employee breakdown",
    description: "Per-employee approval status or hours logged.",
    variants: [
      { id: "status", label: "By status" },
      { id: "hours", label: "Hours" },
    ],
  },
  {
    id: "daily",
    category: "Timesheet",
    title: "Daily activity",
    description: "Entries per day, or the weekday pattern.",
    variants: [
      { id: "combo", label: "Daily + Total" },
      { id: "weekday", label: "Weekday" },
    ],
  },
  {
    id: "statusMix",
    category: "Timesheet",
    title: "Status mix",
    description: "Split of entries by approval status.",
    variants: [
      { id: "donut", label: "Donut" },
      { id: "trend", label: "Over time" },
    ],
  },
  {
    id: "workload",
    category: "Timesheet",
    title: "Workload",
    description: "How hours are spread across employees.",
    variants: [
      { id: "spread", label: "Hours spread" },
      { id: "scatter", label: "Hours vs Entries" },
    ],
  },
  {
    id: "perEntry",
    category: "Timesheet",
    title: "Hours per entry",
    description: "Average hours per timesheet entry, per employee.",
    variants: [{ id: "bar", label: "Bars" }],
  },
  {
    id: "leaveType",
    category: "Leave",
    title: "Leave by type",
    description: "Requests per leave type and status.",
    variants: [
      { id: "stacked", label: "Stacked" },
      { id: "approval", label: "Approval %" },
    ],
  },
  {
    id: "leaveStatus",
    category: "Leave",
    title: "Leave status",
    description: "Approved, pending, rejected and cancelled.",
    variants: [
      { id: "donut", label: "Donut" },
      { id: "mix", label: "Mix % by type" },
    ],
  },
  {
    id: "leaveShare",
    category: "Leave",
    title: "Leave type share",
    description: "Which leave types are requested most.",
    variants: [
      { id: "donut", label: "Donut" },
      { id: "columns", label: "Columns" },
    ],
  },
  {
    id: "leavePending",
    category: "Leave",
    title: "Pending approvals",
    description: "Leave requests waiting for a decision.",
    variants: [{ id: "bar", label: "Bars" }],
  },
];

const DEFAULT_VARIANTS = Object.fromEntries(CARDS.map(card => [card.id, card.variants[0].id]));

const SORT_OPTIONS = [
  { id: "hours", label: "Most hours" },
  { id: "entries", label: "Most entries" },
  { id: "name", label: "Name (A–Z)" },
];

// Charts show the top N employees so they stay readable; tables show everyone.
const CHART_EMPLOYEE_LIMIT = 10;

const RANGE_PRESETS = [
  { id: "current-month", label: "This month" },
  { id: "last-7", label: "Last 7 days" },
  { id: "last-30", label: "Last 30 days" },
  { id: "last-month", label: "Last month" },
  { id: "custom", label: "Custom" },
];

const TIMESHEET_STATUSES = [
  { key: "draft", label: "Draft", color: "#929bad" },
  { key: "pending", label: "Pending", color: "#efa34f" },
  { key: "submitted", label: "Submitted", color: "#5b8def" },
  { key: "approved", label: "Approved", color: "#20b58f" },
  { key: "rejected", label: "Rejected", color: "#e66f79" },
  { key: "other", label: "Other", color: "#b6aef3" },
];

const LEAVE_STATUSES = [
  { key: "approved", label: "Approved", color: "#20b58f" },
  { key: "pending", label: "Pending", color: "#efa34f" },
  { key: "rejected", label: "Rejected", color: "#e66f79" },
  { key: "cancelled", label: "Cancelled", color: "#929bad" },
];

const VIEW_OPTIONS = [
  { id: "charts", label: "Charts" },
  { id: "employees", label: "Employees" },
  { id: "leaves", label: "Leaves" },
];
const VIEW_IDS = VIEW_OPTIONS.map(v => v.id);
const STATUS_FILTER_IDS = ["all", ...TIMESHEET_STATUSES.map(s => s.key)];
const AUTO_REFRESH_OPTIONS = [
  { id: 0, label: "Off" },
  { id: 60, label: "1 min" },
  { id: 300, label: "5 min" },
];

const EMPLOYEE_COLUMNS = [
  { key: "name", label: "Employee", align: "left" },
  { key: "entries", label: "Entries" },
  { key: "hours", label: "Hours" },
  { key: "perEntry", label: "Hrs / entry" },
  { key: "activeDays", label: "Active days" },
  { key: "pending", label: "Awaiting approval" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "draft", label: "Draft" },
];

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const num = value => Number(value) || 0;

function formatNumber(value) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(num(value));
}

function toLocalISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getPresetRange(presetId) {
  const today = new Date();
  const daysBack = days => {
    const start = new Date(today);
    start.setDate(today.getDate() - days);
    return { startDate: toLocalISODate(start), endDate: toLocalISODate(today) };
  };
  switch (presetId) {
    case "last-7":
      return daysBack(6);
    case "last-30":
      return daysBack(29);
    case "last-month": {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return { startDate: toLocalISODate(start), endDate: toLocalISODate(end) };
    }
    case "current-month":
    default: {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { startDate: toLocalISODate(start), endDate: toLocalISODate(today) };
    }
  }
}

function getDatesInRange(startDate, endDate) {
  if (!startDate || !endDate || startDate > endDate) return [];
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
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, c => entities[c]);
}

function employeeLabel(employee) {
  return employee?.employeeName || employee?.employeeId || "Unknown";
}

function downloadCsv(filename, rows) {
  const escape = cell => {
    const text = String(cell ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = rows.map(row => row.map(escape).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** useState that persists to localStorage (safe against blocked storage). */
function usePersistentState(key, initialValue, allowedValues) {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored === null) return initialValue;
      const parsed = JSON.parse(stored);
      if (allowedValues && !allowedValues.includes(parsed)) return initialValue;
      return parsed;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage unavailable */
    }
  }, [key, value]);

  return [value, setValue];
}

function useMediaQuery(query) {
  const read = () =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(query).matches
      : false;
  const [matches, setMatches] = useState(read);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia(query);
    const onChange = event => setMatches(event.matches);
    setMatches(media.matches);
    if (media.addEventListener) media.addEventListener("change", onChange);
    else media.addListener(onChange);
    return () => {
      if (media.removeEventListener) media.removeEventListener("change", onChange);
      else media.removeListener(onChange);
    };
  }, [query]);

  return matches;
}

/* ------------------------------------------------------------------ */
/* Small UI pieces                                                     */
/* ------------------------------------------------------------------ */

/** Shows the real error instead of a blank card if a chart option is invalid. */
class ChartBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidUpdate(previousProps) {
    if (this.state.error && previousProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="admin-dashboard-empty" role="alert">
          <strong>This chart could not be drawn</strong>
          <span>{String(this.state.error?.message || this.state.error)}</span>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Mounts its chart only once the card has scrolled near the viewport. */
function LazyChart({ children }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible) return undefined;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div ref={ref} className="admin-dashboard-chart">
      {visible ? children : null}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="admin-dashboard-loading" aria-busy="true" aria-label="Loading dashboard">
      <div className="admin-dashboard-skeleton-kpis">
        {[1, 2, 3, 4].map(item => (
          <div className="admin-dashboard-skeleton admin-dashboard-skeleton-kpi" key={item} />
        ))}
      </div>
      <div className="admin-dashboard-skeleton-charts">
        {[1, 2].map(item => (
          <div className="admin-dashboard-skeleton admin-dashboard-skeleton-chart" key={item} />
        ))}
      </div>
      <span className="admin-dashboard-loading-label">Preparing your dashboard…</span>
    </div>
  );
}

function ChartTypeSwitch({ label, options, value, onChange }) {
  return (
    <div className="admin-dashboard-segmented" role="group" aria-label={label}>
      {options.map(option => (
        <button
          key={option.id}
          type="button"
          className={value === option.id ? "active" : ""}
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ChartCard({
  card, variant, onVariantChange, option, hasData, emptyText,
  expanded, onToggleExpand, onExport, isDark, narrow,
}) {
  const isLeave = card.category === "Leave";
  const Icon = isLeave ? CalendarDays : card.id === "statusMix" ? FileCheck2 : Clock3;

  return (
    <article className={`admin-dashboard-card${expanded ? " is-expanded" : ""}`}>
      <div className="admin-dashboard-card-heading">
        <div className={`admin-dashboard-icon${isLeave ? " leave" : ""}`}>
          <Icon size={18} />
        </div>
        <div className="admin-dashboard-card-title">
          <h2>
            <span>{card.title}</span>
            <span className={`admin-dashboard-card-tag${isLeave ? " leave" : ""}`}>{card.category}</span>
          </h2>
          <p>{card.description}</p>
        </div>
        <div className="admin-dashboard-card-actions">
          <button
            type="button"
            className="admin-dashboard-icon-button"
            onClick={onExport}
            disabled={!hasData}
            title="Export CSV"
            aria-label="Export data as CSV"
          >
            <Download size={15} />
          </button>
          <button
            type="button"
            className="admin-dashboard-icon-button"
            onClick={onToggleExpand}
            title={expanded ? "Collapse chart" : "Expand chart"}
            aria-label={expanded ? "Collapse chart" : "Expand chart"}
          >
            {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>

      <div className="admin-dashboard-card-controls">
        {card.variants.length > 1 && (
          <ChartTypeSwitch
            label={`${card.title} chart type`}
            options={card.variants}
            value={variant}
            onChange={onVariantChange}
          />
        )}
        <span className="admin-dashboard-card-period">{isLeave ? "All time" : "Selected period"}</span>
      </div>

      {hasData ? (
        <LazyChart>
          <ChartBoundary resetKey={variant}>
            <AdminWorkSyncChart
              key={`${card.id}-${variant}-${expanded}-${isDark}-${narrow}`}
              option={option}
              notMerge
              style={{ width: "100%", height: "100%" }}
            />
          </ChartBoundary>
        </LazyChart>
      ) : (
        <div className="admin-dashboard-empty">
          {isLeave ? <CalendarDays size={25} /> : <LayoutDashboard size={25} />}
          <strong>No data</strong>
          <span>{emptyText}</span>
        </div>
      )}
    </article>
  );
}

function Field({ label, className = "", children }) {
  return (
    <label className={`admin-dashboard-field ${className}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function EmployeeTable({ rows, total, sort, onSort, onExport }) {
  return (
    <section className="admin-dashboard-panel" aria-label="Employee timesheets">
      <div className="admin-dashboard-panel-head">
        <div>
          <h2>Employee timesheets</h2>
          <p>{rows.length} of {total} employees · click a column to sort · selected period</p>
        </div>
        <button
          type="button"
          className="admin-dashboard-icon-button"
          onClick={onExport}
          disabled={!rows.length}
          title="Export CSV"
          aria-label="Export employees as CSV"
        >
          <Download size={15} />
        </button>
      </div>
      {rows.length ? (
        <div className="admin-dashboard-table-wrap">
          <table className="admin-dashboard-table">
            <thead>
              <tr>
                {EMPLOYEE_COLUMNS.map(column => {
                  const sortable = column.sortable !== false;
                  const active = sort.key === column.key;
                  return (
                    <th
                      key={column.key}
                      scope="col"
                      className={column.align === "left" ? "left" : ""}
                      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                    >
                      {sortable ? (
                        <button type="button" onClick={() => onSort(column.key)}>
                          {column.label}
                          {active && (sort.dir === "asc" ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                        </button>
                      ) : column.label}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.id}>
                  <th scope="row" className="left">
                    <span className="admin-dashboard-cell-name">{row.name}</span>
                    {row.name !== String(row.id) && <small>{row.id}</small>}
                  </th>
                  <td>{formatNumber(row.entries)}</td>
                  <td>{formatNumber(row.hours)}</td>
                  <td>{formatNumber(row.perEntry)}</td>
                  <td>{formatNumber(row.activeDays)}</td>
                  <td className={row.pending ? "is-warn" : "is-zero"}>{formatNumber(row.pending)}</td>
                  <td className={row.approved ? "is-good" : "is-zero"}>{formatNumber(row.approved)}</td>
                  <td className={row.rejected ? "is-bad" : "is-zero"}>{formatNumber(row.rejected)}</td>
                  <td className={row.draft ? "" : "is-zero"}>{formatNumber(row.draft)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-dashboard-empty">
          <Users size={25} />
          <strong>No employees match</strong>
          <span>Try clearing the search or status filter.</span>
        </div>
      )}
    </section>
  );
}

function LeaveTable({ rows, onExport }) {
  const totals = rows.reduce(
    (t, r) => ({
      requests: t.requests + r.requests,
      approved: t.approved + r.approved,
      pending: t.pending + r.pending,
      rejected: t.rejected + r.rejected,
      cancelled: t.cancelled + r.cancelled,
    }),
    { requests: 0, approved: 0, pending: 0, rejected: 0, cancelled: 0 }
  );
  const totalRate = totals.requests ? Math.round((totals.approved / totals.requests) * 100) : 0;

  return (
    <section className="admin-dashboard-panel" aria-label="Leave requests">
      <div className="admin-dashboard-panel-head">
        <div>
          <h2>Leave requests by type</h2>
          <p>All time · {rows.length} leave types</p>
        </div>
        <button
          type="button"
          className="admin-dashboard-icon-button"
          onClick={onExport}
          disabled={!rows.length}
          title="Export CSV"
          aria-label="Export leaves as CSV"
        >
          <Download size={15} />
        </button>
      </div>
      {rows.length ? (
        <div className="admin-dashboard-table-wrap">
          <table className="admin-dashboard-table">
            <thead>
              <tr>
                <th scope="col" className="left">Leave type</th>
                <th scope="col">Requests</th>
                <th scope="col">Approved</th>
                <th scope="col">Pending</th>
                <th scope="col">Rejected</th>
                <th scope="col">Cancelled</th>
                <th scope="col" className="left">Approval rate</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.type}>
                  <th scope="row" className="left"><span className="admin-dashboard-cell-name">{row.type}</span></th>
                  <td>{formatNumber(row.requests)}</td>
                  <td className={row.approved ? "is-good" : "is-zero"}>{formatNumber(row.approved)}</td>
                  <td className={row.pending ? "is-warn" : "is-zero"}>{formatNumber(row.pending)}</td>
                  <td className={row.rejected ? "is-bad" : "is-zero"}>{formatNumber(row.rejected)}</td>
                  <td className={row.cancelled ? "" : "is-zero"}>{formatNumber(row.cancelled)}</td>
                  <td className="left">
                    <span className="admin-dashboard-meter" title={`${row.rate}% approved`}>
                      <span style={{ width: `${row.rate}%` }} />
                    </span>
                    <span className="admin-dashboard-meter-label">{row.rate}%</span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="left">Total</th>
                <td>{formatNumber(totals.requests)}</td>
                <td>{formatNumber(totals.approved)}</td>
                <td>{formatNumber(totals.pending)}</td>
                <td>{formatNumber(totals.rejected)}</td>
                <td>{formatNumber(totals.cancelled)}</td>
                <td className="left"><span className="admin-dashboard-meter-label">{totalRate}%</span></td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <div className="admin-dashboard-empty">
          <CalendarDays size={25} />
          <strong>No leave data</strong>
          <span>Leave request data will appear here when available.</span>
        </div>
      )}
    </section>
  );
}

function KpiCard({ className, label, value, hint, icon: Icon, onClick }) {
  const interactive = typeof onClick === "function";
  return (
    <article
      className={`admin-dashboard-kpi ${className}${interactive ? " is-clickable" : ""}`}
      {...(interactive
        ? {
            role: "button",
            tabIndex: 0,
            onClick,
            onKeyDown: event => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            },
          }
        : {})}
    >
      <div className="admin-dashboard-kpi-top">
        <span>{label}</span>
        <span className="admin-dashboard-kpi-icon"><Icon size={18} /></span>
      </div>
      <strong>{value}</strong>
      <small>{hint}</small>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Main component                                                      */
/* ------------------------------------------------------------------ */

export default function AdminDashboard({ isDark = false }) {
  const narrow = useMediaQuery("(max-width: 640px)");

  const initialRange = useMemo(() => getPresetRange("current-month"), []);
  const [dateRange, setDateRange] = useState(initialRange);
  const [appliedRange, setAppliedRange] = useState(initialRange);
  const [rangeMode, setRangeMode] = useState("current-month");
  const [rangeError, setRangeError] = useState("");

  const [dashboard, setDashboard] = useState(EMPTY_DASHBOARD);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(null);
  const silentRef = useRef(false);

  // Chart preferences (persisted)
  const [storedVariants, setStoredVariants] = usePersistentState(
    "adminDashboard.variants.v2", DEFAULT_VARIANTS
  );
  const [sortBy, setSortBy] = usePersistentState(
    "adminDashboard.sortBy", "hours", SORT_OPTIONS.map(s => s.id)
  );

  const [search, setSearch] = useState("");
  const [expandedCard, setExpandedCard] = useState(null);
  const [view, setView] = usePersistentState("adminDashboard.view", "charts", VIEW_IDS);
  const [statusFilter, setStatusFilter] = usePersistentState(
    "adminDashboard.statusFilter", "all", STATUS_FILTER_IDS
  );
  const [autoRefresh, setAutoRefresh] = usePersistentState(
    "adminDashboard.autoRefresh", 0, AUTO_REFRESH_OPTIONS.map(o => o.id)
  );
  const [tableSort, setTableSort] = useState({ key: "hours", dir: "desc" });

  const variantFor = useCallback(card => {
    const stored = storedVariants?.[card.id];
    return card.variants.some(v => v.id === stored) ? stored : card.variants[0].id;
  }, [storedVariants]);

  const setVariant = useCallback((cardId, variantId) => {
    setStoredVariants(current => ({ ...DEFAULT_VARIANTS, ...current, [cardId]: variantId }));
  }, [setStoredVariants]);

  /* ---------------------------- data loading ---------------------------- */

  useEffect(() => {
    const controller = new AbortController();
    const silent = silentRef.current;

    async function loadDashboard() {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError("");

      try {
        const token = localStorage.getItem("authToken");
        if (!token) throw new Error("Please sign in again to view the admin dashboard.");

        const query = new URLSearchParams(appliedRange);
        // Cache-buster so a manual refresh never returns a cached response
        if (reloadKey > 0) query.set("_", String(Date.now()));
        const response = await authenticatedFetch(
          apiUrl(`/dashboard/admin?${query.toString()}`),
          { cache: "no-store", headers: { Authorization: `Bearer ${token}` }, signal: controller.signal }
        );

        if (!response.headers.get("content-type")?.includes("application/json")) {
          throw new Error(
            `Admin dashboard API returned a non-JSON response (HTTP ${response.status}) from ${API_BASE_URL}.`
          );
        }

        const result = await response.json();
        if (!response.ok) throw new Error(result?.message || "Unable to load the admin dashboard.");

        setDashboard({
          timesheets: Array.isArray(result?.timesheets) ? result.timesheets : [],
          dailyTimesheets: Array.isArray(result?.dailyTimesheets) ? result.dailyTimesheets : [],
          leaves: Array.isArray(result?.leaves) ? result.leaves : [],
        });
        setLastUpdated(new Date());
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
          silentRef.current = false;
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    loadDashboard();
    return () => controller.abort();
  }, [appliedRange, reloadKey]);

  // Close the expanded card with Escape
  useEffect(() => {
    if (!expandedCard) return undefined;
    const onKey = event => event.key === "Escape" && setExpandedCard(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expandedCard]);

  /* ------------------------------ range logic ------------------------------ */

  const selectPreset = useCallback(presetId => {
    setRangeError("");
    if (presetId === "custom") {
      if (rangeMode === "custom") {
        // Clicking "Custom" again closes it and goes back to this month
        const range = getPresetRange("current-month");
        setRangeMode("current-month");
        setDateRange(range);
        setAppliedRange(range);
      } else {
        setRangeMode("custom");
      }
      return;
    }
    const range = getPresetRange(presetId);
    setRangeMode(presetId);
    setDateRange(range);
    setAppliedRange(range);
  }, [rangeMode]);

  // Custom dates apply immediately once both are valid
  const updateCustomRange = useCallback((field, value) => {
    const next = { ...dateRange, [field]: value };
    setDateRange(next);
    if (!next.startDate || !next.endDate) return;
    if (next.startDate > next.endDate) {
      setRangeError("The start date must be on or before the end date.");
      return;
    }
    setRangeError("");
    setAppliedRange(next);
  }, [dateRange]);

  const retryDashboard = useCallback(() => setReloadKey(current => current + 1), []);
  const manualRefresh = useCallback(() => {
    silentRef.current = true;
    // Rolling presets ("This month", "Last 7 days") must move forward with the clock
    if (rangeMode !== "custom") {
      const range = getPresetRange(rangeMode);
      setDateRange(range);
      setAppliedRange(current =>
        current.startDate === range.startDate && current.endDate === range.endDate ? current : range
      );
    }
    setReloadKey(current => current + 1);
  }, [rangeMode]);

  // Optional auto-refresh while the tab is visible
  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") manualRefresh();
    }, autoRefresh * 1000);
    return () => clearInterval(timer);
  }, [autoRefresh, manualRefresh]);

  const clearFilters = useCallback(() => {
    setSearch("");
    setStatusFilter("all");
  }, [setStatusFilter]);

  const sortTable = useCallback(key => {
    setTableSort(current =>
      current.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "name" ? "asc" : "desc" }
    );
  }, []);

  /* ------------------------------ derived data ------------------------------ */

  const totalHours = useMemo(
    () => dashboard.timesheets.reduce((t, e) => t + num(e?.totalHours), 0),
    [dashboard.timesheets]
  );
  const totalEntries = useMemo(
    () => dashboard.timesheets.reduce((t, e) => t + num(e?.entries), 0),
    [dashboard.timesheets]
  );
  const totalLeaveRequests = useMemo(
    () => dashboard.leaves.reduce((t, l) => t + num(l?.requests), 0),
    [dashboard.leaves]
  );

  const dateLabels = useMemo(
    () => getDatesInRange(appliedRange.startDate, appliedRange.endDate),
    [appliedRange.startDate, appliedRange.endDate]
  );

  const avgHours = dashboard.timesheets.length ? totalHours / dashboard.timesheets.length : 0;

  // Status totals + active days for every employee
  const statusByEmployee = useMemo(() => {
    const totals = new Map();
    dashboard.dailyTimesheets.forEach(entry => {
      const bucket = totals.get(entry.employeeId) || { _days: 0 };
      TIMESHEET_STATUSES.forEach(({ key }) => {
        bucket[key] = (bucket[key] || 0) + num(entry?.statuses?.[key]);
      });
      if (num(entry?.entries) > 0) bucket._days += 1;
      totals.set(entry.employeeId, bucket);
    });
    return totals;
  }, [dashboard.dailyTimesheets]);

  // One enriched row per employee
  const allRows = useMemo(() => dashboard.timesheets.map(employee => {
    const s = statusByEmployee.get(employee.employeeId) || {};
    const entries = num(employee.entries);
    const hours = num(employee.totalHours);
    const pending = (s.pending || 0) + (s.submitted || 0);
    return {
      id: employee.employeeId,
      name: employeeLabel(employee),
      source: employee,
      entries,
      hours,
      perEntry: entries ? hours / entries : 0,
      activeDays: s._days || 0,
      pending,
      approved: s.approved || 0,
      rejected: s.rejected || 0,
      draft: s.draft || 0,
      statuses: s,
    };
  }), [dashboard.timesheets, statusByEmployee]);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return allRows.filter(row =>
      (!term ||
        String(row.source?.employeeName || "").toLowerCase().includes(term) ||
        String(row.source?.employeeId || "").toLowerCase().includes(term)) &&
      (statusFilter === "all" || (row.statuses[statusFilter] || 0) > 0)
    );
  }, [allRows, search, statusFilter]);

  const filteredEmployees = useMemo(() => {
    const matches = filteredRows.map(row => row.source);
    return matches.sort((a, b) => {
      if (sortBy === "name") return employeeLabel(a).localeCompare(employeeLabel(b));
      if (sortBy === "entries") return num(b.entries) - num(a.entries);
      return num(b.totalHours) - num(a.totalHours);
    });
  }, [filteredRows, sortBy]);

  const tableRows = useMemo(() => {
    const dir = tableSort.dir === "asc" ? 1 : -1;
    const valueOf = row => (tableSort.key === "name" ? row.name.toLowerCase() : num(row[tableSort.key]));
    return [...filteredRows].sort((a, b) => {
      const x = valueOf(a);
      const y = valueOf(b);
      return (typeof x === "string" ? x.localeCompare(y) : x - y) * dir;
    });
  }, [filteredRows, tableSort]);

  const visibleEmployees = useMemo(
    () => filteredEmployees.slice(0, CHART_EMPLOYEE_LIMIT),
    [filteredEmployees]
  );

  const dailyByCell = useMemo(
    () => new Map(dashboard.dailyTimesheets.map(entry => [`${entry.employeeId}:${entry.date}`, entry])),
    [dashboard.dailyTimesheets]
  );

  const heatmapData = useMemo(
    () => dateLabels.flatMap((date, dateIndex) =>
      visibleEmployees.map((employee, employeeIndex) => {
        const entry = dailyByCell.get(`${employee.employeeId}:${date}`);
        return {
          value: [dateIndex, employeeIndex, num(entry?.entries)],
          statuses: entry?.statuses || {},
        };
      })
    ),
    [dateLabels, visibleEmployees, dailyByCell]
  );

  const maxDailyEntries = useMemo(
    () => heatmapData.reduce((max, cell) => Math.max(max, cell.value[2]), 1),
    [heatmapData]
  );

  // Entries per day across all (search-filtered) employees
  const dailyTotals = useMemo(() => {
    const ids = new Set(filteredEmployees.map(e => e.employeeId));
    const perDay = new Map(dateLabels.map(date => [date, 0]));
    dashboard.dailyTimesheets.forEach(entry => {
      if (!ids.has(entry.employeeId) || !perDay.has(entry.date)) return;
      perDay.set(entry.date, perDay.get(entry.date) + num(entry.entries));
    });
    return dateLabels.map(date => perDay.get(date));
  }, [dashboard.dailyTimesheets, filteredEmployees, dateLabels]);

  // Entries per weekday (Mon..Sun)
  const weekdayTotals = useMemo(() => {
    const totals = [0, 0, 0, 0, 0, 0, 0];
    dateLabels.forEach((date, index) => {
      const day = (new Date(`${date}T00:00:00.000Z`).getUTCDay() + 6) % 7;
      totals[day] += dailyTotals[index] || 0;
    });
    return totals;
  }, [dateLabels, dailyTotals]);

  // Timesheet status totals + per-day breakdown for the whole period
  const { statusTotals, statusByDay } = useMemo(() => {
    const totals = Object.fromEntries(TIMESHEET_STATUSES.map(s => [s.key, 0]));
    const byDate = new Map(dateLabels.map(date => [
      date,
      Object.fromEntries(TIMESHEET_STATUSES.map(s => [s.key, 0])),
    ]));
    dashboard.dailyTimesheets.forEach(entry => {
      const bucket = byDate.get(entry.date);
      TIMESHEET_STATUSES.forEach(({ key }) => {
        const value = num(entry?.statuses?.[key]);
        totals[key] += value;
        if (bucket) bucket[key] += value;
      });
    });
    return { statusTotals: totals, statusByDay: byDate };
  }, [dashboard.dailyTimesheets, dateLabels]);

  // Histogram: how many employees fall in each hours range
  const hoursSpread = useMemo(() => {
    const hours = filteredEmployees.map(e => num(e.totalHours));
    const max = Math.max(1, ...hours);
    const buckets = 6;
    const step = Math.max(1, Math.ceil(max / buckets));
    const counts = new Array(buckets).fill(0);
    hours.forEach(value => {
      counts[Math.min(Math.floor(value / step), buckets - 1)] += 1;
    });
    const labels = counts.map((_, index) => `${index * step}–${(index + 1) * step}`);
    return { labels, counts };
  }, [filteredEmployees]);

  const hasStatusData = Object.values(statusTotals).some(value => value > 0);
  const hasTimesheetData = dashboard.timesheets.length > 0 && dateLabels.length > 0;
  const hasEmployeeData = visibleEmployees.length > 0 && dateLabels.length > 0;
  const hasLeaveData = dashboard.leaves.length > 0;
  const pendingTimesheets = statusTotals.pending + statusTotals.submitted;
  const statusSum = Object.values(statusTotals).reduce((t, v) => t + v, 0);
  const approvalRate = statusSum ? Math.round((statusTotals.approved / statusSum) * 100) : 0;
  const pendingLeaves = dashboard.leaves.reduce((t, l) => t + num(l?.pending), 0);

  const leaveRows = useMemo(
    () => dashboard.leaves
      .map(leave => {
        const requests = num(leave.requests);
        return {
          type: leave.type || "Unknown",
          requests,
          approved: num(leave.approved),
          pending: num(leave.pending),
          rejected: num(leave.rejected),
          cancelled: num(leave.cancelled),
          rate: requests ? Math.round((num(leave.approved) / requests) * 100) : 0,
        };
      })
      .sort((a, b) => b.requests - a.requests),
    [dashboard.leaves]
  );

  /* ------------------------------- chart options ------------------------------- */

  const chartColors = useMemo(() => ({
    label: isDark ? "#b9c4d6" : "#78839a",
    muted: isDark ? "#9eabc0" : "#929bad",
    grid: isDark ? "#354155" : "#e9edf4",
    background: isDark ? "#202838" : "transparent",
    tooltip: isDark ? "#141b29" : "#ffffff",
    tooltipText: isDark ? "#f0f3f9" : "#30364f",
    tooltipBorder: isDark ? "#354155" : "#e5e9f2",
    accent: isDark ? "#a59af6" : "#7568e8",
    sliceBorder: isDark ? "#202838" : "#ffffff",
  }), [isDark]);

  // Each builder returns a fresh ECharts option; only the selected one is called.
  const builders = useMemo(() => {
    const common = { backgroundColor: chartColors.background, animationDuration: 450 };
    const fontSize = narrow ? 9 : 10;
    const labelStyle = { color: chartColors.label, fontSize };
    const noAxisLine = { axisLine: { show: false }, axisTick: { show: false } };
    const tipBase = {
      confine: true,
      backgroundColor: chartColors.tooltip,
      borderColor: chartColors.tooltipBorder,
      textStyle: { color: chartColors.tooltipText, fontSize: narrow ? 11 : 12 },
    };
    const tipAxis = { ...tipBase, trigger: "axis", axisPointer: { type: "shadow" } };
    const legendTop = {
      top: 0, itemWidth: 10, itemHeight: 10, itemGap: narrow ? 8 : 10,
      textStyle: { color: chartColors.label, fontSize: narrow ? 10 : 11 },
    };
    const valueAxis = (name, extra = {}) => ({
      type: "value",
      name,
      nameTextStyle: { color: chartColors.muted, fontSize },
      axisLabel: labelStyle,
      ...noAxisLine,
      splitLine: { lineStyle: { color: chartColors.grid, type: "dashed" } },
      ...extra,
    });
    const categoryAxis = (data, extra = {}) => ({
      type: "category",
      data,
      axisLabel: labelStyle,
      ...noAxisLine,
      ...extra,
    });
    const rotatedNames = names => ({
      axisLabel: {
        ...labelStyle, interval: 0, width: narrow ? 52 : 70, overflow: "truncate",
        rotate: names.length > (narrow ? 3 : 6) ? 30 : 0,
      },
    });
    const dateAxis = (extra = {}) => categoryAxis(dateLabels, {
      axisLabel: {
        ...labelStyle,
        rotate: dateLabels.length > (narrow ? 7 : 14) ? 35 : 0,
        formatter: formatDayLabel,
      },
      ...extra,
    });
    const pieItemTip = {
      ...tipBase,
      trigger: "item",
      formatter: p => `${p.marker}${escapeTooltipText(p.name)}: ${formatNumber(p.value)} (${p.percent}%)`,
    };
    const donut = data => ({
      ...common,
      tooltip: pieItemTip,
      legend: narrow
        ? {
            orient: "horizontal", bottom: 0, left: "center", itemWidth: 10, itemHeight: 10,
            itemGap: 8, textStyle: { color: chartColors.label, fontSize: 10 },
          }
        : {
            orient: "vertical", right: 8, top: "middle", itemWidth: 10, itemHeight: 10,
            textStyle: { color: chartColors.label, fontSize: 11 },
          },
      series: [{
        type: "pie",
        radius: narrow ? ["42%", "68%"] : ["48%", "75%"],
        center: narrow ? ["50%", "42%"] : ["38%", "50%"],
        itemStyle: { borderRadius: 6, borderColor: chartColors.sliceBorder, borderWidth: 2 },
        label: { show: false },
        emphasis: { scale: true, scaleSize: 6 },
        data,
      }],
    });
    const barLabel = position => ({ show: true, position, color: chartColors.label, fontSize });

    const employeeNames = visibleEmployees.map(employeeLabel);
    const employeeRowAxis = categoryAxis(employeeNames, {
      inverse: true,
      axisLabel: { ...labelStyle, width: narrow ? 64 : 112, overflow: "truncate" },
    });
    const leaveTypes = dashboard.leaves.map(leave => leave.type);
    const leaveRowAxis = categoryAxis(leaveTypes, {
      inverse: true,
      axisLabel: { ...labelStyle, fontSize: narrow ? 10 : 11, width: narrow ? 72 : 120, overflow: "truncate" },
    });
    const splitArea = {
      show: true,
      areaStyle: { color: isDark ? ["#202838", "#252f40"] : ["#ffffff", "#f8f9fc"] },
    };

    return {
      /* ---------------- Timesheet activity ---------------- */
      activity: {
        heatmap: () => ({
          ...common,
          tooltip: {
            ...tipBase,
            position: "top",
            formatter: params => {
              const [dateIndex, employeeIndex, entries] = params.data.value;
              const employee = visibleEmployees[employeeIndex];
              const statuses = params.data.statuses || {};
              const statusLines = TIMESHEET_STATUSES
                .filter(({ key }) => num(statuses[key]) > 0)
                .map(({ key, label }) => `${label}: ${formatNumber(statuses[key])}`);
              return [
                `<strong>${escapeTooltipText(employeeLabel(employee))}</strong>`,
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
            itemWidth: narrow ? 90 : 120,
            itemHeight: 10,
            text: ["More entries", "None"],
            textStyle: { color: chartColors.muted, fontSize },
            inRange: {
              color: isDark ? ["#293346", "#665bbd", "#a59af6"] : ["#f1f0ff", "#b6aef3", "#7568e8"],
            },
          },
          grid: { left: 8, right: 8, top: 8, bottom: 44, containLabel: true },
          xAxis: dateAxis({ splitArea }),
          yAxis: { ...employeeRowAxis, splitArea },
          series: [{
            name: "Timesheet entries",
            type: "heatmap",
            data: heatmapData,
            itemStyle: { borderWidth: narrow ? 1 : 2, borderColor: chartColors.sliceBorder, borderRadius: 3 },
            emphasis: { itemStyle: { shadowBlur: 8, shadowColor: "rgba(37, 42, 64, 0.22)" } },
          }],
        }),
        combo: () => ({
          ...common,
          tooltip: tipAxis,
          legend: legendTop,
          grid: { left: 8, right: 8, top: 34, bottom: 8, containLabel: true },
          xAxis: categoryAxis(employeeNames, rotatedNames(employeeNames)),
          yAxis: [valueAxis("Entries"), valueAxis("Hours", { splitLine: { show: false } })],
          series: [
            {
              name: "Entries",
              type: "bar",
              barMaxWidth: 24,
              data: visibleEmployees.map(e => num(e.entries)),
              itemStyle: { color: chartColors.accent, borderRadius: [4, 4, 0, 0] },
            },
            {
              name: "Hours",
              type: "line",
              yAxisIndex: 1,
              smooth: true,
              symbolSize: 7,
              data: visibleEmployees.map(e => num(e.totalHours)),
              lineStyle: { width: 3, color: "#20b58f" },
              itemStyle: { color: "#20b58f" },
            },
          ],
        }),
      },

      /* ---------------- Employee breakdown ---------------- */
      employeeStatus: {
        status: () => ({
          ...common,
          tooltip: tipAxis,
          legend: legendTop,
          grid: { left: 8, right: 16, top: 34, bottom: 8, containLabel: true },
          xAxis: valueAxis("Entries"),
          yAxis: employeeRowAxis,
          series: TIMESHEET_STATUSES.map(({ key, label, color }) => ({
            name: label,
            type: "bar",
            stack: "status",
            barMaxWidth: 22,
            data: visibleEmployees.map(e => statusByEmployee.get(e.employeeId)?.[key] || 0),
            itemStyle: { color },
          })),
        }),
        hours: () => ({
          ...common,
          tooltip: {
            ...tipAxis,
            formatter: params => `${escapeTooltipText(params[0]?.axisValue)}<br/>${params[0]?.marker}Hours: ${formatNumber(params[0]?.value)}`,
          },
          grid: { left: 8, right: narrow ? 28 : 36, top: 16, bottom: 8, containLabel: true },
          xAxis: valueAxis("Hours"),
          yAxis: employeeRowAxis,
          series: [{
            name: "Hours",
            type: "bar",
            barMaxWidth: 20,
            data: visibleEmployees.map(e => num(e.totalHours)),
            itemStyle: { color: chartColors.accent, borderRadius: [0, 4, 4, 0] },
            label: { ...barLabel("right"), formatter: p => formatNumber(p.value) },
          }],
        }),
      },

      /* ---------------- Daily activity ---------------- */
      daily: {
        combo: () => {
          let running = 0;
          const cumulative = dailyTotals.map(value => (running += value));
          return {
            ...common,
            tooltip: {
              ...tipAxis,
              formatter: params => [
                escapeTooltipText(formatDayLabel(params[0]?.axisValue)),
                ...params.map(item => `${item.marker}${item.seriesName}: ${formatNumber(item.value)}`),
              ].join("<br/>"),
            },
            legend: legendTop,
            grid: { left: 8, right: 8, top: 34, bottom: 8, containLabel: true },
            xAxis: dateAxis(),
            yAxis: [valueAxis("Daily"), valueAxis("Total", { splitLine: { show: false } })],
            series: [
              {
                name: "Daily entries",
                type: "bar",
                barMaxWidth: 18,
                data: dailyTotals,
                itemStyle: { color: chartColors.accent, borderRadius: [3, 3, 0, 0] },
              },
              {
                name: "Running total",
                type: "line",
                yAxisIndex: 1,
                smooth: true,
                showSymbol: false,
                data: cumulative,
                lineStyle: { width: 3, color: "#20b58f" },
                itemStyle: { color: "#20b58f" },
              },
            ],
          };
        },
        weekday: () => ({
          ...common,
          tooltip: tipAxis,
          grid: { left: 8, right: 12, top: 24, bottom: 8, containLabel: true },
          xAxis: categoryAxis(WEEKDAY_LABELS),
          yAxis: valueAxis("Entries"),
          series: [{
            name: "Entries",
            type: "bar",
            barMaxWidth: 32,
            data: weekdayTotals,
            itemStyle: { color: chartColors.accent, borderRadius: [4, 4, 0, 0] },
            label: barLabel("top"),
          }],
        }),
      },

      /* ---------------- Status mix ---------------- */
      statusMix: {
        donut: () => donut(
          TIMESHEET_STATUSES
            .map(({ key, label, color }) => ({ name: label, value: statusTotals[key], itemStyle: { color } }))
            .filter(item => item.value > 0)
        ),
        trend: () => ({
          ...common,
          tooltip: {
            ...tipAxis,
            formatter: params => [
              escapeTooltipText(formatDayLabel(params[0]?.axisValue)),
              ...params.filter(item => num(item.value) > 0)
                .map(item => `${item.marker}${item.seriesName}: ${formatNumber(item.value)}`),
            ].join("<br/>"),
          },
          legend: legendTop,
          grid: { left: 8, right: 8, top: 34, bottom: 8, containLabel: true },
          xAxis: dateAxis(),
          yAxis: valueAxis(""),
          series: TIMESHEET_STATUSES.map(({ key, label, color }) => ({
            name: label,
            type: "bar",
            stack: "status",
            barMaxWidth: 18,
            data: dateLabels.map(date => statusByDay.get(date)?.[key] || 0),
            itemStyle: { color },
          })),
        }),
      },

      /* ---------------- Workload ---------------- */
      workload: {
        spread: () => ({
          ...common,
          tooltip: {
            ...tipAxis,
            formatter: params => `${escapeTooltipText(params[0]?.axisValue)} hrs<br/>${params[0]?.marker}Employees: ${formatNumber(params[0]?.value)}`,
          },
          grid: { left: 8, right: 12, top: 24, bottom: 24, containLabel: true },
          xAxis: categoryAxis(hoursSpread.labels, {
            name: "Hours logged",
            nameLocation: "middle",
            nameGap: 26,
            nameTextStyle: { color: chartColors.muted, fontSize },
          }),
          yAxis: valueAxis("Employees", { minInterval: 1 }),
          series: [{
            name: "Employees",
            type: "bar",
            barMaxWidth: 40,
            data: hoursSpread.counts,
            itemStyle: { color: chartColors.accent, borderRadius: [4, 4, 0, 0] },
            label: barLabel("top"),
          }],
        }),
        scatter: () => ({
          ...common,
          tooltip: {
            ...tipBase,
            trigger: "item",
            formatter: p => `<strong>${escapeTooltipText(p.data.name)}</strong><br/>Entries: ${formatNumber(p.data.value[0])}<br/>Hours: ${formatNumber(p.data.value[1])}`,
          },
          grid: { left: 8, right: 16, top: 24, bottom: 8, containLabel: true },
          xAxis: valueAxis("Entries"),
          yAxis: valueAxis("Hours"),
          series: [{
            type: "scatter",
            symbolSize: narrow ? 10 : 12,
            data: filteredEmployees.map(employee => ({
              name: employeeLabel(employee),
              value: [num(employee.entries), num(employee.totalHours)],
            })),
            itemStyle: { color: chartColors.accent, opacity: 0.85 },
          }],
        }),
      },

      /* ---------------- Hours per entry ---------------- */
      perEntry: {
        bar: () => {
          const rows = visibleEmployees.map(employee => {
            const entries = num(employee.entries);
            return {
              name: employeeLabel(employee),
              value: entries ? Math.round((num(employee.totalHours) / entries) * 100) / 100 : 0,
            };
          });
          return {
            ...common,
            tooltip: {
              ...tipAxis,
              formatter: params => `${escapeTooltipText(params[0]?.axisValue)}<br/>${params[0]?.marker}Hours per entry: ${formatNumber(params[0]?.value)}`,
            },
            grid: { left: 8, right: 12, top: 24, bottom: 8, containLabel: true },
            xAxis: categoryAxis(rows.map(row => row.name), rotatedNames(rows)),
            yAxis: valueAxis("Hours / entry"),
            series: [{
              name: "Hours per entry",
              type: "bar",
              barMaxWidth: 24,
              data: rows.map(row => row.value),
              itemStyle: { color: "#20b58f", borderRadius: [4, 4, 0, 0] },
              label: barLabel("top"),
            }],
          };
        },
      },

      /* ---------------- Leave by type ---------------- */
      leaveType: {
        stacked: () => ({
          ...common,
          tooltip: {
            ...tipAxis,
            formatter: params => [
              escapeTooltipText(params[0]?.axisValue),
              ...params.map(item => `${item.marker}${item.seriesName}: ${formatNumber(item.value)}`),
            ].join("<br/>"),
          },
          legend: legendTop,
          grid: { left: 8, right: 16, top: 38, bottom: 8, containLabel: true },
          xAxis: valueAxis("Requests"),
          yAxis: leaveRowAxis,
          series: LEAVE_STATUSES.map(({ key, label, color }) => ({
            name: label,
            type: "bar",
            stack: "requests",
            barMaxWidth: 26,
            data: dashboard.leaves.map(leave => num(leave[key])),
            itemStyle: { color },
          })),
        }),
        approval: () => {
          const rates = dashboard.leaves.map(leave => {
            const total = num(leave.requests);
            return total ? Math.round((num(leave.approved) / total) * 100) : 0;
          });
          return {
            ...common,
            tooltip: tipAxis,
            legend: legendTop,
            grid: { left: 8, right: 8, top: narrow ? 56 : 38, bottom: 8, containLabel: true },
            xAxis: categoryAxis(leaveTypes, rotatedNames(leaveTypes)),
            yAxis: [
              valueAxis("Requests"),
              valueAxis("Approved", {
                min: 0,
                max: 100,
                axisLabel: { ...labelStyle, formatter: "{value}%" },
                splitLine: { show: false },
              }),
            ],
            series: [
              ...LEAVE_STATUSES.map(({ key, label, color }) => ({
                name: label,
                type: "bar",
                stack: "requests",
                barMaxWidth: 28,
                data: dashboard.leaves.map(leave => num(leave[key])),
                itemStyle: { color },
              })),
              {
                name: "Approval rate %",
                type: "line",
                yAxisIndex: 1,
                smooth: true,
                symbolSize: 7,
                data: rates,
                lineStyle: { width: 3, color: chartColors.accent },
                itemStyle: { color: chartColors.accent },
              },
            ],
          };
        },
      },

      /* ---------------- Leave status ---------------- */
      leaveStatus: {
        donut: () => donut(
          LEAVE_STATUSES
            .map(({ key, label, color }) => ({
              name: label,
              value: dashboard.leaves.reduce((t, leave) => t + num(leave[key]), 0),
              itemStyle: { color },
            }))
            .filter(item => item.value > 0)
        ),
        mix: () => ({
          ...common,
          tooltip: {
            ...tipAxis,
            formatter: params => [
              escapeTooltipText(params[0]?.axisValue),
              ...params.map(item => `${item.marker}${item.seriesName}: ${formatNumber(item.value)}%`),
            ].join("<br/>"),
          },
          legend: legendTop,
          grid: { left: 8, right: 16, top: 38, bottom: 8, containLabel: true },
          xAxis: valueAxis("", { max: 100, axisLabel: { ...labelStyle, formatter: "{value}%" } }),
          yAxis: leaveRowAxis,
          series: LEAVE_STATUSES.map(({ key, label, color }) => ({
            name: label,
            type: "bar",
            stack: "mix",
            barMaxWidth: 22,
            data: dashboard.leaves.map(leave => {
              const total = num(leave.requests);
              return total ? Math.round((num(leave[key]) / total) * 1000) / 10 : 0;
            }),
            itemStyle: { color },
          })),
        }),
      },

      /* ---------------- Leave type share ---------------- */
      leaveShare: {
        donut: () => donut(
          dashboard.leaves
            .map(leave => ({ name: leave.type, value: num(leave.requests) }))
            .filter(item => item.value > 0)
        ),
        columns: () => ({
          ...common,
          tooltip: tipAxis,
          grid: { left: 8, right: 12, top: 24, bottom: 8, containLabel: true },
          xAxis: categoryAxis(leaveTypes, rotatedNames(leaveTypes)),
          yAxis: valueAxis("Requests"),
          series: [{
            name: "Requests",
            type: "bar",
            barMaxWidth: 34,
            data: dashboard.leaves.map(leave => num(leave.requests)),
            itemStyle: { color: chartColors.accent, borderRadius: [4, 4, 0, 0] },
            label: barLabel("top"),
          }],
        }),
      },

      /* ---------------- Pending approvals ---------------- */
      leavePending: {
        bar: () => {
          const rows = dashboard.leaves
            .map(leave => ({ type: leave.type, pending: num(leave.pending) }))
            .sort((a, b) => b.pending - a.pending);
          return {
            ...common,
            tooltip: tipAxis,
            grid: { left: 8, right: narrow ? 28 : 36, top: 16, bottom: 8, containLabel: true },
            xAxis: valueAxis("Awaiting approval"),
            yAxis: categoryAxis(rows.map(row => row.type), {
              inverse: true,
              axisLabel: { ...labelStyle, fontSize: narrow ? 10 : 11, width: narrow ? 72 : 120, overflow: "truncate" },
            }),
            series: [{
              name: "Pending",
              type: "bar",
              barMaxWidth: 20,
              data: rows.map(row => row.pending),
              itemStyle: { color: "#efa34f", borderRadius: [0, 4, 4, 0] },
              label: barLabel("right"),
            }],
          };
        },
      },
    };
  }, [
    chartColors, isDark, narrow, visibleEmployees, filteredEmployees, dateLabels, heatmapData,
    maxDailyEntries, statusByEmployee, dailyTotals, weekdayTotals, statusTotals,
    statusByDay, hoursSpread, dashboard.leaves,
  ]);

  const options = useMemo(
    () => Object.fromEntries(CARDS.map(card => {
      const variant = variantFor(card);
      return [card.id, builders[card.id]?.[variant]?.() ?? {}];
    })),
    [builders, variantFor]
  );

  /* --------------------------------- exports --------------------------------- */

  const exportTimesheets = useCallback(() => {
    const rows = [["Employee ID", "Employee", "Entries", "Hours", ...TIMESHEET_STATUSES.map(s => s.label)]];
    filteredEmployees.forEach(employee => {
      const statuses = {};
      dashboard.dailyTimesheets.forEach(entry => {
        if (entry.employeeId !== employee.employeeId) return;
        TIMESHEET_STATUSES.forEach(({ key }) => {
          statuses[key] = (statuses[key] || 0) + num(entry?.statuses?.[key]);
        });
      });
      rows.push([
        employee.employeeId, employee.employeeName, employee.entries, employee.totalHours,
        ...TIMESHEET_STATUSES.map(({ key }) => statuses[key] || 0),
      ]);
    });
    downloadCsv(`timesheets_${appliedRange.startDate}_to_${appliedRange.endDate}.csv`, rows);
  }, [filteredEmployees, dashboard.dailyTimesheets, appliedRange]);

  const exportDaily = useCallback(() => {
    let running = 0;
    downloadCsv(
      `daily_activity_${appliedRange.startDate}_to_${appliedRange.endDate}.csv`,
      [["Date", "Entries", "Running total"], ...dateLabels.map((date, index) => {
        running += dailyTotals[index] || 0;
        return [date, dailyTotals[index] || 0, running];
      })]
    );
  }, [dateLabels, dailyTotals, appliedRange]);

  const exportStatus = useCallback(() => {
    downloadCsv(
      `timesheet_status_${appliedRange.startDate}_to_${appliedRange.endDate}.csv`,
      [["Status", "Entries"], ...TIMESHEET_STATUSES.map(({ key, label }) => [label, statusTotals[key]])]
    );
  }, [statusTotals, appliedRange]);

  const exportLeaves = useCallback(() => {
    const rows = [["Leave type", "Requests", ...LEAVE_STATUSES.map(s => s.label)]];
    dashboard.leaves.forEach(leave => {
      rows.push([leave.type, leave.requests, ...LEAVE_STATUSES.map(({ key }) => leave[key] || 0)]);
    });
    downloadCsv("leave_requests.csv", rows);
  }, [dashboard.leaves]);

  const noEmployees = "No matching employee timesheet data for this period.";
  const noLeaves = "Leave request data will appear here when available.";
  const cardMeta = {
    activity: { hasData: hasEmployeeData, empty: noEmployees, onExport: exportTimesheets },
    employeeStatus: { hasData: hasEmployeeData, empty: noEmployees, onExport: exportTimesheets },
    daily: { hasData: hasTimesheetData, empty: "No timesheet entries for this period.", onExport: exportDaily },
    statusMix: { hasData: hasStatusData, empty: "No timesheet statuses were found for this period.", onExport: exportStatus },
    workload: { hasData: hasTimesheetData, empty: "No employee timesheet data for this period.", onExport: exportTimesheets },
    perEntry: { hasData: hasEmployeeData, empty: noEmployees, onExport: exportTimesheets },
    leaveType: { hasData: hasLeaveData, empty: noLeaves, onExport: exportLeaves },
    leaveStatus: { hasData: hasLeaveData, empty: noLeaves, onExport: exportLeaves },
    leaveShare: { hasData: hasLeaveData, empty: noLeaves, onExport: exportLeaves },
    leavePending: { hasData: hasLeaveData, empty: noLeaves, onExport: exportLeaves },
  };

  /* ---------------------------------- render ---------------------------------- */

  const hasActiveFilters = Boolean(search.trim()) || statusFilter !== "all";
  const showEmployeeFilters = view !== "leaves";

  return (
    <main className={`admin-dashboard-page${isDark ? " is-dark" : ""}`}>
      <header className="admin-dashboard-header">
        <div className="admin-dashboard-title-block">
          <span className="admin-dashboard-eyebrow">WORKSPACE OVERVIEW</span>
          <h1>Admin Dashboard</h1>
          <p>Monitor team timesheets, working hours and leave activity.</p>
        </div>

        <form
          className="admin-dashboard-filters"
          onSubmit={event => event.preventDefault()}
          aria-label="Date range and refresh"
        >
          <div className="admin-dashboard-range-presets" role="group" aria-label="Select dashboard date range">
            {RANGE_PRESETS.map(preset => (
              <button
                key={preset.id}
                type="button"
                className={rangeMode === preset.id ? "active" : ""}
                aria-pressed={rangeMode === preset.id}
                onClick={() => selectPreset(preset.id)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {rangeMode === "custom" && (
            <div className="admin-dashboard-date-range">
              <Field label="From">
                <input
                  type="date"
                  value={dateRange.startDate}
                  max={dateRange.endDate || undefined}
                  onChange={event => updateCustomRange("startDate", event.target.value)}
                />
              </Field>
              <Field label="To">
                <input
                  type="date"
                  value={dateRange.endDate}
                  min={dateRange.startDate || undefined}
                  onChange={event => updateCustomRange("endDate", event.target.value)}
                />
              </Field>
            </div>
          )}

          <Field label="Auto refresh">
            <select
              value={autoRefresh}
              onChange={event => setAutoRefresh(Number(event.target.value))}
              aria-label="Auto refresh interval"
            >
              {AUTO_REFRESH_OPTIONS.map(option => (
                <option key={option.id} value={option.id}>{option.label}</option>
              ))}
            </select>
          </Field>

          <button
            type="button"
            className="admin-dashboard-refresh"
            onClick={manualRefresh}
            disabled={loading || refreshing}
            aria-busy={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? "spin" : ""} />
            <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
          </button>

          {rangeError && <span className="admin-dashboard-range-error" role="alert">{rangeError}</span>}
        </form>
      </header>

      {loading && <DashboardSkeleton />}

      {!loading && error && (
        <section className="admin-dashboard-error-panel" role="alert">
          <div className="admin-dashboard-error-mark">!</div>
          <div>
            <h2>Dashboard unavailable</h2>
            <p>{error}</p>
            <button type="button" onClick={retryDashboard} className="admin-dashboard-retry">
              <RefreshCw size={15} /> Try again
            </button>
          </div>
        </section>
      )}

      {!loading && !error && (
        <>
          <section className="admin-dashboard-summary" aria-label="Dashboard totals">
            <KpiCard
              className="kpi-employees"
              label="Employees"
              value={formatNumber(dashboard.timesheets.length)}
              hint="Employees in selected period"
              icon={Users}
            />
            <KpiCard
              className="kpi-entries"
              label="Timesheet entries"
              value={formatNumber(totalEntries)}
              hint="Recorded timesheet submissions"
              icon={FileCheck2}
            />
            <KpiCard
              className="kpi-hours"
              label="Hours logged"
              value={formatNumber(totalHours)}
              hint={`Avg ${formatNumber(avgHours)} hrs per employee`}
              icon={Clock3}
            />
            <KpiCard
              className="kpi-pending"
              label="Timesheets to approve"
              value={formatNumber(pendingTimesheets)}
              hint={`${approvalRate}% of entries approved`}
              icon={AlertTriangle}
              onClick={() => { setView("employees"); setStatusFilter("pending"); }}
            />
            <KpiCard
              className="kpi-leaves"
              label="Leave requests"
              value={formatNumber(totalLeaveRequests)}
              hint="Requests across leave categories"
              icon={CalendarDays}
              onClick={() => setView("leaves")}
            />
            <KpiCard
              className="kpi-leave-pending"
              label="Leaves to approve"
              value={formatNumber(pendingLeaves)}
              hint="Waiting for a decision"
              icon={AlertTriangle}
              onClick={() => setView("leaves")}
            />
          </section>

          <div className="admin-dashboard-toolbar" role="toolbar" aria-label="View and employee filters">
            <div className="admin-dashboard-segmented admin-dashboard-views" role="group" aria-label="Dashboard view">
              {VIEW_OPTIONS.map(option => (
                <button
                  key={option.id}
                  type="button"
                  className={view === option.id ? "active" : ""}
                  aria-pressed={view === option.id}
                  onClick={() => setView(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {showEmployeeFilters && (
              <>
                <label className="admin-dashboard-field is-search">
                  <Search size={14} />
                  <input
                    type="search"
                    placeholder="Search employee"
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    aria-label="Search employees"
                  />
                </label>
                <Field label="Status">
                  <select
                    value={statusFilter}
                    onChange={event => setStatusFilter(event.target.value)}
                    aria-label="Filter employees by timesheet status"
                  >
                    <option value="all">All</option>
                    {TIMESHEET_STATUSES.map(status => (
                      <option key={status.key} value={status.key}>{status.label}</option>
                    ))}
                  </select>
                </Field>
                {view === "charts" && (
                  <>
                    <Field label="Sort">
                      <select value={sortBy} onChange={event => setSortBy(event.target.value)} aria-label="Sort employees">
                        {SORT_OPTIONS.map(option => (
                          <option key={option.id} value={option.id}>{option.label}</option>
                        ))}
                      </select>
                    </Field>
                  </>
                )}
                {hasActiveFilters && (
                  <button type="button" className="admin-dashboard-clear" onClick={clearFilters}>
                    Clear
                  </button>
                )}
              </>
            )}

            <div className="admin-dashboard-toolbar-meta">
              <span>
                {formatDayLabel(appliedRange.startDate)} – {formatDayLabel(appliedRange.endDate)}
                {lastUpdated &&
                  ` · Updated ${lastUpdated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`}
              </span>
              {view === "charts" && filteredEmployees.length > visibleEmployees.length && (
                <span>Charts show the top {visibleEmployees.length} of {filteredEmployees.length} employees · see Employees for all</span>
              )}
            </div>
          </div>

          {view === "charts" && (
            <section
              className={`admin-dashboard-charts${expandedCard ? " has-expanded" : ""}`}
              aria-label="Dashboard analytics"
            >
              {CARDS.map(card => (
                <ChartCard
                  key={card.id}
                  card={card}
                  variant={variantFor(card)}
                  onVariantChange={variantId => setVariant(card.id, variantId)}
                  option={options[card.id]}
                  hasData={cardMeta[card.id].hasData}
                  emptyText={cardMeta[card.id].empty}
                  expanded={expandedCard === card.id}
                  onToggleExpand={() => setExpandedCard(current => (current === card.id ? null : card.id))}
                  onExport={cardMeta[card.id].onExport}
                  isDark={isDark}
                  narrow={narrow}
                />
              ))}
            </section>
          )}

          {view === "employees" && (
            <EmployeeTable
              rows={tableRows}
              total={allRows.length}
              sort={tableSort}
              onSort={sortTable}
              onExport={exportTimesheets}
            />
          )}

          {view === "leaves" && <LeaveTable rows={leaveRows} onExport={exportLeaves} />}
        </>
      )}
    </main>
  );
}