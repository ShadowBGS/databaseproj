const API_BASE_URL = 'http://localhost:3000/api';

// Store authentication token
const Auth = {
    getToken() {
        return localStorage.getItem('token');
    },
    setToken(token) {
        localStorage.setItem('token', token);
    },
    getUser() {
        const user = localStorage.getItem('user');
        return user ? JSON.parse(user) : null;
    },
    setUser(user) {
        localStorage.setItem('user', JSON.stringify(user));
    },
    logout() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/';
    },
    isAuthenticated() {
        return !!this.getToken();
    },
    checkAuth() {
        if (!this.isAuthenticated()) {
            window.location.href = '/';
        }
    }
};

// API helper functions
async function apiRequest(endpoint, options = {}) {
    const token = Auth.getToken();
    
    console.log('🌐 API Request:', {
        endpoint,
        method: options.method || 'GET',
        hasToken: !!token,
        url: `${API_BASE_URL}${endpoint}`
    });
    
    const defaultOptions = {
        headers: {
            'Content-Type': 'application/json',
            ...(token && { 'Authorization': `Bearer ${token}` })
        }
    };

    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...defaultOptions,
            ...options,
            headers: {
                ...defaultOptions.headers,
                ...options.headers
            }
        });

        console.log('📡 API Response:', {
            endpoint,
            status: response.status,
            statusText: response.statusText,
            ok: response.ok
        });

        const data = await response.json();
        console.log('📦 Response Data:', data);

        if (!response.ok) {
            console.error('❌ API Error:', data);
            throw new Error(data.message || 'Request failed');
        }

        return data;
    } catch (error) {
        console.error('🔥 API Request Failed:', {
            endpoint,
            error: error.message,
            stack: error.stack
        });
        throw error;
    }
}

// Show alert message
function showAlert(message, type = 'info') {
    const alertDiv = document.createElement('div');
    alertDiv.className = `alert alert-${type}`;
    alertDiv.textContent = message;

    const container = document.querySelector('.login-card') || document.querySelector('.main-content');
    if (container) {
        container.insertBefore(alertDiv, container.firstChild);
        setTimeout(() => alertDiv.remove(), 5000);
    }
}

// Show loading state
function showLoading(container) {
    container.innerHTML = `
        <div class="loading">
            <div class="spinner"></div>
            <p>Loading...</p>
        </div>
    `;
}

// Show empty state
function showEmptyState(container, message = 'No data available') {
    container.innerHTML = `
        <div class="empty-state">
            <div class="empty-state-icon">📭</div>
            <p>${message}</p>
        </div>
    `;
}

// Format date
function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Format status badge
function getStatusBadge(status) {
    const statusMap = {
        'Scheduled': 'badge-info',
        'Completed': 'badge-success',
        'Cancelled': 'badge-danger',
        'Rescheduled': 'badge-warning',
        'Applied': 'badge-info',
        'Under Review': 'badge-warning',
        'Accepted': 'badge-success',
        'Rejected': 'badge-danger',
        'Not Applied': 'badge-secondary'
    };
    
    return `<span class="badge ${statusMap[status] || 'badge-info'}">${status}</span>`;
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { Auth, apiRequest, showAlert, showLoading, showEmptyState, formatDate, getStatusBadge };
}
