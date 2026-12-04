
import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft, ChevronRight, Plus, X,
  Pencil, Trash2
} from "lucide-react";
import { API_BASE_URL, apiUrl, authenticatedFetch } from "../utils/api.js";
import "./Holidays.css";

const initialHolidays = [
  { id: 1, date: "2026-01-01", name: "New Year's Day", type: "Company" },
  { id: 2, date: "2026-01-26", name: "Republic Day", type: "National" },
  { id: 3, date: "2026-03-04", name: "Holi", type: "Festival" },
  { id: 4, date: "2026-04-03", name: "Good Friday", type: "Festival" },
  { id: 5, date: "2026-05-01", name: "Labour Day", type: "Company" },
  { id: 6, date: "2026-08-15", name: "Independence Day", type: "National" },
  { id: 7, date: "2026-09-05", name: "Company Foundation Day", type: "Company" },
  { id: 8, date: "2026-10-02", name: "Gandhi Jayanti", type: "National" },
  { id: 9, date: "2026-10-20", name: "Dussehra", type: "Festival" },
  { id: 10, date: "2026-12-25", name: "Christmas", type: "Festival" }
];

const pad = value => String(value).padStart(2, "0");

const dateKey = date =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const formatDate = value =>
  new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  });

const getCalendarDays = (year, month) =>
  Array.from(
    { length: new Date(year, month + 1, 0).getDate() },
    (_, index) => new Date(year, month, index + 1)
  );

function getIsAdmin() {
  try {
    const employee = JSON.parse(
      localStorage.getItem("currentEmployee") || "{}"
    );
    return String(employee.role || "").trim().toLowerCase() === "admin";
  } catch (error) {
    console.error("Unable to read employee role:", error);
    return false;
  }
}

function getLeaveStatusClass(status) {
  return String(status || "pending")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-");
}

