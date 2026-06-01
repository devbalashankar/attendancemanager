// ==========================================
// ADMINISTRATOR CONTROLLER MODULE
// ==========================================
window.adminController = {
  studentsCached: [],
  subjectsCached: [],
  trendChartInstance: null,
  subjectsChartInstance: null,

  init() {
    console.log('Admin controller initialized.');

    // 1. Bind student form submission
    const studentForm = document.getElementById('admin-student-form');
    if (studentForm) {
      studentForm.addEventListener('submit', (e) => this.handleStudentSubmit(e));
    }

    // 2. Bind student form cancel button
    const cancelBtn = document.getElementById('student-form-cancel-btn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => this.resetStudentForm());
    }

    // 3. Bind student search bar input
    const searchInput = document.getElementById('admin-student-search');
    if (searchInput) {
      searchInput.addEventListener('input', () => this.filterStudentsList());
    }

    // 4. Bind bulk import modal buttons
    const importBtn = document.getElementById('admin-bulk-import-btn');
    const importClose = document.getElementById('bulk-import-close-btn');
    const importCancel = document.getElementById('bulk-import-cancel-btn');
    const importSubmit = document.getElementById('bulk-import-submit-btn');
    const modalBackdrop = document.getElementById('bulk-import-modal');

    const openModal = () => {
      document.getElementById('bulk-csv-input').value = '';
      if (modalBackdrop) modalBackdrop.classList.remove('hidden');
    };
    const closeModal = () => {
      if (modalBackdrop) modalBackdrop.classList.add('hidden');
    };

    if (importBtn) importBtn.addEventListener('click', openModal);
    if (importClose) importClose.addEventListener('click', closeModal);
    if (importCancel) importCancel.addEventListener('click', closeModal);
    if (importSubmit) importSubmit.addEventListener('click', () => this.handleBulkImport());
    
    if (modalBackdrop) {
      modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop) closeModal();
      });
    }

    // 5. Download template CSV
    const downloadTemplateBtn = document.getElementById('btn-download-template');
    if (downloadTemplateBtn) {
      downloadTemplateBtn.addEventListener('click', () => this.downloadSampleCSV());
    }
  },

  // Load Admin Main Analytics Dashboard
  async loadDashboard() {
    const data = await apiFetch('/reports/analytics');
    if (data.error) {
      console.error(data.error);
      return;
    }

    // 1. Populate stats cards
    document.getElementById('admin-stat-students').textContent = data.totalStudents;
    document.getElementById('admin-stat-subjects').textContent = data.totalSubjects;
    document.getElementById('admin-stat-avg').textContent = `${data.classAverage.toFixed(2)}%`;
    document.getElementById('admin-stat-below65').textContent = data.below65;

    // 2. Bound summaries cards
    // Assuming bounds calculations return boundaries splits
    const total = data.totalStudents;
    document.getElementById('admin-bound-ok').textContent = total - data.below75;
    document.getElementById('admin-bound-warning').textContent = data.below75 - data.below65;
    document.getElementById('admin-bound-critical').textContent = data.below65;

    // 3. Render Chart.js Trend and Subject performance
    this.renderTrendChart(data.trend);
    this.renderSubjectsChart(data.subjectAverages);

    // 4. Render critical low attendance checklist roster
    this.loadLowAttendanceList();
  },

  // Low Attendance alert roster loader
  async loadLowAttendanceList() {
    const tbody = document.getElementById('admin-low-attendance-tbody');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="6" class="text-center">Loading warnings...</td></tr>';
    
    // Fetch students below 75%
    const data = await apiFetch('/reports/low-attendance?threshold=75');
    if (data.error) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center color-danger">${data.error}</td></tr>`;
      return;
    }

    tbody.innerHTML = '';

    if (data.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">All students have secure attendance levels! (>=75%)</td></tr>';
      return;
    }

    data.forEach(student => {
      const row = document.createElement('tr');
      const pct = parseFloat(student.overall_percentage);
      
      let badge = `<span class="badge bg-yellow-fill">Warning</span>`;
      if (pct < 65.00) {
        badge = `<span class="badge bg-red-fill">Detained Risk</span>`;
      }

      row.innerHTML = `
        <td class="font-monospace">${student.roll_number}</td>
        <td><strong>${student.name}</strong></td>
        <td>${student.present_count}</td>
        <td>${student.total_conducted}</td>
        <td><strong class="${pct < 65.00 ? 'color-danger' : 'color-warning'}">${pct.toFixed(2)}%</strong></td>
        <td>${badge}</td>
      `;
      tbody.appendChild(row);
    });
  },

  // Render Daily Attendance average charts (Line graph)
  renderTrendChart(trendData) {
    const ctx = document.getElementById('admin-trend-chart').getContext('2d');
    if (!ctx) return;

    if (this.trendChartInstance) {
      this.trendChartInstance.destroy();
    }

    // Format trend labels and points
    const labels = trendData.map(d => {
      const date = new Date(d.date);
      return String(date.getDate()).padStart(2, '0') + '/' + String(date.getMonth() + 1).padStart(2, '0');
    });
    
    const dataPoints = trendData.map(d => parseFloat(d.daily_avg));

    this.trendChartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [{
          label: 'Class Daily Average (%)',
          data: dataPoints,
          borderColor: '#1a56db',
          backgroundColor: 'rgba(26, 86, 219, 0.05)',
          borderWidth: 2,
          fill: true,
          tension: 0.3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            min: 0,
            max: 100,
            grid: { color: 'rgba(0,0,0,0.05)' }
          },
          x: { grid: { display: false } }
        }
      }
    });
  },

  // Render Subject wise averages charts (Bar graph)
  renderSubjectsChart(subjAverages) {
    const ctx = document.getElementById('admin-subjects-chart').getContext('2d');
    if (!ctx) return;

    if (this.subjectsChartInstance) {
      this.subjectsChartInstance.destroy();
    }

    const labels = subjAverages.map(s => s.subject_code);
    const dataPoints = subjAverages.map(s => parseFloat(s.subject_avg));

    this.subjectsChartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: 'Course Average (%)',
          data: dataPoints,
          backgroundColor: '#3b82f6',
          borderRadius: 4,
          maxBarThickness: 35
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            min: 0,
            max: 100,
            grid: { color: 'rgba(0,0,0,0.05)' }
          },
          x: { grid: { display: false } }
        }
      }
    });
  },

  // MANAGE STUDENTS TAB
  async loadStudentsTab() {
    this.resetStudentForm();
    
    const tbody = document.getElementById('admin-students-table-body');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="6" class="text-center">Loading database records...</td></tr>';

    const data = await apiFetch('/students');
    if (data.error) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center color-danger">${data.error}</td></tr>`;
      return;
    }

    this.studentsCached = data;
    this.renderStudentsList(data);
  },

  renderStudentsList(list) {
    const tbody = document.getElementById('admin-students-table-body');
    if (!tbody) return;

    tbody.innerHTML = '';

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">No students found.</td></tr>';
      return;
    }

    list.forEach(student => {
      const row = document.createElement('tr');
      const pct = parseFloat(student.attendance_percentage);

      row.innerHTML = `
        <td class="font-monospace">${student.roll_number}</td>
        <td><strong>${student.name}</strong></td>
        <td><span class="badge ${student.role === 'CR' ? 'bg-yellow-fill' : 'bg-green-fill'}">${student.role}</span></td>
        <td><span class="badge">${student.password_changed ? 'Verified' : 'Default Pass'}</span></td>
        <td><strong class="${pct < 65.00 ? 'color-danger' : pct < 75.00 ? 'color-warning' : 'color-success'}">${pct.toFixed(2)}%</strong></td>
        <td>
          <button class="btn btn-secondary font-size-sm py-1 px-2" onclick="window.adminController.loadEditStudent('${student.roll_number}')">Edit</button>
          <button class="btn btn-outline-primary font-size-sm py-1 px-2" onclick="window.adminController.resetPassword('${student.roll_number}')">Reset Pass</button>
          <button class="btn btn-danger font-size-sm py-1 px-2" onclick="window.adminController.deleteStudent('${student.roll_number}')">Delete</button>
        </td>
      `;

      tbody.appendChild(row);
    });
  },

  filterStudentsList() {
    const query = document.getElementById('admin-student-search').value.toLowerCase().trim();
    if (!this.studentsCached) return;

    const filtered = this.studentsCached.filter(s => 
      s.name.toLowerCase().includes(query) || 
      s.roll_number.toLowerCase().includes(query)
    );

    this.renderStudentsList(filtered);
  },

  resetStudentForm() {
    const form = document.getElementById('admin-student-form');
    if (form) form.reset();

    // Reset elective radios to defaults
    const defaultPeRadio = document.querySelector('input[name="student-pe-elective"][value="4"]');
    const defaultOeRadio = document.querySelector('input[name="student-oe-elective"][value="6"]');
    if (defaultPeRadio) defaultPeRadio.checked = true;
    if (defaultOeRadio) defaultOeRadio.checked = true;

    document.getElementById('student-form-mode').value = 'add';
    document.getElementById('student-roll').disabled = false;
    document.getElementById('student-form-title').textContent = '➕ Add New Student';
    document.getElementById('student-form-submit-btn').textContent = 'Save Student';
    document.getElementById('student-form-cancel-btn').classList.add('hidden');
    
    const alertEl = document.getElementById('student-form-alert');
    if (alertEl) alertEl.classList.add('hidden');
  },

  loadEditStudent(rollNumber) {
    const student = this.studentsCached.find(s => s.roll_number === rollNumber);
    if (!student) return;

    document.getElementById('student-form-mode').value = 'edit';
    
    const rollInput = document.getElementById('student-roll');
    rollInput.value = student.roll_number;
    rollInput.disabled = true; // Prevent key changes during edit

    document.getElementById('student-name').value = student.name;
    document.getElementById('student-role').value = student.role;

    // Pre-check student electives checkboxes based on returned array from query
    if (student.electives && Array.isArray(student.electives)) {
      student.electives.forEach(id => {
        const radio = document.querySelector(`input[name="student-pe-elective"][value="${id}"]`) ||
                      document.querySelector(`input[name="student-oe-elective"][value="${id}"]`);
        if (radio) radio.checked = true;
      });
    }

    document.getElementById('student-form-title').textContent = `✏️ Edit Student ${student.roll_number}`;
    document.getElementById('student-form-submit-btn').textContent = 'Update Student';
    document.getElementById('student-form-cancel-btn').classList.remove('hidden');

    // Scroll form into view for mobiles
    document.getElementById('student-form-card').scrollIntoView({ behavior: 'smooth' });
  },

  // Save student (Add / Edit)
  async handleStudentSubmit(e) {
    e.preventDefault();

    const mode = document.getElementById('student-form-mode').value;
    const rollNumber = document.getElementById('student-roll').value;
    const name = document.getElementById('student-name').value;
    const role = document.getElementById('student-role').value;
    
    // Get elective selections
    const peElective = document.querySelector('input[name="student-pe-elective"]:checked').value;
    const oeElective = document.querySelector('input[name="student-oe-elective"]:checked').value;
    
    const alertEl = document.getElementById('student-form-alert');
    alertEl.classList.add('hidden');

    let response;

    if (mode === 'add') {
      response = await apiFetch('/students', {
        method: 'POST',
        body: JSON.stringify({ rollNumber, name, role, peElective, oeElective })
      });
    } else {
      // Edit mode
      response = await apiFetch(`/students/${rollNumber}`, {
        method: 'PUT',
        body: JSON.stringify({ name, role, peElective, oeElective })
      });
    }

    if (response.error) {
      alertEl.textContent = response.error;
      alertEl.className = 'alert alert-danger mt-3';
      alertEl.classList.remove('hidden');
      return;
    }

    // Success alert
    alert(response.message);
    this.loadStudentsTab();
  },

  // Reset target user password
  async resetPassword(rollNumber) {
    const confirmReset = confirm(`Are you sure you want to reset password for student ${rollNumber} to default '12345678'?`);
    if (!confirmReset) return;

    const data = await apiFetch('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ targetRollNumber: rollNumber })
    });

    if (data.error) {
      alert(`Reset failed: ${data.error}`);
      return;
    }

    alert(data.message);
    this.loadStudentsTab();
  },

  // Delete target student
  async deleteStudent(rollNumber) {
    const confirmDelete = confirm(`WARNING: Are you sure you want to delete student ${rollNumber}? This will erase all their attendance records and cannot be undone.`);
    if (!confirmDelete) return;

    const data = await apiFetch(`/students/${rollNumber}`, {
      method: 'DELETE'
    });

    if (data.error) {
      alert(`Deletion failed: ${data.error}`);
      return;
    }

    alert(data.message);
    this.loadStudentsTab();
  },

  // Bulk import parser (CSV string)
  async handleBulkImport() {
    const text = document.getElementById('bulk-csv-input').value.trim();
    if (!text) {
      alert('Please paste some CSV data.');
      return;
    }

    const lines = text.split('\n');
    const studentsList = [];
    let headersChecked = false;

    for (const line of lines) {
      const cells = line.split(',').map(c => c.trim());
      if (cells.length < 2) continue;

      const roll = cells[0];
      const name = cells[1];

      // Ignore standard header row
      if (!headersChecked && (roll.toLowerCase().includes('roll') || name.toLowerCase().includes('name'))) {
        headersChecked = true;
        continue;
      }
      headersChecked = true;

      if (roll && name) {
        studentsList.push({ rollNumber: roll, name });
      }
    }

    if (studentsList.length === 0) {
      alert('No valid student rows detected. Please check formatting guidelines.');
      return;
    }

    const response = await apiFetch('/students/import', {
      method: 'POST',
      body: JSON.stringify({ studentsList })
    });

    if (response.error) {
      alert(`Bulk Import failed: ${response.error}`);
      return;
    }

    alert(response.message);
    document.getElementById('bulk-import-modal').classList.add('hidden');
    this.loadStudentsTab();
  },

  // Download locally generated sample CSV template
  downloadSampleCSV() {
    const csvContent = 'Roll Number,Student Name\n24021A0201,Aniket Sharma\n24021A0202,Bhavana Reddy\n24021A0225,Vinay Kumar\n24021A0229,Abdul Rahim\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'Class_Roster_Template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },

  // CONFIGURE SUBJECTS TAB
  async loadSubjectsTab() {
    const tbody = document.getElementById('admin-subjects-table-body');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" class="text-center">Loading subjects config...</td></tr>';

    const data = await apiFetch('/subjects');
    if (data.error) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center color-danger">${data.error}</td></tr>`;
      return;
    }

    this.subjectsCached = data;
    tbody.innerHTML = '';

    data.forEach(sub => {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td><input type="number" class="form-control font-monospace text-center" style="width: 70px" id="sub-order-${sub.subject_id}" value="${sub.display_order}"></td>
        <td class="font-monospace"><strong>${sub.subject_code}</strong></td>
        <td><input type="text" class="form-control" id="sub-name-${sub.subject_id}" value="${sub.subject_name}"></td>
        <td><span class="badge ${sub.elective_type === 'Core' ? 'bg-green-fill' : 'bg-yellow-fill'}">${sub.elective_type}</span></td>
        <td>
          <button class="btn btn-primary font-size-sm py-1 px-3" onclick="window.adminController.saveSubjectEdit(${sub.subject_id})">Save</button>
        </td>
      `;
      tbody.appendChild(row);
    });
  },

  async saveSubjectEdit(subjectId) {
    const name = document.getElementById(`sub-name-${subjectId}`).value.trim();
    const order = parseInt(document.getElementById(`sub-order-${subjectId}`).value);

    if (!name || isNaN(order)) {
      alert('Inputs cannot be empty.');
      return;
    }

    const response = await apiFetch(`/subjects/${subjectId}`, {
      method: 'PUT',
      body: JSON.stringify({
        subjectName: name,
        displayOrder: order
      })
    });

    if (response.error) {
      alert(`Save failed: ${response.error}`);
      return;
    }

    alert('Subject config updated.');
    this.loadSubjectsTab();
  },

  // REPORTS & EXPORT TAB
  async loadReportsTab() {
    const theadRow = document.getElementById('admin-matrix-header-row');
    const tbody = document.getElementById('admin-matrix-tbody');
    
    if (!theadRow || !tbody) return;

    theadRow.innerHTML = '<th>Roll Number</th><th>Name</th><th>Overall %</th>';
    tbody.innerHTML = '<tr><td colspan="3" class="text-center">Generating matrix reports...</td></tr>';

    const data = await apiFetch('/reports/class');
    if (data.error) {
      tbody.innerHTML = `<tr><td colspan="3" class="text-center color-danger">${data.error}</td></tr>`;
      return;
    }

    // 1. Populate subject columns headers
    // We want subjects columns in order before overall
    const subjects = data.subjects;
    
    // Clear and build header
    theadRow.innerHTML = '';
    const thRoll = document.createElement('th'); thRoll.textContent = 'Roll Number'; theadRow.appendChild(thRoll);
    const thName = document.createElement('th'); thName.textContent = 'Student Name'; theadRow.appendChild(thName);
    
    subjects.forEach(sub => {
      const th = document.createElement('th');
      th.className = 'text-center';
      th.innerHTML = `${sub.subject_code}<br><span class="text-muted block" style="font-size: 0.65rem; font-weight: normal">${sub.elective_type === 'Core' ? 'Core' : 'Elec'}</span>`;
      theadRow.appendChild(th);
    });

    const thOverall = document.createElement('th'); thOverall.textContent = 'Overall %'; theadRow.appendChild(thOverall);

    // 2. Render student rows matrix
    tbody.innerHTML = '';

    if (data.matrix.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${subjects.length + 3}" class="text-center text-muted">No records to display.</td></tr>`;
      return;
    }

    data.matrix.forEach(row => {
      const tr = document.createElement('tr');
      const overall = parseFloat(row.overallPercentage);

      // Roll and Name
      let cellsHtml = `
        <td class="font-monospace">${row.rollNumber}</td>
        <td><strong>${row.name}</strong></td>
      `;

      // Subject values
      subjects.forEach(sub => {
        const val = row.subjects[sub.subject_id];
        if (val === 'N/A') {
          cellsHtml += `<td class="text-center text-muted">-</td>`;
        } else {
          const num = parseFloat(val);
          cellsHtml += `
            <td class="text-center ${num < 65.00 ? 'color-danger' : num < 75.00 ? 'color-warning' : 'color-success'}">
              ${num.toFixed(2)}%
            </td>
          `;
        }
      });

      // Overall
      cellsHtml += `
        <td><strong class="${overall < 65.00 ? 'color-danger' : overall < 75.00 ? 'color-warning' : 'color-success'}">${overall.toFixed(2)}%</strong></td>
      `;

      tr.innerHTML = cellsHtml;
      tbody.appendChild(tr);
    });

    // Configure Direct CSV Link Header Authorization token mapping
    const downloadCsvBtn = document.getElementById('admin-download-csv-btn');
    if (downloadCsvBtn) {
      // Direct links do not send Authorization headers, 
      // so we append the token as a query parameter for download authentication if needed,
      // or we can handle it via a secure token download trigger.
      // In reports.js we set requires authentication. To make the direct link work, 
      // we attach target token to link!
      downloadCsvBtn.href = `/api/reports/export?authorization=Bearer ${state.token}`;
      
      // Let's intercept click to download cleanly
      downloadCsvBtn.onclick = async (e) => {
        e.preventDefault();
        try {
          const response = await fetch('/api/reports/export', {
            headers: {
              'Authorization': `Bearer ${state.token}`
            }
          });
          if (!response.ok) throw new Error('Download failed');
          
          const blob = await response.blob();
          const link = document.createElement('a');
          link.href = URL.createObjectURL(blob);
          
          // Get filename from response header
          const disp = response.headers.get('Content-Disposition');
          let filename = 'Attendance_Report.csv';
          if (disp && disp.indexOf('filename=') !== -1) {
            filename = disp.split('filename=')[1].replace(/"/g, '');
          }

          link.setAttribute('download', filename);
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        } catch (err) {
          alert('Could not download report: ' + err.message);
        }
      };
    }
  },

  // ACTIVITY LOGS TAB
  async loadLogsTab() {
    const tbody = document.getElementById('admin-logs-tbody');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" class="text-center">Loading audit logs...</td></tr>';

    const data = await apiFetch('/reports/logs');
    if (data.error) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center color-danger">${data.error}</td></tr>`;
      return;
    }

    tbody.innerHTML = '';

    if (data.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">No activity logs recorded yet.</td></tr>';
      return;
    }

    data.forEach(log => {
      const row = document.createElement('tr');
      
      // Format timestamp
      const date = new Date(log.timestamp);
      const timeStr = date.toLocaleDateString() + ' ' + date.toLocaleTimeString();

      // Format JSON details
      let detailsText = '';
      if (log.details) {
        detailsText = JSON.stringify(log.details);
      }

      row.innerHTML = `
        <td class="font-monospace text-muted font-size-sm">${timeStr}</td>
        <td><strong>${log.operator_name}</strong><br><span class="text-muted font-size-sm">${log.operator_roll_number}</span></td>
        <td><span class="badge ${log.role === 'Admin' ? 'bg-red-fill' : log.role === 'CR' ? 'bg-yellow-fill' : 'bg-green-fill'}">${log.role}</span></td>
        <td>${log.action}</td>
        <td class="font-monospace font-size-sm text-muted" style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap" title='${detailsText}'>${detailsText}</td>
      `;

      tbody.appendChild(row);
    });
  }
};
