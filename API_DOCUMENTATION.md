# Attendance Management System - API Documentation

All routes (except `/api/auth/login` and `/api/admin/initialize-db`) require a JSON Web Token (JWT) sent in the HTTP `Authorization` header as a Bearer token:
```http
Authorization: Bearer <JWT_TOKEN>
```

---

## 1. Authentication Portals

### `POST /api/auth/login`
- **Description**: Authenticate a user (Admin, CR, or Student).
- **Public**: Yes
- **Request Body**:
  ```json
  {
    "rollNumber": "24021A0201",
    "password": "your_password"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "token": "eyJhbGciOiJIUzI1NiIsIn...",
    "user": {
      "rollNumber": "24021A0201",
      "name": "Aniket Sharma",
      "role": "CR",
      "passwordChanged": false,
      "semesterId": 1
    }
  }
  ```

### `POST /api/auth/change-password`
- **Description**: Allows the logged-in user to change their password. Forces password verification.
- **Requires Authentication**: Yes (Any Role)
- **Request Body**:
  ```json
  {
    "oldPassword": "default_password",
    "newPassword": "new_secure_password"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "message": "Password updated successfully."
  }
  ```

### `POST /api/auth/reset-password`
- **Description**: Reset a student's password to the system default `12345678`.
- **Requires Authentication**: Yes (Admin only)
- **Request Body**:
  ```json
  {
    "targetRollNumber": "24021A0205"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "message": "Password for student 24021A0205 has been reset to default '12345678'."
  }
  ```

---

## 2. Roster Management

### `GET /api/students`
- **Description**: Fetch all active students in the semester with their cumulative statistics.
- **Requires Authentication**: Yes (Admin or CR)
- **Response (200 OK)**:
  ```json
  [
    {
      "roll_number": "24021A0201",
      "name": "Aniket Sharma",
      "role": "CR",
      "password_changed": true,
      "semester_name": "Semester IV-I",
      "academic_year": "2026-27",
      "section_name": "EEE Section",
      "attendance_percentage": "87.50",
      "total_sessions": 8,
      "present_sessions": 7,
      "absent_sessions": 1
    }
  ]
  ```

### `POST /api/students`
- **Description**: Add a single new student to the active semester.
- **Requires Authentication**: Yes (Admin only)
- **Request Body**:
  ```json
  {
    "rollNumber": "24021A0210",
    "name": "Jahnavi Joshi",
    "role": "Student"
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "message": "Student 24021A0210 created successfully."
  }
  ```

### `PUT /api/students/:roll_number`
- **Description**: Edit an existing student's details or role.
- **Requires Authentication**: Yes (Admin only)
- **Request Body**:
  ```json
  {
    "name": "Jahnavi Joshi Edited",
    "role": "CR"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "message": "Student 24021A0210 updated successfully."
  }
  ```

### `DELETE /api/students/:roll_number`
- **Description**: Permanently delete a student and their associated logs.
- **Requires Authentication**: Yes (Admin only)
- **Response (200 OK)**:
  ```json
  {
    "message": "Student 24021A0210 removed successfully from the system."
  }
  ```

### `POST /api/students/import`
- **Description**: Bulk import students. Enrolls them in active core/elective slots.
- **Requires Authentication**: Yes (Admin only)
- **Request Body**:
  ```json
  {
    "studentsList": [
      { "rollNumber": "24021A0205", "name": "Eshwar Prasad" },
      { "rollNumber": "24021A0211", "name": "Karthik Raja" }
    ]
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "message": "Roster import completed. Imported: 2. Duplicates skipped: 0.",
    "duplicates": []
  }
  ```

---

## 3. Curriculum Configs

### `GET /api/subjects`
- **Description**: Fetch all subjects mapped to the active semester sorted by order index.
- **Requires Authentication**: Yes (Any Role)
- **Response (200 OK)**:
  ```json
  [
    {
      "subject_id": 1,
      "subject_name": "Power Electronics",
      "subject_code": "PE",
      "elective_type": "Core",
      "display_order": 1
    }
  ]
  ```

### `PUT /api/subjects/:subject_id`
- **Description**: Edit subject details (allows renaming electives and changing orders).
- **Requires Authentication**: Yes (Admin only)
- **Request Body**:
  ```json
  {
    "subjectName": "Professional Elective-I (Communication Systems)",
    "displayOrder": 4
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "message": "Subject updated successfully."
  }
  ```

---

## 4. Attendance Logger

### `GET /api/attendance/session`
- **Description**: Get the full class roster and their marked attendance status for a given subject on a specific date.
- **Requires Authentication**: Yes (Admin or CR)
- **Query Parameters**:
  - `subjectId` (e.g., `1`)
  - `date` (e.g., `2026-08-01`)
- **Response (200 OK)**:
  ```json
  {
    "sessionId": 4,
    "roster": [
      {
        "rollNumber": "24021A0201",
        "name": "Aniket Sharma",
        "status": "Present"
      },
      {
        "rollNumber": "24021A0205",
        "name": "Eshwar Prasad",
        "status": "Absent"
      }
    ]
  }
  ```

