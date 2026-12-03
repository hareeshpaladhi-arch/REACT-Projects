import express from "express";
import requireAuth from "../middleware/requireAuth.js";
import { pool } from "../db.js";

const router = express.Router();

function getWeekDates() {
  const today = new Date();
  const monday = new Date(Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate()
  ));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));

  const nextMonday = new Date(monday);
  nextMonday.setUTCDate(nextMonday.getUTCDate() + 7);

  const formatDate = date => date.toISOString().slice(0, 10);
  const monthStart = new Date(Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    1
  ));
  const nextMonthStart = new Date(Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth() + 1,
    1
  ));

  return {
    start: formatDate(monday),
    end: formatDate(nextMonday),
    yearStart: `${today.getUTCFullYear()}-01-01`,
    nextYearStart: `${today.getUTCFullYear() + 1}-01-01`,
    monthStart: formatDate(monthStart),
    nextMonthStart: formatDate(nextMonthStart),
    monthDays: new Date(Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth() + 1,
      0
    )).getUTCDate(),
  };
}

function getLeaveCategory(type) {
  const normalizedType = String(type).toLowerCase();

  if (normalizedType.includes("sick")) return "sick";
  if (normalizedType.includes("casual")) return "casual";
  if (
    normalizedType.includes("annual") ||
    normalizedType.includes("earned")
  ) {
    return "annual";
  }

  return null;
}

