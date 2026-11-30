import bcrypt from "bcrypt";
import { pool } from "./db.js";

async function seedEmployees() {
  try {
    const employees = [
      {
        id: "EMP001",
        name: "Hareesh Paladi",
        email: "hareesh@worksync.com",
        password: "123456",
        department: "IT",
        designation: "Java Developer",
        role: "EMPLOYEE",
        joiningDate: "2022-06-14",
        annual: 12,
        sick: 6,
        casual: 6
      },
      {
        id: "EMP002",
        name: "Rahul Kumar",
        email: "rahul@worksync.com",
        password: "123456",
        department: "Human Resources",
        designation: "HR Executive",
        role: "EMPLOYEE",
        joiningDate: "2023-02-10",
        annual: 15,
        sick: 6,
        casual: 5
      },
      {
        id: "EMP003",
        name: "Priya Sharma",
        email: "priya@worksync.com",
        password: "123456",
        department: "Finance",
        designation: "Accountant",
        role: "EMPLOYEE",
        joiningDate: "2024-01-15",
        annual: 10,
        sick: 6,
        casual: 4
      },
      {
        id: "ADM001",
        name: "Admin",
        email: "admin@worksync.com",
        password: "123456",
        department: "Administration",
        designation: "Administrator",
        role: "ADMIN",
        joiningDate: "2022-01-01",
        annual: 0,
        sick: 0,
        casual: 0
      }
    ];

    for (const employee of employees) {
      const hashedPassword = await bcrypt.hash(
        employee.password,
        10
      );

      await pool.execute(
        `INSERT INTO employees
        (
          employee_id,
          employee_name,
          email,
          password,
          department,
          designation,
          role,
          joining_date,
          annual_leave,
          sick_leave,
          casual_leave
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          employee_name = VALUES(employee_name),
          department = VALUES(department),
          designation = VALUES(designation),
          role = VALUES(role)`,
        [
          employee.id,
          employee.name,
          employee.email,
          hashedPassword,
          employee.department,
          employee.designation,
          employee.role,
          employee.joiningDate,
          employee.annual,
          employee.sick,
          employee.casual
        ]
      );
    }

    console.log("Employees inserted successfully");
  } catch (error) {
    console.error("Seed error:", error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

seedEmployees();