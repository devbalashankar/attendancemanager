// ==========================================
// STUDENT CONTROLLER MODULE
// ==========================================
window.studentController = {
  data: null,

  init() {
    console.log('Student controller initialized.');
    
    // Modal Close event listeners
    const modalCloseBtn = document.getElementById('subject-modal-close-btn');
    const modalOkBtn = document.getElementById('subject-modal-ok-btn');
    const modalBackdrop = document.getElementById('subject-detail-modal');

    const closeModal = () => modalBackdrop.classList.add('hidden');

    if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeModal);
    if (modalOkBtn) modalOkBtn.addEventListener('click', closeModal);
    if (modalBackdrop) {
      modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop) closeModal();
      });
    }
  },

  // Load and render student specific metrics
  async loadDashboard() {
    if (!state.user) return;
    
    const rollNumber = state.user.rollNumber;
    // Fallback if admin is trying to view student board (load first student or sample)
    const targetRoll = rollNumber === 'admin' ? '24021A0201' : rollNumber;

    const data = await apiFetch(`/attendance/student/${targetRoll}`);

    if (data.error) {
      console.error(data.error);
      return;
    }

    this.data = data;
    this.renderSummary();
    this.renderSubjectCards();
    this.renderTimeline();
  },

  // Render overall summary cards, recovery calculations, and warning banners
  renderSummary() {
    const welcomeTitle = document.getElementById('student-welcome-title');
    const overallPct = document.getElementById('student-overall-pct');
    const overallBar = document.getElementById('student-overall-bar');
    const overallCounts = document.getElementById('student-overall-counts');
    const recoveryText = document.getElementById('student-recovery-text');
    const warningBanner = document.getElementById('student-warning-banner');
    const overallCard = document.getElementById('student-overall-card');

    const oData = this.data.overall;
    const sName = this.data.student.name;

    // Welcome title
    if (welcomeTitle) {
      welcomeTitle.textContent = `Welcome back, ${sName}!`;
    }

    // Set overall stats card values
    if (overallPct) {
      overallPct.textContent = `${oData.percentage.toFixed(2)}%`;
    }
    if (overallCounts) {
      overallCounts.textContent = `${oData.present} / ${oData.totalConducted} classes present`;
    }

    // Progress bar fill
    if (overallBar) {
      overallBar.style.width = `${oData.percentage}%`;
    }

    // Determine status colors based on thresholds
    // Green >=75%, Yellow 65% - 74.99%, Red <65%
    let colorClass = 'status-green-border';
    let fillClass = 'bg-green-fill';
    let showWarning = false;

    if (oData.percentage < 65.00) {
      colorClass = 'status-red-border';
      fillClass = 'bg-red-fill';
      showWarning = true;
    } else if (oData.percentage < 75.00) {
      colorClass = 'status-yellow-border';
      fillClass = 'bg-yellow-fill';
      showWarning = true;
    }

    // Apply colors to Stats Card
    if (overallCard) {
      overallCard.className = `stat-card ${colorClass}`;
    }
    if (overallBar) {
      overallBar.className = `progress-bar-fill ${fillClass}`;
    }

    // Warning Banner logic
    if (warningBanner) {
      if (showWarning && oData.totalConducted > 0) {
        warningBanner.classList.remove('hidden');
        if (oData.percentage < 65.00) {
          warningBanner.className = 'alert alert-danger';
          warningBanner.innerHTML = `🚨 <strong>Critical Attendance Warning!</strong> Your attendance (${oData.percentage.toFixed(2)}%) is severely low. You are at risk of detention.`;
        } else {
          warningBanner.className = 'alert alert-warning';
          warningBanner.innerHTML = `⚠️ <strong>Low Attendance Warning!</strong> Your attendance (${oData.percentage.toFixed(2)}%) is below the minimum required 75.00%.`;
        }
      } else {
        warningBanner.classList.add('hidden');
      }
    }

    // Recovery Calculator rendering
    if (recoveryText) {
      if (oData.totalConducted === 0) {
        recoveryText.textContent = "No attendance sessions recorded yet.";
      } else if (oData.percentage >= 75.00) {
        recoveryText.innerHTML = `<span class="color-success">✔️ Your attendance is secure!</span> Keep attending to maintain the status.`;
      } else {
        const classes = oData.classesTo75;
        recoveryText.innerHTML = `Attend next <strong class="color-warning">${classes}</strong> class${classes > 1 ? 'es' : ''} continuously to reach <strong class="color-success">75.00%</strong>.`;
      }
    }
  },

  // Render subject summary cards
  renderSubjectCards() {
    const grid = document.getElementById('student-subjects-grid');
    if (!grid) return;

    grid.innerHTML = '';

    if (this.data.subjects.length === 0) {
      grid.innerHTML = '<div class="text-muted text-center flex-1">No subjects mapped to this semester.</div>';
      return;
    }

    this.data.subjects.forEach(subject => {
      const card = document.createElement('div');
      const pct = parseFloat(subject.attendance_percentage);
      
      // Select status border
      let borderClass = 'status-green-border';
      if (pct < 65.00 && parseInt(subject.total_conducted) > 0) {
        borderClass = 'status-red-border';
      } else if (pct < 75.00 && parseInt(subject.total_conducted) > 0) {
        borderClass = 'status-yellow-border';
      }

      card.className = `subject-card ${borderClass}`;
      card.innerHTML = `
        <div class="subject-card-header">
          <span class="subject-code-tag">${subject.subject_code}</span>
          <span class="subject-percentage ${pct < 65.00 && parseInt(subject.total_conducted) > 0 ? 'color-danger' : pct < 75.00 && parseInt(subject.total_conducted) > 0 ? 'color-warning' : 'color-success'}">${parseInt(subject.total_conducted) > 0 ? pct.toFixed(2) + '%' : '100%'}</span>
        </div>
        <h3>${subject.subject_name}</h3>
        <div class="stat-card-subtext mt-3">${subject.present_count} / ${subject.total_conducted} classes present</div>
      `;

      // Open detailed modal on click
      card.addEventListener('click', () => {
        this.openSubjectModal(subject);
      });

      grid.appendChild(card);
    });
  },

  // Expandable Subject Modal trigger
  openSubjectModal(subject) {
    const modal = document.getElementById('subject-detail-modal');
    const mTitle = document.getElementById('subject-modal-title');
    const mPct = document.getElementById('subject-modal-pct');
    const mConducted = document.getElementById('subject-modal-conducted');
    const mPresent = document.getElementById('subject-modal-present');
    const mAbsent = document.getElementById('subject-modal-absent');

    if (!modal) return;

    const pct = parseFloat(subject.attendance_percentage);

    if (mTitle) mTitle.textContent = subject.subject_name;
    if (mPct) {
      mPct.textContent = parseInt(subject.total_conducted) > 0 ? `${pct.toFixed(2)}%` : '100.00%';
      // Add visual border color representing status
      let borderCol = 'var(--success)';
      if (pct < 65.00 && parseInt(subject.total_conducted) > 0) borderCol = 'var(--danger)';
      else if (pct < 75.00 && parseInt(subject.total_conducted) > 0) borderCol = 'var(--warning)';
      mPct.style.borderTopColor = borderCol;
    }

    if (mConducted) mConducted.textContent = subject.total_conducted;
    if (mPresent) mPresent.textContent = subject.present_count;
    if (mAbsent) mAbsent.textContent = subject.absent_count;

    modal.classList.remove('hidden');
  },

  // Render recent attendance timeline logs
  renderTimeline() {
    const timeline = document.getElementById('student-timeline');
    if (!timeline) return;

    timeline.innerHTML = '';

    if (this.data.timeline.length === 0) {
      timeline.innerHTML = '<div class="text-muted text-center py-4">No attendance activity logged yet.</div>';
      return;
    }

    this.data.timeline.forEach(item => {
      const itemEl = document.createElement('div');
      itemEl.className = 'timeline-item';

      // Format date (e.g. DD-MM-YYYY)
      const d = new Date(item.date);
      const formattedDate = String(d.getDate()).padStart(2, '0') + '-' + 
                            String(d.getMonth() + 1).padStart(2, '0') + '-' + 
                            d.getFullYear();

      const isPresent = item.status === 'Present';

      itemEl.innerHTML = `
        <div class="timeline-meta">
          <span class="timeline-date">${formattedDate}</span>
          <span class="timeline-subject">${item.subject_name} (${item.subject_code})</span>
        </div>
        <div class="timeline-status ${isPresent ? 'status-present' : 'status-absent'}">
          ${isPresent ? '✓ Present' : '✗ Absent'}
        </div>
      `;

      timeline.appendChild(itemEl);
    });
  }
};
