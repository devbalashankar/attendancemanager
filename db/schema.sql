-- Clean up existing tables
DROP TABLE IF EXISTS activity_logs CASCADE;
DROP TABLE IF EXISTS attendance CASCADE;
DROP TABLE IF EXISTS attendance_sessions CASCADE;
DROP TABLE IF EXISTS student_electives CASCADE;
DROP TABLE IF EXISTS subjects CASCADE;
DROP TABLE IF EXISTS students CASCADE;
DROP TABLE IF EXISTS semesters CASCADE;

-- 1. Semesters Table
CREATE TABLE semesters (
    semester_id SERIAL PRIMARY KEY,
    academic_year VARCHAR(15) NOT NULL, -- e.g. '2026-27'
    semester_name VARCHAR(30) NOT NULL, -- e.g. 'Semester IV-I'
    section_name VARCHAR(15) NOT NULL,  -- e.g. 'EEE Section'
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_semester_config UNIQUE (academic_year, semester_name, section_name)
);

-- 2. Students (Users) Table
CREATE TABLE students (
    roll_number VARCHAR(15) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(10) NOT NULL CHECK (role IN ('Admin', 'CR', 'Student')),
    password_changed BOOLEAN DEFAULT FALSE,
    semester_id INTEGER REFERENCES semesters(semester_id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Index for checking students in a specific semester quickly
CREATE INDEX idx_students_semester ON students(semester_id);

-- 3. Subjects Table
CREATE TABLE subjects (
    subject_id SERIAL PRIMARY KEY,
    subject_name VARCHAR(100) NOT NULL,
    subject_code VARCHAR(15),
    elective_type VARCHAR(25) DEFAULT 'Core' CHECK (elective_type IN ('Core', 'Professional Elective', 'Open Elective')),
    semester_id INTEGER REFERENCES semesters(semester_id) ON DELETE CASCADE,
    display_order INTEGER NOT NULL,
    CONSTRAINT unique_subject_name_sem UNIQUE (subject_name, semester_id)
);

-- 4. Student Electives Table (Enrolls students in elective subjects)
CREATE TABLE student_electives (
    roll_number VARCHAR(15) REFERENCES students(roll_number) ON DELETE CASCADE,
    subject_id INTEGER REFERENCES subjects(subject_id) ON DELETE CASCADE,
    PRIMARY KEY (roll_number, subject_id)
);

-- 5. Attendance Sessions Table
CREATE TABLE attendance_sessions (
    session_id SERIAL PRIMARY KEY,
    subject_id INTEGER REFERENCES subjects(subject_id) ON DELETE CASCADE,
    date DATE NOT NULL,
    marked_by VARCHAR(15) REFERENCES students(roll_number) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_subject_date UNIQUE (subject_id, date)
);

-- Index for searching sessions by date range
CREATE INDEX idx_sessions_date ON attendance_sessions(date);

-- 6. Attendance Table (Individual student marks per session)
CREATE TABLE attendance (
    attendance_id SERIAL PRIMARY KEY,
    session_id INTEGER REFERENCES attendance_sessions(session_id) ON DELETE CASCADE,
    roll_number VARCHAR(15) REFERENCES students(roll_number) ON DELETE CASCADE,
    status VARCHAR(10) NOT NULL CHECK (status IN ('Present', 'Absent')),
    CONSTRAINT unique_session_student UNIQUE (session_id, roll_number)
);

-- Indexes for statistics generation
CREATE INDEX idx_attendance_student ON attendance(roll_number);
CREATE INDEX idx_attendance_session ON attendance(session_id);
CREATE INDEX idx_attendance_status ON attendance(status);

-- 7. Activity Logs Table
CREATE TABLE activity_logs (
    log_id SERIAL PRIMARY KEY,
    operator_roll_number VARCHAR(15) NOT NULL,
    operator_name VARCHAR(100) NOT NULL,
    role VARCHAR(15) NOT NULL,
    action VARCHAR(255) NOT NULL,
    details JSONB,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Index for looking up action history
CREATE INDEX idx_logs_timestamp ON activity_logs(timestamp DESC);
