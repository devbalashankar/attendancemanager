-- Insert Active Semester
INSERT INTO semesters (semester_id, academic_year, semester_name, section_name, is_active)
VALUES (1, '2026-27', 'Semester IV-I', 'EEE Section', TRUE)
ON CONFLICT (academic_year, semester_name, section_name) DO UPDATE SET is_active = TRUE;

-- Insert Admin Account (Username: admin1026, Placeholder hash is replaced by backend runtime script)
INSERT INTO students (roll_number, name, password_hash, role, password_changed, semester_id)
VALUES ('admin1026', 'System Administrator', '__ADMIN_PASSWORD_HASH__', 'Admin', TRUE, 1)
ON CONFLICT (roll_number) DO NOTHING;

-- Insert 2 Class Representatives (CRs)
-- CR-1 is 24021A0236, CR-2 is 24021A0219
INSERT INTO students (roll_number, name, password_hash, role, password_changed, semester_id)
VALUES 
('24021A0236', 'Jahnavi Joshi', '__STUDENT_PASSWORD_HASH__', 'CR', FALSE, 1),
('24021A0219', 'Tejaswi Rao', '__STUDENT_PASSWORD_HASH__', 'CR', FALSE, 1)
ON CONFLICT (roll_number) DO NOTHING;

-- Insert Standard classmates, lateral entries, and readmitted students (total 49 entries including admin)
-- Excluded roll numbers: 222, 223, 224, 228, 231, 243, 247, 248, 249, 250, 251, 252, 253
INSERT INTO students (roll_number, name, password_hash, role, password_changed, semester_id)
VALUES
-- Standard classmates (role is Student)
('24021A0201', 'Aniket Sharma', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0202', 'Bhavana Reddy', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0203', 'Chaitanya Varma', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0204', 'Divya Teja', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0205', 'Eshwar Prasad', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0206', 'Farooq Ahmed', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0207', 'Ganesh Kumar', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0208', 'Harini Rao', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0209', 'Imran Khan', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0210', 'Jagadish Chandra', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0211', 'Karthik Raja', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0212', 'Likhitha Sri', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0213', 'Manoj Kumar', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0214', 'Nikhitha Goud', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0215', 'Omkar Nath', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0216', 'Pranathi Sen', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0217', 'Rahul Verma', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0218', 'Sai Kiran', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0220', 'Uday Bhanu', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0221', 'Vijay Devarakonda', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0225', 'Vinay Kumar', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0226', 'Yashwanth Pal', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0227', 'Zoya Khan', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0229', 'Abdul Rahim', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0230', 'Balaji Naidu', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0232', 'Deepika Rani', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0233', 'Eshwari Bai', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0234', 'Goutham Krishna', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0235', 'Himabindu S.', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0237', 'Jithender Reddy', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0238', 'Kalyani Roy', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0239', 'Lokesh Kumar', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0240', 'Meenakshi Iyer', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0241', 'Nandini Sen', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0242', 'Omprakash Rao', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0244', 'Ramya Krishnan', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0245', 'Srinivas Murthy', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0246', 'Triveni Bhat', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0254', 'Yamini Krishnamurthy', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('24021A0255', 'Zeeshan Ali', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
-- Lateral Entries (25021A0256 to 260)
('25021A0256', 'Lateral Student A', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('25021A0257', 'Lateral Student B', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('25021A0258', 'Lateral Student C', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('25021A0259', 'Lateral Student D', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
('25021A0260', 'Lateral Student E', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1),
-- Readmitted student (displayed at last of list)
('23021A0245[RA]', 'Readmitted Student RA', '__STUDENT_PASSWORD_HASH__', 'Student', FALSE, 1)
ON CONFLICT (roll_number) DO NOTHING;

-- Insert Subjects in EXACT specified order
-- PE-1 and OE-1 split options
INSERT INTO subjects (subject_id, subject_name, subject_code, elective_type, semester_id, display_order)
VALUES
(1, 'Power Electronics', 'PE', 'Core', 1, 1),
(2, 'Microprocessors and Microcontrollers', 'MPMC', 'Core', 1, 2),
(3, 'Power System-II', 'PS-2', 'Core', 1, 3),
(4, 'PE-1 (Utilization of Electrical Energy)', 'PE-1-UEE', 'Professional Elective', 1, 4),
(5, 'PE-1 (Communication Systems)', 'PE-1-CS', 'Professional Elective', 1, 5),
(6, 'OE-1 (Option A)', 'OE-1-A', 'Open Elective', 1, 6),
(7, 'OE-1 (Option B)', 'OE-1-B', 'Open Elective', 1, 7),
(8, 'MPMC Lab', 'MPMC-LAB', 'Core', 1, 8),
(9, 'Control Systems and Simulation Lab', 'CSS-LAB', 'Core', 1, 9),
(10, 'Soft Skills', 'SS', 'Core', 1, 10),
(11, 'Design Thinking and Ideation Lab', 'DTIL', 'Core', 1, 11)
ON CONFLICT (subject_name, semester_id) DO UPDATE SET display_order = EXCLUDED.display_order;

-- Map Electives to Students (Split class in half for testing)
-- Odd Roll Numbers take UEE and Option A, Even Roll Numbers take CS and Option B
-- 23021A0245[RA] is mapped manually
INSERT INTO student_electives (roll_number, subject_id)
SELECT roll_number, 4 FROM students 
WHERE role != 'Admin' AND (substring(roll_number from '\d+$')::integer % 2 != 0) AND roll_number NOT LIKE '%[RA]%'
ON CONFLICT DO NOTHING;

INSERT INTO student_electives (roll_number, subject_id)
SELECT roll_number, 5 FROM students 
WHERE role != 'Admin' AND (substring(roll_number from '\d+$')::integer % 2 = 0) AND roll_number NOT LIKE '%[RA]%'
ON CONFLICT DO NOTHING;

INSERT INTO student_electives (roll_number, subject_id)
SELECT roll_number, 6 FROM students 
WHERE role != 'Admin' AND (substring(roll_number from '\d+$')::integer % 2 != 0) AND roll_number NOT LIKE '%[RA]%'
ON CONFLICT DO NOTHING;

INSERT INTO student_electives (roll_number, subject_id)
SELECT roll_number, 7 FROM students 
WHERE role != 'Admin' AND (substring(roll_number from '\d+$')::integer % 2 = 0) AND roll_number NOT LIKE '%[RA]%'
ON CONFLICT DO NOTHING;

-- Map readmitted student
INSERT INTO student_electives (roll_number, subject_id) VALUES ('23021A0245[RA]', 4) ON CONFLICT DO NOTHING;
INSERT INTO student_electives (roll_number, subject_id) VALUES ('23021A0245[RA]', 6) ON CONFLICT DO NOTHING;

-- Map all students to core subjects by default
-- Pre-populate mock attendance sessions for August 2026
INSERT INTO attendance_sessions (session_id, subject_id, date, marked_by)
VALUES
(1, 1, '2026-08-01', '24021A0236'),
(2, 1, '2026-08-03', '24021A0219'),
(3, 2, '2026-08-01', '24021A0236'),
(4, 3, '2026-08-02', '24021A0236'),
(5, 10, '2026-08-03', 'admin1026')
ON CONFLICT (subject_id, date) DO NOTHING;

-- Seed attendance entries: default everyone is present
INSERT INTO attendance (session_id, roll_number, status)
SELECT s.session_id, r.roll_number, 'Present'
FROM attendance_sessions s
CROSS JOIN students r
WHERE r.role != 'Admin'
ON CONFLICT (session_id, roll_number) DO NOTHING;

-- Absentees (realistic layout)
UPDATE attendance SET status = 'Absent' WHERE session_id = 1 AND roll_number IN ('24021A0205', '24021A0211', '24021A0227');
UPDATE attendance SET status = 'Absent' WHERE session_id = 2 AND roll_number IN ('24021A0205', '24021A0218', '24021A0235');
UPDATE attendance SET status = 'Absent' WHERE session_id = 3 AND roll_number IN ('24021A0206', '24021A0215', '25021A0258');
UPDATE attendance SET status = 'Absent' WHERE session_id = 4 AND roll_number IN ('24021A0205', '24021A0210', '23021A0245[RA]');
UPDATE attendance SET status = 'Absent' WHERE session_id = 5 AND roll_number IN ('24021A0236', '24021A0220', '25021A0260');

-- Pre-populate activity logs
INSERT INTO activity_logs (operator_roll_number, operator_name, role, action, details)
VALUES 
('admin1026', 'System Administrator', 'Admin', 'Admin logged in', '{"ip": "127.0.0.1"}'),
('admin1026', 'System Administrator', 'Admin', 'Preseeded system structure and 48 student accounts', '{"semester": "Semester IV-I"}'),
('24021A0236', 'Jahnavi Joshi', 'CR', 'Marked attendance', '{"subject": "Power Electronics", "date": "2026-08-01", "absentees_count": 3}'),
('24021A0219', 'Tejaswi Rao', 'CR', 'Marked attendance', '{"subject": "Power Electronics", "date": "2026-08-03", "absentees_count": 3}');