export default function Holidays() {
  const [today] = useState(() => new Date());
  const [isAdmin] = useState(getIsAdmin);

  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [holidays, setHolidays] = useState(initialHolidays);
  const [leaveApplications, setLeaveApplications] = useState([]);
  const [timesheetEntries, setTimesheetEntries] = useState([]);
  const [leaveLoading, setLeaveLoading] = useState(true);
  const [timesheetLoading, setTimesheetLoading] = useState(true);
  const [calendarError, setCalendarError] = useState("");
  const [timesheetError, setTimesheetError] = useState("");
  const [showDatePopup, setShowDatePopup] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedDate, setSelectedDate] = useState(dateKey(today));
  const [selectedHoliday, setSelectedHoliday] = useState(null);
  const [form, setForm] = useState({
    name: "",
    date: dateKey(today),
    type: "National",
    description: ""
  });
  const [error, setError] = useState("");

  const calendarDays = useMemo(
    () => getCalendarDays(currentYear, currentMonth),
    [currentYear, currentMonth]
  );
  const calendarCells = useMemo(() => {
    const leadingBlanks = (new Date(currentYear, currentMonth, 1).getDay() + 6) % 7;
    const cells = [...Array(leadingBlanks).fill(null), ...calendarDays];

    while (cells.length % 7 !== 0) {
      cells.push(null);
    }

    return cells;
  }, [calendarDays, currentYear, currentMonth]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadLeaveApplications() {
      setLeaveLoading(true);
      setCalendarError("");
      setLeaveApplications([]);

      try {
        const token = localStorage.getItem("authToken");
        if (!token) {
          throw new Error("Please sign in again to view calendar applications.");
        }

        const query = new URLSearchParams({
          startDate: dateKey(calendarDays[0]),
          endDate: dateKey(calendarDays[calendarDays.length - 1]),
        });
        const response = await authenticatedFetch(
          apiUrl(`/holidays/applications?${query}`),
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          }
        );

        if (!response.headers.get("content-type")?.includes("application/json")) {
          throw new Error(
            `Holiday calendar API returned a non-JSON response (HTTP ${response.status}) from ${API_BASE_URL}.`
          );
        }

        const result = await response.json();
        if (!response.ok) {
          throw new Error(
            result.message || "Unable to load leave applications for the calendar."
          );
        }
        if (!Array.isArray(result)) {
          throw new Error("The calendar API returned invalid leave application data.");
        }

        setLeaveApplications(result);
      } catch (loadError) {
        if (loadError.name !== "AbortError") {
          setLeaveApplications([]);
          setCalendarError(
            loadError instanceof TypeError
              ? "Unable to connect to the server. Check that the backend is running."
              : loadError instanceof Error
                ? loadError.message
                : "Unable to load leave applications for the calendar."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLeaveLoading(false);
        }
      }
    }

    loadLeaveApplications();
    return () => controller.abort();
  }, [calendarDays]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadTimesheets() {
      setTimesheetLoading(true);
      setTimesheetError("");

      try {
        const token = localStorage.getItem("authToken");
        if (!token) {
          throw new Error("Please sign in again to view timesheets.");
        }

        const response = await authenticatedFetch(apiUrl("/timesheets"), {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        if (!response.headers.get("content-type")?.includes("application/json")) {
          throw new Error(
            `Timesheet calendar API returned a non-JSON response (HTTP ${response.status}) from ${API_BASE_URL}.`
          );
        }

        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.message || "Unable to load timesheets for the calendar.");
        }
        if (!Array.isArray(result)) {
          throw new Error("The calendar API returned invalid timesheet data.");
        }

        setTimesheetEntries(result);
      } catch (loadError) {
        if (loadError.name !== "AbortError") {
          setTimesheetEntries([]);
          setTimesheetError(
            loadError instanceof TypeError
              ? "Unable to connect to the server. Check that the backend is running."
              : loadError instanceof Error
                ? loadError.message
                : "Unable to load timesheets for the calendar."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setTimesheetLoading(false);
        }
      }
    }

    loadTimesheets();
    return () => controller.abort();
  }, []);

  const upcomingHolidays = useMemo(() => {
    const todayKey = dateKey(today);
    return [...holidays]
      .filter(item => item.date >= todayKey)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);
  }, [holidays, today]);

  const holidayMap = useMemo(() => {
    const map = {};
    holidays.forEach(item => {
      if (!map[item.date]) map[item.date] = [];
      map[item.date].push(item);
    });
    return map;
  }, [holidays]);

  const leaveApplicationMap = useMemo(() => {
    const map = {};
    const visibleStart = new Date(`${dateKey(calendarDays[0])}T00:00:00.000Z`);
    const visibleEnd = new Date(
      `${dateKey(calendarDays[calendarDays.length - 1])}T00:00:00.000Z`
    );

    leaveApplications.forEach(application => {
      const start = new Date(`${application.from}T00:00:00.000Z`);
      const end = new Date(`${application.to}T00:00:00.000Z`);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return;

      if (start < visibleStart) start.setTime(visibleStart.getTime());
      const lastVisibleDate = end > visibleEnd ? visibleEnd : end;

      while (start <= lastVisibleDate) {
        const key = start.toISOString().slice(0, 10);
        if (!map[key]) map[key] = [];
        map[key].push(application);
        start.setUTCDate(start.getUTCDate() + 1);
      }
    });

    return map;
  }, [calendarDays, leaveApplications]);

  const timesheetMap = useMemo(() => {
    const map = {};
    timesheetEntries.forEach(entry => {
      if (typeof entry.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) {
        return;
      }
      if (!map[entry.date]) map[entry.date] = [];
      map[entry.date].push(entry);
    });
    return map;
  }, [timesheetEntries]);

  const selectedDayHolidays = holidayMap[selectedDate] || [];
  const selectedDayApplications = leaveApplicationMap[selectedDate] || [];
  const selectedDayTimesheets = timesheetMap[selectedDate] || [];
  const goToPreviousMonth = () => {
    const date = new Date(currentYear, currentMonth - 1, 1);
    setCurrentMonth(date.getMonth());
    setCurrentYear(date.getFullYear());
    setSelectedHoliday(null);
  };

  const goToNextMonth = () => {
    const date = new Date(currentYear, currentMonth + 1, 1);
    setCurrentMonth(date.getMonth());
    setCurrentYear(date.getFullYear());
    setSelectedHoliday(null);
  };

  const goToToday = () => {
    setCurrentMonth(today.getMonth());
    setCurrentYear(today.getFullYear());
    setSelectedDate(dateKey(today));
    setSelectedHoliday(null);
  };

  const openAddModal = (date = selectedDate) => {
    setShowDatePopup(false);
    setEditingId(null);
    setForm({
      name: "",
      date,
      type: "National",
      description: ""
    });
    setError("");
    setShowModal(true);
  };

  const openEditModal = holiday => {
    setShowDatePopup(false);
    setEditingId(holiday.id);
    setForm({
      name: holiday.name,
      date: holiday.date,
      type: holiday.type,
      description: holiday.description || ""
    });
    setError("");
    setShowModal(true);
  };

  const saveHoliday = event => {
    event.preventDefault();

    if (!form.name.trim() || !form.date) {
      setError("Please enter a holiday name and date.");
      return;
    }

    const duplicate = holidays.some(item =>
      item.date === form.date &&
      item.id !== editingId &&
      item.name.toLowerCase() === form.name.trim().toLowerCase()
    );

    if (duplicate) {
      setError("This holiday already exists on this date.");
      return;
    }

    if (editingId !== null) {
      setHolidays(previous =>
        previous.map(item =>
          item.id === editingId
            ? { ...item, ...form, name: form.name.trim() }
            : item
        )
      );
    } else {
      const newHoliday = {
        id: Date.now(),
        ...form,
        name: form.name.trim()
      };
      setHolidays(previous => [...previous, newHoliday]);
    }

    const date = new Date(`${form.date}T00:00:00`);
    setCurrentMonth(date.getMonth());
    setCurrentYear(date.getFullYear());
    setSelectedDate(form.date);
    setSelectedHoliday(null);
    setShowModal(false);
  };

  const deleteHoliday = id => {
    setHolidays(previous => previous.filter(item => item.id !== id));
    setSelectedHoliday(null);
  };

  const selectDay = date => {
    setSelectedDate(dateKey(date));
    setSelectedHoliday(null);
    setShowDatePopup(true);
  };

  const monthName = new Date(
    currentYear,
    currentMonth
  ).toLocaleDateString("en-IN", { month: "long" });

  return (
    <div className="holidays-page">
      <header className="calendar-page-header">
        <h1>Calendar</h1>
      </header>

      <div className="holiday-calendar-layout">

        <section className="holiday-calendar-card">

          <div className="calendar-toolbar">
            <div className="calendar-month-title">
              <h2>{monthName} {currentYear}</h2>
            </div>

            <div className="calendar-toolbar-actions">
              {isAdmin && (
                <button className="holiday-add-btn" onClick={() => openAddModal()}>
                  <Plus size={15} />
                  Add Holiday
                </button>
              )}
              <div className="calendar-navigation">
                <button onClick={goToToday} className="today-btn">
                  Today
                </button>
                <button onClick={goToPreviousMonth} title="Previous month">
                  <ChevronLeft size={18} />
                </button>
                <button onClick={goToNextMonth} title="Next month">
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          </div>

          {calendarError && (
            <p className="calendar-error" role="alert">{calendarError}</p>
          )}
          {timesheetError && (
            <p className="calendar-error" role="alert">{timesheetError}</p>
          )}

          <div className="calendar-legend">
            <span><i className="legend-dot holiday" /> Holiday</span>
            <span><i className="legend-dot leave-application" /> Leave</span>
            <span><i className="legend-dot timesheet" /> Timesheet</span>
          </div>

          <div className="full-calendar">

            <div className="calendar-weekdays">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => (
                <div key={day}>{day}</div>
              ))}
            </div>

            <div
              className="calendar-grid"
              style={{
                gridTemplateRows: `repeat(${calendarCells.length / 7}, minmax(0, 1fr))`
              }}
            >
              {calendarCells.map((date, index) => {
                if (!date) {
                  return (
                    <div
                      key={`blank-${index}`}
                      className="calendar-day blank-day"
                      aria-hidden="true"
                    />
                  );
                }

                const key = dateKey(date);
                const isToday = key === dateKey(today);
                const isSelected = key === selectedDate;
                const dayHolidays = holidayMap[key] || [];
                const dayApplications = leaveApplicationMap[key] || [];
                const dayTimesheets = timesheetMap[key] || [];

                return (
                  <div
                    key={index}
                    className={[
                      "calendar-day",
                      isToday ? "today" : "",
                      isSelected ? "selected-day" : ""
                    ].join(" ")}
                    onClick={() => selectDay(date)}
                    onDoubleClick={isAdmin ? () => openAddModal(key) : undefined}
                  >
                    <div className="calendar-day-top">
                      <span className="calendar-day-number">
                        {date.getDate()}
                      </span>
                      {isToday && <span className="today-label">Today</span>}
                    </div>

                    <div className="calendar-day-events">
                      {dayHolidays.map(holiday => (
                        <button
                          key={holiday.id}
                          className="holiday-event"
                          title={`${holiday.name} · ${holiday.type}`}
                          onClick={event => {
                            event.stopPropagation();
                            selectDay(date);
                            setSelectedHoliday(holiday);
                          }}
                        >
                          <span>{holiday.name}</span>
                        </button>
                      ))}

                      {dayApplications.map(application => (
                        <button
                          key={`${application.id}-${key}`}
                          className={`leave-event ${getLeaveStatusClass(application.status)}`}
                          title={`${application.employeeName} · ${application.type} · ${application.status} · ${formatDate(application.from)} – ${formatDate(application.to)}`}
                          onClick={event => {
                            event.stopPropagation();
                            selectDay(date);
                          }}
                        >
                          <span>
                            {isAdmin
                              ? `${application.employeeName} · ${application.type}`
                              : application.type}
                          </span>
                          <span className="leave-event-status">
                            {application.status}
                          </span>
                        </button>
                      ))}

                      {dayTimesheets.map(entry => (
                        <button
                          key={entry.id}
                          className="timesheet-event"
                          title={`${entry.project} · ${entry.task} · ${entry.hours} hours · ${entry.status}`}
                          onClick={event => {
                            event.stopPropagation();
                            selectDay(date);
                          }}
                        >
                          <span>{entry.project || "Timesheet"}</span>
                          <span className="timesheet-event-hours">{entry.hours}h</span>
                        </button>
                      ))}
                    </div>

                    {isAdmin && (
                      <button
                        className="calendar-add-day"
                        title="Add holiday"
                        onClick={event => {
                          event.stopPropagation();
                          openAddModal(key);
                        }}
                      >
                        <Plus size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

        </section>

      </div>

      {showDatePopup && (
        <div
          className="calendar-date-overlay"
          onClick={() => setShowDatePopup(false)}
        >
          <section
            className="calendar-date-popup"
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-date-popup-title"
            onClick={event => event.stopPropagation()}
          >
            <header className="calendar-date-popup-header">
              <div>
                <span className="side-eyebrow">SELECTED DATE</span>
                <h2 id="calendar-date-popup-title">{formatDate(selectedDate)}</h2>
              </div>
              <button
                type="button"
                className="calendar-date-popup-close"
                aria-label="Close date details"
                onClick={() => setShowDatePopup(false)}
              >
                <X size={19} />
              </button>
            </header>

            <div className="calendar-date-popup-content">
              {selectedDayHolidays.length > 0 && (
                <section className="popup-calendar-section">
                  <span className="side-eyebrow">HOLIDAYS</span>
                  {selectedDayHolidays.map(item => (
                    <button
                      key={item.id}
                      className="side-holiday-item"
                      title={`${item.name} · ${item.type}`}
                      onClick={() => setSelectedHoliday(item)}
                    >
                      <span className={`legend-dot ${item.type.toLowerCase()}`} />
                      <span>{item.name}</span>
                      <ChevronRight size={14} />
                    </button>
                  ))}
                </section>
              )}

              {selectedHoliday && (
                <div className="selected-holiday-detail">
                  <span className={`holiday-type-pill ${selectedHoliday.type.toLowerCase()}`}>
                    {selectedHoliday.type}
                  </span>
                  <h4>{selectedHoliday.name}</h4>
                  <p>{selectedHoliday.description || "Organization holiday."}</p>
                  {isAdmin && (
                    <div className="selected-holiday-actions">
                      <button onClick={() => openEditModal(selectedHoliday)}>
                        <Pencil size={14} /> Edit
                      </button>
                      <button onClick={() => deleteHoliday(selectedHoliday.id)}>
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  )}
                </div>
              )}

              {selectedDayApplications.length > 0 && (
                <section className="selected-leave-list popup-calendar-section">
                  <span className="side-eyebrow">
                    LEAVE APPLICATIONS ({selectedDayApplications.length})
                  </span>
                  {selectedDayApplications.map(application => (
                    <div
                      className="selected-leave-item"
                      key={`${application.id}-${selectedDate}`}
                    >
                      <div className="selected-leave-info">
                        <strong title={isAdmin ? application.employeeName : application.type}>
                          {isAdmin ? application.employeeName : application.type}
                        </strong>
                        <span>{isAdmin ? application.type : "Leave dates"}</span>
                        <small>
                          {formatDate(application.from)} – {formatDate(application.to)}
                        </small>
                      </div>
                      <span className={`leave-status-pill ${getLeaveStatusClass(application.status)}`}>
                        {application.status}
                      </span>
                    </div>
                  ))}
                </section>
              )}

              {selectedDayTimesheets.length > 0 && (
                <section className="selected-timesheet-list popup-calendar-section">
                  <span className="side-eyebrow">
                    TIMESHEETS ({selectedDayTimesheets.length})
                  </span>
                  {selectedDayTimesheets.map(entry => (
                    <div className="selected-timesheet-item" key={entry.id}>
                      <div className="selected-leave-info">
                        <strong title={entry.project || "Timesheet"}>
                          {entry.project || "Timesheet"}
                        </strong>
                        <span title={entry.task}>{entry.task}</span>
                        <small>{entry.hours} hours · {entry.status}</small>
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {(leaveLoading || timesheetLoading) && (
                <p className="selected-date-status">Loading calendar entries...</p>
              )}

              {!leaveLoading &&
                !timesheetLoading &&
                !calendarError &&
                !timesheetError &&
                selectedDayHolidays.length === 0 &&
                selectedDayApplications.length === 0 &&
                selectedDayTimesheets.length === 0 && (
                  <p className="selected-date-status">
                    No holiday, leave, or timesheet on this date.
                  </p>
                )}

              {calendarError && <p className="calendar-error" role="alert">{calendarError}</p>}
              {timesheetError && <p className="calendar-error" role="alert">{timesheetError}</p>}

              {isAdmin && (
                <button
                  className="side-add-btn"
                  onClick={() => openAddModal(selectedDate)}
                >
                  <Plus size={14} /> Add holiday
                </button>
              )}

              <section className="popup-calendar-section popup-upcoming-section">
                <span className="side-eyebrow">UPCOMING HOLIDAYS</span>
                {upcomingHolidays.length ? upcomingHolidays.map(item => (
                  <button
                    key={item.id}
                    className="upcoming-item"
                    title={`${item.name} · ${item.type} · ${formatDate(item.date)}`}
                    onClick={() => {
                      const date = new Date(`${item.date}T00:00:00`);
                      setCurrentMonth(date.getMonth());
                      setCurrentYear(date.getFullYear());
                      setSelectedDate(item.date);
                      setSelectedHoliday(item);
                    }}
                  >
                    <div className="upcoming-date">
                      <strong>{new Date(`${item.date}T00:00:00`).getDate()}</strong>
                      <span>
                        {new Date(`${item.date}T00:00:00`).toLocaleDateString("en-IN", {
                          month: "short"
                        })}
                      </span>
                    </div>
                    <div className="upcoming-info">
                      <strong>{item.name}</strong>
                      <span>{item.type}</span>
                    </div>
                    <ChevronRight size={14} />
                  </button>
                )) : (
                  <p className="no-upcoming">No upcoming holidays.</p>
                )}
              </section>
            </div>
          </section>
        </div>
      )}

      {isAdmin && showModal && (
        <div className="holiday-modal-overlay" onClick={() => setShowModal(false)}>
          <form
            className="holiday-modal"
            onSubmit={saveHoliday}
            onClick={event => event.stopPropagation()}
          >
            <div className="holiday-modal-header">
              <div>
                <h2>{editingId !== null ? "Edit Holiday" : "Add Holiday"}</h2>
                <p>Enter the holiday information below.</p>
              </div>
              <button type="button" onClick={() => setShowModal(false)}>
                <X size={19} />
              </button>
            </div>

            <label>Holiday Name</label>
            <input
              value={form.name}
              onChange={event => setForm({ ...form, name: event.target.value })}
              placeholder="e.g. Independence Day"
              autoFocus
            />

            <label>Holiday Date</label>
            <input
              type="date"
              value={form.date}
              onChange={event => setForm({ ...form, date: event.target.value })}
            />

            <label>Holiday Type</label>
            <select
              value={form.type}
              onChange={event => setForm({ ...form, type: event.target.value })}
            >
              <option value="National">National Holiday</option>
              <option value="Festival">Festival</option>
              <option value="Company">Company Holiday</option>
            </select>

            <label>Description (Optional)</label>
            <textarea
              rows="3"
              value={form.description}
              onChange={event => setForm({
                ...form,
                description: event.target.value
              })}
              placeholder="Add a short description..."
            />

            {error && <p className="holiday-form-error">{error}</p>}

            <div className="holiday-modal-actions">
              <button
                type="button"
                className="holiday-cancel-btn"
                onClick={() => setShowModal(false)}
              >
                Cancel
              </button>
              <button type="submit" className="holiday-save-btn">
                {editingId !== null ? "Save Changes" : "Add Holiday"}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}
