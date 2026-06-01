// ==========================================
// CLASS REPRESENTATIVE (CR) CONTROLLER MODULE
// ==========================================
window.crController = {
  subjects: [],
  activeRoster: [],
  activeSessionId: null,

  init() {
    console.log('CR controller initialized.');
    
    // Set default date for attendance entry to today
    const dateInput = document.getElementById('cr-mark-date');
    if (dateInput) {
      dateInput.value = new Date().toISOString().split('T')[0];
    }

    // Bind entry form submit listener
    const markForm = document.getElementById('cr-mark-form');
    if (markForm) {
      markForm.addEventListener('submit', (e) => this.handleMarkSubmit(e));
    }

    // Bind clear button listener
    const clearBtn = document.getElementById('cr-mark-clear-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => this.clearMarkForm());
    }

    // Bind fetch corrections button listener
    const fetchReviewBtn = document.getElementById('cr-review-fetch-btn');
    if (fetchReviewBtn) {
      fetchReviewBtn.addEventListener('click', () => this.fetchSessionRoster());
    }

    // Bind corrections student list search listener
    const searchReviewInput = document.getElementById('cr-review-student-search');
    if (searchReviewInput) {
      searchReviewInput.addEventListener('input', () => this.filterReviewRoster());
    }

    // Bind class list directory search listener
    const searchClassInput = document.getElementById('class-list-search');
    if (searchClassInput) {
      searchClassInput.addEventListener('input', () => this.filterClassRoster());
    }
  },

  // Load subject dropdown items for entry and review forms
  async loadSubjectsDropdowns() {
    this.subjects = await apiFetch('/subjects');
    if (this.subjects.error) return;

    const markSelect = document.getElementById('cr-mark-subject');
    const reviewSelect = document.getElementById('cr-review-subject');

    [markSelect, reviewSelect].forEach(select => {
      if (!select) return;
      
      // Preserve default first option
      const firstOpt = select.options[0];
      select.innerHTML = '';
      select.appendChild(firstOpt);

      this.subjects.forEach(sub => {
        const opt = document.createElement('option');
        opt.value = sub.subject_id;
        opt.textContent = `${sub.subject_name} (${sub.subject_code})`;
        select.appendChild(opt);
      });
    });
  },

  // Tab views triggers
  loadMarkView() {
    this.loadSubjectsDropdowns();
    this.clearMarkForm();
  },

  loadReviewView() {
    this.loadSubjectsDropdowns();
    
    // Set default review date to today
    const reviewDate = document.getElementById('cr-review-date');
    if (reviewDate && !reviewDate.value) {
      reviewDate.value = new Date().toISOString().split('T')[0];
    }
    
    document.getElementById('cr-review-table-wrapper').classList.add('hidden');
  },

  async loadClassList() {
    const listBody = document.getElementById('class-list-table-body');
    if (!listBody) return;

    listBody.innerHTML = '<tr><td colspan="5" class="text-center">Loading classmate list...</td></tr>';

    const students = await apiFetch('/students');
    if (students.error) {
      listBody.innerHTML = `<tr><td colspan="5" class="text-center color-danger">${students.error}</td></tr>`;
      return;
    }

    this.studentsCached = students;
    this.renderClassRoster(students);
  },

  // Renders structural list of students with boundary tags
  renderClassRoster(list) {
    const listBody = document.getElementById('class-list-table-body');
    if (!listBody) return;

    listBody.innerHTML = '';

    if (list.length === 0) {
      listBody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">No students found matching your criteria.</td></tr>';
      return;
    }

    list.forEach(student => {
      const row = document.createElement('tr');
      const pct = parseFloat(student.attendance_percentage);

      let statusBadge = `<span class="badge bg-green-fill">Secure</span>`;
      if (pct < 65.00) {
        statusBadge = `<span class="badge bg-red-fill">Detained Risk</span>`;
      } else if (pct < 75.00) {
        statusBadge = `<span class="badge bg-yellow-fill">Warning</span>`;
      }

      row.innerHTML = `
        <td class="font-monospace">${student.roll_number}</td>
        <td><strong>${student.name}</strong></td>
        <td><span class="badge bg-green-fill" style="background-color: ${student.role === 'CR' ? 'var(--warning)' : 'var(--primary)'}">${student.role}</span></td>
        <td>${statusBadge}</td>
        <td><strong class="${pct < 65.00 ? 'color-danger' : pct < 75.00 ? 'color-warning' : 'color-success'}">${pct.toFixed(2)}%</strong></td>
      `;

      listBody.appendChild(row);
    });
  },

  filterClassRoster() {
    const query = document.getElementById('class-list-search').value.toLowerCase().trim();
    if (!this.studentsCached) return;

    const filtered = this.studentsCached.filter(s => 
      s.name.toLowerCase().includes(query) || 
      s.roll_number.toLowerCase().includes(query)
    );

    this.renderClassRoster(filtered);
  },

  // Clear Mark Form reset
  clearMarkForm() {
    const markForm = document.getElementById('cr-mark-form');
    if (markForm) markForm.reset();
    
    const dateInput = document.getElementById('cr-mark-date');
    if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];

    const preview = document.getElementById('cr-mark-preview-box');
    if (preview) {
      preview.className = 'attendance-summary-preview';
      preview.textContent = 'Selected subject roster size: 0. Select parameters to review.';
    }
  },

  // Handle Mark Form submit (Save new session with absentees list)
  async handleMarkSubmit(e) {
    e.preventDefault();

    const subjectId = parseInt(document.getElementById('cr-mark-subject').value);
    const date = document.getElementById('cr-mark-date').value;
    const absenteesText = document.getElementById('cr-mark-absentees').value;

    if (!subjectId || !date) {
      alert('Please fill out all fields.');
      return;
    }

    // Parse absentees (comma or newline separated list)
    const absentRollNumbers = absenteesText
      .split(/[\n,]/)
      .map(r => r.trim().toUpperCase())
      .filter(r => r.length > 0);

    const response = await apiFetch('/attendance/mark', {
      method: 'POST',
      body: JSON.stringify({
        subjectId,
        date,
        absentRollNumbers
      })
    });

    if (response.error) {
      alert(`Error saving attendance: ${response.error}`);
      return;
    }

    alert(response.message);
    this.clearMarkForm();
  },

  // Fetch Session Roster details for Correction
  async fetchSessionRoster() {
    const subjectId = document.getElementById('cr-review-subject').value;
    const date = document.getElementById('cr-review-date').value;
    const tableWrapper = document.getElementById('cr-review-table-wrapper');

    if (!subjectId || !date) {
      alert('Please select both a subject and a date.');
      return;
    }

    tableWrapper.classList.add('hidden');

    const data = await apiFetch(`/attendance/session?subjectId=${subjectId}&date=${date}`);
    
    if (data.error) {
      alert(`Failed to fetch session: ${data.error}`);
      return;
    }

    this.activeRoster = data.roster;
    this.activeSessionId = data.sessionId;

    const sub = this.subjects.find(s => s.subject_id == subjectId);
    
    document.getElementById('cr-review-details-title').textContent = `${sub.subject_name} (${sub.subject_code}) - ${date}`;
    document.getElementById('cr-review-session-id').textContent = data.sessionId 
      ? `Session ID: ${data.sessionId}` 
      : 'Session ID: New Roster Instance';

    this.renderReviewRoster(this.activeRoster);
    tableWrapper.classList.remove('hidden');
  },

  // Render editable roster list
  renderReviewRoster(roster) {
    const tbody = document.getElementById('cr-review-table-body');
    if (!tbody) return;

    tbody.innerHTML = '';

    if (roster.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">No students enrolled in this course subject.</td></tr>';
      return;
    }

    roster.forEach(student => {
      const row = document.createElement('tr');
      const isPresent = student.status === 'Present';
      const isUnmarked = student.status === 'Unmarked';

      let statusBadge = `<span class="badge status-present">Present</span>`;
      if (student.status === 'Absent') {
        statusBadge = `<span class="badge status-absent">Absent</span>`;
      } else if (isUnmarked) {
        statusBadge = `<span class="badge">Unmarked</span>`;
      }

      row.innerHTML = `
        <td class="font-monospace">${student.rollNumber}</td>
        <td><strong>${student.name}</strong></td>
        <td id="status-col-${student.rollNumber}">${statusBadge}</td>
        <td>
          <button class="btn btn-secondary btn-block font-size-sm" id="btn-toggle-${student.rollNumber}" ${isUnmarked ? 'disabled' : ''}>
            ${isPresent ? 'Mark Absent' : 'Mark Present'}
          </button>
        </td>
      `;

      // Event listener for toggle corrections
      const toggleBtn = row.querySelector(`#btn-toggle-${student.rollNumber}`);
      if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
          const nextStatus = isPresent ? 'Absent' : 'Present';
          this.correctStudentStatus(student.rollNumber, nextStatus);
        });
      }

      tbody.appendChild(row);
    });
  },

  // Commit individual correction
  async correctStudentStatus(rollNumber, status) {
    if (!this.activeSessionId) {
      alert('Error: This session is unmarked. Please save standard attendance before modifying.');
      return;
    }

    const response = await apiFetch('/attendance/correct', {
      method: 'PUT',
      body: JSON.stringify({
        sessionId: this.activeSessionId,
        rollNumber,
        status
      })
    });

    if (response.error) {
      alert(`Correction failed: ${response.error}`);
      return;
    }

    // Success: update roster state locally
    const student = this.activeRoster.find(s => s.rollNumber === rollNumber);
    if (student) {
      student.status = status;
    }

    // Refresh display
    this.renderReviewRoster(this.activeRoster);
  },

  filterReviewRoster() {
    const query = document.getElementById('cr-review-student-search').value.toLowerCase().trim();
    if (!this.activeRoster) return;

    const filtered = this.activeRoster.filter(s => 
      s.name.toLowerCase().includes(query) || 
      s.rollNumber.toLowerCase().includes(query)
    );

    this.renderReviewRoster(filtered);
  }
};