router.get("/", requireAuth, async (request, response) => {
  try {
    const [employees] = await pool.execute(
      `SELECT employee_id, employee_name, email,
              annual_leave, sick_leave, casual_leave
       FROM employees
       WHERE employee_id = ?
       LIMIT 1`,
      [request.auth.employeeId]
    );

    if (employees.length === 0) {
      return response.status(404).json({ message: "Employee not found" });
    }

    const employee = employees[0];
    const dates = getWeekDates();
    const employeeKeys = [
      employee.employee_id,
      employee.email,
      employee.employee_name,
    ];
    const [
      leaveRows,
      timesheetRows,
      monthlyTimesheetRows,
      yearlyTimesheetRows,
      applicationRows,
      dailyApplicationRows,
      yearlyApplicationRows,
    ] = await Promise.all([
      pool.execute(
        `SELECT leave_type, SUM(total_days) AS used_days
         FROM employee_leave
         WHERE employee_username IN (?, ?, ?)
           AND UPPER(status) = 'APPROVED'
           AND from_date >= ?
           AND from_date < ?
         GROUP BY leave_type`,
        [
          ...employeeKeys,
          dates.yearStart,
          dates.nextYearStart,
        ]
      ),
      pool.execute(
        `SELECT DATE_FORMAT(work_date, '%Y-%m-%d') AS work_date,
                SUM(COALESCE(working_hours, 0)) AS hours
         FROM employee_timesheet
         WHERE employee_id = ?
           AND work_date >= ?
           AND work_date < ?
         GROUP BY work_date`,
        [employee.employee_id, dates.start, dates.end]
      ),
      pool.execute(
        `SELECT DATE_FORMAT(work_date, '%Y-%m-%d') AS work_date,
                SUM(COALESCE(working_hours, 0)) AS hours
         FROM employee_timesheet
         WHERE employee_id = ?
           AND work_date >= ?
           AND work_date < ?
         GROUP BY work_date
         ORDER BY work_date`,
        [employee.employee_id, dates.monthStart, dates.nextMonthStart]
      ),
      pool.execute(
        `SELECT YEAR(work_date) AS work_year,
                SUM(COALESCE(working_hours, 0)) AS hours
         FROM employee_timesheet
         WHERE employee_id = ?
           AND work_date IS NOT NULL
         GROUP BY YEAR(work_date)
         ORDER BY work_year`,
        [employee.employee_id]
      ),
      pool.execute(
        `SELECT UPPER(COALESCE(status, 'PENDING')) AS status,
                COUNT(*) AS request_count
         FROM employee_leave
         WHERE employee_username IN (?, ?, ?)
         GROUP BY UPPER(COALESCE(status, 'PENDING'))`,
        employeeKeys
      ),
      pool.execute(
        `SELECT DATE_FORMAT(
                  COALESCE(created_at, from_date), '%Y-%m-%d'
                ) AS request_date,
                COUNT(*) AS request_count
         FROM employee_leave
         WHERE employee_username IN (?, ?, ?)
           AND COALESCE(created_at, from_date) >= ?
           AND COALESCE(created_at, from_date) < ?
         GROUP BY DATE(COALESCE(created_at, from_date))
         ORDER BY request_date`,
        [...employeeKeys, dates.monthStart, dates.nextMonthStart]
      ),
      pool.execute(
        `SELECT YEAR(COALESCE(created_at, from_date)) AS request_year,
                COUNT(*) AS request_count
         FROM employee_leave
         WHERE employee_username IN (?, ?, ?)
           AND COALESCE(created_at, from_date) IS NOT NULL
         GROUP BY YEAR(COALESCE(created_at, from_date))
         ORDER BY request_year`,
        employeeKeys
      ),
    ]);

    const [approvedLeaves] = leaveRows;
    const [timesheetEntries] = timesheetRows;
    const [timesheetByDayRows] = monthlyTimesheetRows;
    const [timesheetByYearRows] = yearlyTimesheetRows;
    const [applicationRowsByStatus] = applicationRows;
    const [applicationsByDayRows] = dailyApplicationRows;
    const [applicationsByYearRows] = yearlyApplicationRows;
    const leaveUsedByCategory = { annual: 0, sick: 0, casual: 0 };
    const applicationCounts = {
      pending: 0,
      approved: 0,
      rejected: 0,
      cancelled: 0,
      other: 0,
    };

    for (const application of applicationRowsByStatus) {
      const status = String(application.status || "PENDING").toLowerCase();
      const category = status === "submitted" ? "pending" : status;
      const count = Number(application.request_count) || 0;
      applicationCounts[
        Object.prototype.hasOwnProperty.call(applicationCounts, category)
          ? category
          : "other"
      ] += count;
    }

    const totalApplications = Object.values(applicationCounts).reduce(
      (total, count) => total + count,
      0
    );
    const applicationStatusNames = {
      pending: "Pending",
      approved: "Approved",
      rejected: "Rejected",
      cancelled: "Cancelled",
      other: "Other",
    };
    const applicationsByStatus = Object.entries(applicationCounts)
      .filter(([, count]) => count > 0)
      .map(([status, count]) => ({
        name: applicationStatusNames[status],
        value: count,
      }));
    const dailyCounts = new Map(
      applicationsByDayRows.map(row => [
        row.request_date,
        Number(row.request_count) || 0,
      ])
    );
    const applicationsByDay = Array.from(
      { length: dates.monthDays },
      (_, index) => {
        const date = new Date(Date.UTC(
          Number(dates.monthStart.slice(0, 4)),
          Number(dates.monthStart.slice(5, 7)) - 1,
          index + 1
        )).toISOString().slice(0, 10);

        return {
          date,
          count: dailyCounts.get(date) || 0,
        };
      }
    );
    const applicationsByYear = applicationsByYearRows.map(row => ({
      year: Number(row.request_year),
      count: Number(row.request_count) || 0,
    }));
    const monthlyHoursByDate = new Map(
      timesheetByDayRows.map(row => [
        row.work_date,
        Number(row.hours) || 0,
      ])
    );
    const timesheetByDay = Array.from(
      { length: dates.monthDays },
      (_, index) => {
        const date = new Date(Date.UTC(
          Number(dates.monthStart.slice(0, 4)),
          Number(dates.monthStart.slice(5, 7)) - 1,
          index + 1
        )).toISOString().slice(0, 10);

        return {
          date,
          hours: monthlyHoursByDate.get(date) || 0,
        };
      }
    );
    const timesheetByYear = timesheetByYearRows.map(row => ({
      year: Number(row.work_year),
      hours: Number(row.hours) || 0,
    }));

    for (const leave of approvedLeaves) {
      const category = getLeaveCategory(leave.leave_type);
      if (category) {
        leaveUsedByCategory[category] += Number(leave.used_days) || 0;
      }
    }

    const categories = [
      {
        key: "annual",
        name: "Annual Leave",
        available: Number(employee.annual_leave) || 0,
      },
      {
        key: "sick",
        name: "Sick Leave",
        available: Number(employee.sick_leave) || 0,
      },
      {
        key: "casual",
        name: "Casual Leave",
        available: Number(employee.casual_leave) || 0,
      },
    ].map(category => ({
      ...category,
      used: leaveUsedByCategory[category.key],
      total: category.available + leaveUsedByCategory[category.key],
    }));

    const dailyHours = new Map(
      timesheetEntries.map(entry => [entry.work_date, Number(entry.hours) || 0])
    );
    const weekDays = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(`${dates.start}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + index);
      const dateString = date.toISOString().slice(0, 10);

      return {
        date: dateString,
        day: date.toLocaleDateString("en-US", {
          weekday: "short",
          timeZone: "UTC",
        }),
        hours: dailyHours.get(dateString) || 0,
      };
    });

    const availableLeave = categories.reduce(
      (total, category) => total + category.available,
      0
    );
    const approvedLeaveDays = categories.reduce(
      (total, category) => total + category.used,
      0
    );
    const weeklyHours = weekDays.reduce((total, day) => total + day.hours, 0);
    const loggedDays = weekDays.filter(day => day.hours > 0).length;

    response.json({
      timesheet: {
        weeklyHours,
        averageDailyHours: loggedDays ? weeklyHours / loggedDays : 0,
        days: weekDays,
        byDay: timesheetByDay,
        byYear: timesheetByYear,
      },
      leave: {
        totalAllocated: availableLeave + approvedLeaveDays,
        used: approvedLeaveDays,
        available: availableLeave,
        categories,
        applications: {
          total: totalApplications,
          pending: applicationCounts.pending,
          approved: applicationCounts.approved,
          rejected: applicationCounts.rejected,
          cancelled: applicationCounts.cancelled,
          byStatus: applicationsByStatus,
          byDay: applicationsByDay,
          byYear: applicationsByYear,
        },
      },
    });
  } catch (error) {
    console.error("Dashboard data error:", error);
    response.status(500).json({ message: "Unable to load dashboard data" });
  }
});

export default router;