### `POST /api/attendance/mark`
- **Description**: Record a new session. Marks the provided roll numbers as `Absent` and all other active students as `Present`.
- **Requires Authentication**: Yes (Admin or CR)
- **Request Body**:
  ```json
  {
    "subjectId": 1,
    "date": "2026-08-01",
    "absentRollNumbers": ["24021A0205", "24021A0211"]
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "message": "Attendance for Power Electronics on 2026-08-01 saved. Present: 45, Absent: 2."
  }
  ```

### `PUT /api/attendance/correct`
- **Description**: Make individual updates to a student's status. Writes a detailed log to the audit trace.
- **Requires Authentication**: Yes (Admin or CR)
- **Request Body**:
  ```json
  {
    "sessionId": 4,
    "rollNumber": "24021A0205",
    "status": "Present"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "message": "Attendance for 24021A0205 corrected to Present."
  }
  ```

### `GET /api/attendance/student/:roll_number`
- **Description**: Returns detailed statistics, subject breakdown metrics, recovery stats, and history timeline for a specific student.
- **Requires Authentication**: Yes (Admin, CR, or the Student themselves)
- **Response (200 OK)**:
  ```json
  {
    "student": {
      "roll_number": "24021A0205",
      "name": "Eshwar Prasad",
      "semester_name": "Semester IV-I",
      "academic_year": "2026-27",
      "section_name": "EEE Section"
    },
    "overall": {
      "percentage": 57.14,
      "totalConducted": 7,
      "present": 4,
      "absent": 3,
      "classesTo75": 5
    },
    "subjects": [
      {
        "subject_id": 1,
        "subject_name": "Power Electronics",
        "subject_code": "PE",
        "elective_type": "Core",
        "total_conducted": 3,
        "present_count": 1,
        "absent_count": 2,
        "attendance_percentage": "33.33"
      }
    ],
    "timeline": [
      {
        "date": "2026-08-05T00:00:00.000Z",
        "subject_name": "Power Electronics",
        "subject_code": "PE",
        "status": "Present"
      }
    ]
  }
  ```

---

## 5. Reports & System Logs

### `GET /api/reports/class`
- **Description**: Fetches the attendance percentage matrix for all students.
- **Requires Authentication**: Yes (Admin or CR)
- **Response (200 OK)**:
  ```json
  {
    "subjects": [
      { "subject_id": 1, "subject_name": "Power Electronics", "subject_code": "PE" }
    ],
    "matrix": [
      {
        "rollNumber": "24021A0201",
        "name": "Aniket Sharma",
        "subjects": { "1": 100.00 },
        "overallPercentage": 100.00
      }
    ]
  }
  ```

### `GET /api/reports/low-attendance`
- **Description**: Fetch students below a specific percentage threshold.
- **Requires Authentication**: Yes (Admin only)
- **Query Parameters**:
  - `threshold` (defaults to `75.00`)
- **Response (200 OK)**:
  ```json
  [
    {
      "roll_number": "24021A0205",
      "name": "Eshwar Prasad",
      "overall_percentage": "57.14",
      "total_conducted": 7,
      "present_count": 4,
      "absent_count": 3
    }
  ]
  ```

### `GET /api/reports/analytics`
- **Description**: Fetch high-level statistics for Admin ERP dashboard widgets.
- **Requires Authentication**: Yes (Admin only)
- **Response (200 OK)**:
  ```json
  {
    "totalStudents": 47,
    "totalSubjects": 9,
    "classAverage": 90.58,
    "below75": 3,
    "below65": 1,
    "below50": 0,
    "trend": [
      { "date": "2026-08-01T00:00:00.000Z", "daily_avg": "92.55" }
    ],
    "subjectAverages": [
      { "subject_code": "PE", "subject_name": "Power Electronics", "subject_avg": "92.20" }
    ]
  }
  ```

### `GET /api/reports/logs`
- **Description**: Retrieve system audit logs.
- **Requires Authentication**: Yes (Admin only)
- **Response (200 OK)**:
  ```json
  [
    {
      "log_id": 12,
      "operator_roll_number": "admin",
      "operator_name": "System Administrator",
      "role": "Admin",
      "action": "Reset password for 24021A0205",
      "details": { "target": "24021A0205", "name": "Eshwar Prasad" },
      "timestamp": "2026-08-06T12:00:00.000Z"
    }
  ]
  ```

### `GET /api/reports/export`
- **Description**: Generates and serves a spreadsheet-friendly CSV download of the complete semester report.
- **Requires Authentication**: Yes (Admin or CR)
- **Response**: CSV attachment file stream.

---

## 6. System Setup

### `ALL /api/admin/initialize-db`
- **Description**: Programmatically creates database tables, relational references, indexes, and populates semester and Admin configurations.
- **Public**: Allowed if the `students` table does not exist or has 0 rows. Otherwise, requires query secret parameter: `?secret=INIT_SECRET` (which looks up `DB_INIT_SECRET` in env).
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Database tables created and seeded successfully..."
  }
  ```
