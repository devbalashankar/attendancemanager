// ==========================================
// GLOBAL STATE & APIS CONFIG
// ==========================================
const API_BASE = '/api';

const state = {
  token: localStorage.getItem('token') || null,
  user: JSON.parse(localStorage.getItem('user')) || null,
  activeTab: 'student-dashboard'
};

// API Fetch Helper wrapping Authorization Headers and handling 401s
async function apiFetch(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  
  // Set default headers
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };
  
  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }
  
  const fetchOptions = {
    ...options,
    headers
  };
  
  try {
    const response = await fetch(url, fetchOptions);
    
    // Auto logout on 401 Unauthorized
    if (response.status === 401) {
      const errorData = await response.json().catch(() => ({}));
      if (errorData.error !== 'Invalid Roll Number or Password.') {
        console.warn('Session expired. Logging out.');
        logout();
        return { error: 'Session expired. Please log in again.' };
      }
    }
    
    const data = await response.json();
    if (!response.ok) {
      return { error: data.error || 'Request failed' };
    }
    
    return data;
  } catch (error) {
    console.error(`API fetch error on ${endpoint}:`, error);
    return { error: 'Network error. Please check your connection.' };
  }
}

// Check authorization on startup
function checkAuth() {
  const loginSection = document.getElementById('login-section');
  const forcePasswordSection = document.getElementById('force-password-section');
  const appContainer = document.getElementById('app-container');

  if (!state.token || !state.user) {
    // Show login page
    loginSection.classList.remove('hidden');
    forcePasswordSection.classList.add('hidden');
    appContainer.classList.add('hidden');
    document.body.classList.remove('app-view-active');
    return;
  }

  if (state.user.passwordChanged === false) {
    // Force password reset before continuing
    loginSection.classList.add('hidden');
    forcePasswordSection.classList.remove('hidden');
    appContainer.classList.add('hidden');
    document.body.classList.remove('app-view-active');
    return;
  }

  // Logged in & password changed
  loginSection.classList.add('hidden');
  forcePasswordSection.classList.add('hidden');
  appContainer.classList.remove('hidden');
  document.body.classList.add('app-view-active');

  // Populate sidebar user details
  document.getElementById('sidebar-user-name').textContent = state.user.name;
  document.getElementById('sidebar-user-avatar').textContent = state.user.name.charAt(0).toUpperCase();
  
  const roleBadge = document.getElementById('sidebar-user-role');
  roleBadge.textContent = state.user.role;
  roleBadge.className = `badge ${state.user.role === 'Admin' ? 'bg-red-fill' : state.user.role === 'CR' ? 'bg-yellow-fill' : 'bg-green-fill'}`;
  
  document.getElementById('header-student-id').textContent = state.user.rollNumber === 'admin' 
    ? 'Admin Account' 
    : `Roll: ${state.user.rollNumber}`;

  // Configure navigation links based on Role
  setupRoleMenus(state.user.role);

  // Initialize relative dashboard
  initializeDashboard(state.user.role);
}

// Display appropriate sidebar sections based on role
function setupRoleMenus(role) {
  const menuStudent = document.getElementById('menu-student');
  const menuCr = document.getElementById('menu-cr');
  const menuAdmin = document.getElementById('menu-admin');

  // Hide all first
  menuStudent.classList.add('hidden');
  menuCr.classList.add('hidden');
  menuAdmin.classList.add('hidden');

  if (role === 'Student') {
    menuStudent.classList.remove('hidden');
    switchTab('student-dashboard');
  } else if (role === 'CR') {
    menuStudent.classList.remove('hidden'); // CR is also a student
    menuCr.classList.remove('hidden');
    switchTab('student-dashboard'); // default to student dashboard
  } else if (role === 'Admin') {
    menuAdmin.classList.remove('hidden');
    switchTab('admin-dashboard'); // default to admin ERP dashboard
  }
}

// Router - Switch views/panels
function switchTab(tabId) {
  state.activeTab = tabId;
  
  // Update sidebar links active class
  document.querySelectorAll('.nav-link').forEach(link => {
    if (link.getAttribute('data-tab') === tabId) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });

  // Toggle active tab panel
  document.querySelectorAll('.tab-panel').forEach(panel => {
    if (panel.id === `tab-${tabId}`) {
      panel.classList.remove('hidden');
    } else {
      panel.classList.add('hidden');
    }
  });

  // Mobile sidebar close on click
  document.getElementById('app-sidebar').classList.remove('mobile-open');

  // Refresh tab data
  refreshTabData(tabId);
}

