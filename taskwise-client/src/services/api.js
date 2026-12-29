import axios from 'axios';

const apiClient = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
    headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    }
});

// Request interceptor: tambahkan Bearer token
apiClient.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('authToken');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// Response interceptor: tangani 401 Unauthorized secara otomatis
apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
        const isLoginRequest = error.config?.url?.includes('/login');
        if (error.response && error.response.status === 401 && !isLoginRequest) {
            localStorage.removeItem('authToken');
            localStorage.removeItem('activePage');
            window.dispatchEvent(new CustomEvent('auth:unauthorized'));
        }
        return Promise.reject(error);
    }
);

const cleanParams = (params = {}) =>
    Object.entries(params).reduce((acc, [key, value]) => {
        if (value !== null && value !== undefined && value !== '') {
            acc[key] = value;
        }
        return acc;
    }, {});

// --- OTENTIKASI & PROFIL ---
export const login = (credentials) => apiClient.post('/login', credentials);
export const logout = () => apiClient.post('/v1/logout');
export const getUser = () => apiClient.get('/v1/user');
export const updateProfileInfo = (profileData) => apiClient.put('/v1/user/profile', profileData);
export const updatePassword = (passwordData) => apiClient.put('/v1/user/password', passwordData);
export const uploadProfilePhoto = (photoFile) => {
    const formData = new FormData();
    formData.append('photo', photoFile);
    return apiClient.post('/v1/user/photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
};

// --- MANAJEMEN PENGGUNA ---
export const getUsers = (params = {}) => {
    const query = new URLSearchParams(cleanParams(params)).toString();
    return apiClient.get(`/v1/users${query ? '?' + query : ''}`);
};
export const createUser = (userData) => apiClient.post('/v1/users', userData);
export const updateUser = (id, userData) => apiClient.put(`/v1/users/${id}`, userData);
export const deleteUser = (id) => apiClient.delete(`/v1/users/${id}`);

// --- BERANDA PERSONAL ---
export const getHomeDashboard = () => apiClient.get('/v1/home');

// --- PROJECTS / BOARDS, KOLOM KANBAN, CUSTOM FIELDS, FAVORIT & TEMPLATE ---
export const getProjects = (params = {}) => apiClient.get('/v1/projects', { params: cleanParams(params) });
export const createProject = (data) => apiClient.post('/v1/projects', data);
export const updateProject = (id, data) => apiClient.put(`/v1/projects/${id}`, data);
export const deleteProject = (id) => apiClient.delete(`/v1/projects/${id}`);
export const toggleProjectFavorite = (projectId) => apiClient.post(`/v1/projects/${projectId}/favorite`);
export const cloneProjectFromTemplate = (projectId, data) => apiClient.post(`/v1/projects/${projectId}/clone`, data);
export const createProjectColumn = (projectId, data) => apiClient.post(`/v1/projects/${projectId}/columns`, data);
export const updateProjectColumn = (projectId, columnId, data) => apiClient.put(`/v1/projects/${projectId}/columns/${columnId}`, data);
export const deleteProjectColumn = (projectId, columnId) => apiClient.delete(`/v1/projects/${projectId}/columns/${columnId}`);
export const reorderProjectColumns = (projectId, columnIds) => apiClient.post(`/v1/projects/${projectId}/columns/reorder`, { column_ids: columnIds });
export const createProjectCustomField = (projectId, data) => apiClient.post(`/v1/projects/${projectId}/custom-fields`, data);
export const deleteProjectCustomField = (projectId, fieldId) => apiClient.delete(`/v1/projects/${projectId}/custom-fields/${fieldId}`);

// --- LABELS / TAGS ---
export const getLabels = (params = {}) => apiClient.get('/v1/labels', { params: cleanParams(params) });
export const createLabel = (data) => apiClient.post('/v1/labels', data);
export const deleteLabel = (id) => apiClient.delete(`/v1/labels/${id}`);

// --- NOTIFIKASI IN-APP ---
export const getNotifications = () => apiClient.get('/v1/notifications');
export const getUnreadNotificationCount = () => apiClient.get('/v1/notifications/unread-count');
export const markNotificationRead = (id) => apiClient.post(`/v1/notifications/${id}/read`);
export const markAllNotificationsRead = () => apiClient.post('/v1/notifications/read-all');

// --- TUGAS, BOARD, KALENDER, ARSIP & SAMPAH ---
export const getTasks = (params = {}) => apiClient.get('/v1/tasks', { params: cleanParams(params) });
export const getBoardTasks = (params = {}) => apiClient.get('/v1/tasks/board', { params: cleanParams(params) });
export const getCalendarTasks = (year, month, params = {}) =>
    apiClient.get('/v1/tasks/calendar', { params: cleanParams({ year, month, ...params }) });
export const getTask = (id) => apiClient.get(`/v1/tasks/${id}`);
export const createTask = (taskData) => apiClient.post('/v1/tasks', taskData);
export const updateTask = (id, taskData) => apiClient.put(`/v1/tasks/${id}`, taskData);
export const deleteTask = (id) => apiClient.delete(`/v1/tasks/${id}`);
export const toggleTaskStatus = (id) => apiClient.patch(`/v1/tasks/${id}/toggle-status`);
export const duplicateTask = (id) => apiClient.post(`/v1/tasks/${id}/duplicate`);
export const bulkTaskAction = (payload) => apiClient.post('/v1/tasks/bulk', payload);
export const reorderTasks = (payload) => apiClient.post('/v1/tasks/reorder', payload);
export const archiveTask = (id) => apiClient.post(`/v1/tasks/${id}/archive`);
export const unarchiveTask = (id) => apiClient.post(`/v1/tasks/${id}/unarchive`);
export const getTrashedTasks = () => apiClient.get('/v1/tasks/trashed');
export const restoreTask = (id) => apiClient.post(`/v1/tasks/${id}/restore`);
export const forceDeleteTask = (id) => apiClient.delete(`/v1/tasks/${id}/force`);
export const getTaskActivities = (taskId) => apiClient.get(`/v1/tasks/${taskId}/activities`);
export const postTaskUpdate = (taskId, data) => apiClient.post(`/v1/tasks/${taskId}/updates`, data);
export const submitTaskReview = (taskId, data = {}) => apiClient.post(`/v1/tasks/${taskId}/submit-review`, data);
export const reviewTask = (taskId, data) => apiClient.post(`/v1/tasks/${taskId}/review`, data);
export const addTaskDependency = (taskId, dependsOnTaskId) =>
    apiClient.post(`/v1/tasks/${taskId}/dependencies`, { depends_on_task_id: dependsOnTaskId });
export const removeTaskDependency = (taskId, dependencyId) =>
    apiClient.delete(`/v1/tasks/${taskId}/dependencies/${dependencyId}`);

// --- LAMPIRAN ---
export const uploadAttachment = (taskId, file) => {
    const formData = new FormData();
    formData.append('attachment_type', file.type.startsWith('image/') ? 'image' : 'file');
    formData.append('file', file);
    return apiClient.post(`/v1/tasks/${taskId}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
};
export const addLinkAttachment = (taskId, url) =>
    apiClient.post(`/v1/tasks/${taskId}/attachments`, { attachment_type: 'link', url });
export const deleteAttachment = (attachmentId) => apiClient.delete(`/v1/attachments/${attachmentId}`);

// --- KOMENTAR ---
export const getTaskComments = (taskId) => apiClient.get(`/v1/tasks/${taskId}/comments`);
export const postTaskComment = (taskId, commentData) => apiClient.post(`/v1/tasks/${taskId}/comments`, commentData);

// --- JURNAL KALENDER ---
export const getJournalMonthData = (year, month) => apiClient.get(`/v1/journals/month/${year}/${month}`);
export const getJournalDayDetails = (date) => apiClient.get(`/v1/journals/day/${date}`);
export const updateJournalMood = (data) => apiClient.post('/v1/journals/mood', data);
export const addJournalNote = (data) => apiClient.post('/v1/journals/notes', data);
export const updateJournalNote = (noteId, data) => apiClient.put(`/v1/journals/notes/${noteId}`, data);
export const deleteJournalNote = (noteId) => apiClient.delete(`/v1/journals/notes/${noteId}`);

// --- STATISTIK & EXPORT ---
export const getStatistics = (params = {}) => apiClient.get('/v1/statistics', { params: cleanParams(params) });
export const exportTasksCsv = (params = {}) =>
    apiClient.get('/v1/exports/tasks', { params: cleanParams(params), responseType: 'blob' });
export const exportKpiCsv = (params = {}) =>
    apiClient.get('/v1/exports/kpi', { params: cleanParams(params), responseType: 'blob' });

// --- PENGUMUMAN ---
export const getAnnouncements = (year, month) => apiClient.get('/v1/announcements', { params: { year, month } });
export const createAnnouncement = (announcementData) => apiClient.post('/v1/announcements', announcementData);
export const updateAnnouncement = (id, announcementData) => apiClient.put(`/v1/announcements/${id}`, announcementData);
export const deleteAnnouncement = (id) => apiClient.delete(`/v1/announcements/${id}`);