// Refresh data when navigating tabs
function refreshTabData(tabId) {
  if (tabId === 'student-dashboard' && window.studentController) {
    window.studentController.loadDashboard();
  } else if (tabId === 'cr-mark' && window.crController) {
    window.crController.loadMarkView();
  } else if (tabId === 'cr-review' && window.crController) {
    window.crController.loadReviewView();
  } else if (tabId === 'cr-class-list' && window.crController) {
    window.crController.loadClassList();
  } else if (tabId === 'admin-dashboard' && window.adminController) {
    window.adminController.loadDashboard();
  } else if (tabId === 'admin-students' && window.adminController) {
    window.adminController.loadStudentsTab();
  } else if (tabId === 'admin-subjects' && window.adminController) {
    window.adminController.loadSubjectsTab();
  } else if (tabId === 'admin-reports' && window.adminController) {
    window.adminController.loadReportsTab();
  } else if (tabId === 'admin-logs' && window.adminController) {
    window.adminController.loadLogsTab();
  }
}

// Trigger initial controllers mapping
function initializeDashboard(role) {
  if (role === 'Student' || role === 'CR') {
    if (window.studentController) window.studentController.init();
  }
  if (role === 'CR') {
    if (window.crController) window.crController.init();
  }
  if (role === 'Admin') {
    if (window.adminController) window.adminController.init();
  }
}

// Perform Logout
function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  state.token = null;
  state.user = null;
  checkAuth();
}

// ==========================================
// EVENT LISTENERS & LIFECYCLE HOOKS
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  
  // 1. Initialise theme
  const savedTheme = localStorage.getItem('theme') || 'light';
  if (savedTheme === 'dark') {
    document.body.classList.add('dark-theme');
  }

  // 2. Perform initial auth check
  checkAuth();

  // 3. Theme Toggle listener
  document.getElementById('theme-toggle').addEventListener('click', () => {
    const isDark = document.body.classList.toggle('dark-theme');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
  });

  // 4. Sidebar mobile toggles
  document.getElementById('sidebar-mobile-toggle').addEventListener('click', () => {
    document.getElementById('app-sidebar').classList.toggle('mobile-open');
  });

  // 5. Sidebar Navigation link routing
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const tabId = link.getAttribute('data-tab');
      switchTab(tabId);
    });
  });

  // 6. Logout listener
  document.getElementById('logout-btn').addEventListener('click', (e) => {
    e.preventDefault();
    logout();
  });

  // 7. Login submission handler
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rollNumber = document.getElementById('login-roll').value;
    const password = document.getElementById('login-password').value;
    const errorEl = document.getElementById('login-error');
    
    errorEl.classList.add('hidden');

    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ rollNumber, password })
    });

    if (data.error) {
      errorEl.textContent = data.error;
      errorEl.classList.remove('hidden');
      return;
    }

    // Save token and profile info
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    state.token = data.token;
    state.user = data.user;

    // Reset login form fields
    document.getElementById('login-roll').value = '';
    document.getElementById('login-password').value = '';

    // Route view
    checkAuth();
  });

  // 8. Force change password submission handler
  document.getElementById('force-password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const oldPassword = document.getElementById('force-old-pass').value;
    const newPassword = document.getElementById('force-new-pass').value;
    const confirmPassword = document.getElementById('force-confirm-pass').value;
    const errorEl = document.getElementById('force-password-error');

    errorEl.classList.add('hidden');

    if (newPassword !== confirmPassword) {
      errorEl.textContent = 'Passwords do not match.';
      errorEl.classList.remove('hidden');
      return;
    }

    if (newPassword.length < 8) {
      errorEl.textContent = 'New password must be at least 8 characters.';
      errorEl.classList.remove('hidden');
      return;
    }

    const data = await apiFetch('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ oldPassword, newPassword })
    });

    if (data.error) {
      errorEl.textContent = data.error;
      errorEl.classList.remove('hidden');
      return;
    }

    // Update locally saved user profile flag (since it has changed successfully)
    state.user.passwordChanged = true;
    localStorage.setItem('user', JSON.stringify(state.user));

    // Reset fields
    document.getElementById('force-old-pass').value = '';
    document.getElementById('force-new-pass').value = '';
    document.getElementById('force-confirm-pass').value = '';

    // Reload layout router
    checkAuth();
  });
});
