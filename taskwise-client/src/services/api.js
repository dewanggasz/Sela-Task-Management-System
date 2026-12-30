import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const apiClient = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    }
});

/**
 * Resolve storage/media URL reliably across both local Vite dev and same-origin server deployments.
 */
export const resolveMediaUrl = (url) => {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) return trimmed;

    // Extract backend origin when VITE_API_BASE_URL is absolute (e.g. http://127.0.0.1:8000/api)
    let apiOrigin = '';
    if (/^https?:\/\//i.test(API_BASE_URL)) {
        try {
            apiOrigin = new URL(API_BASE_URL).origin;
        } catch {
            apiOrigin = '';
        }
    }

    // In local Vite dev, route /storage/* through Vite's same-origin proxy so PDF export has zero CORS issues
    if (import.meta.env.DEV) {
        if (trimmed.startsWith('/storage/')) {
            return trimmed;
        }
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/storage\//i.test(trimmed)) {
            try {
                return new URL(trimmed).pathname;
            } catch {
                return trimmed;
            }
        }
    }

    if (trimmed.startsWith('/storage/')) {
        return apiOrigin ? `${apiOrigin}${trimmed}` : trimmed;
    }

    // If backend returned http://localhost/storage/... while user opened the app via server IP, keep same-origin /storage/...
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/storage\//i.test(trimmed)) {
        try {
            const parsed = new URL(trimmed);
            if (!apiOrigin && typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
                return parsed.pathname;
            }
            if (apiOrigin && parsed.origin !== apiOrigin) {
                return `${apiOrigin}${parsed.pathname}`;
            }
        } catch {
            return trimmed;
        }
    }

    return trimmed;
};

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
export const selectProfileAvatar = (avatarId) => apiClient.post('/v1/user/avatar', { avatar_id: avatarId });
export const updateUserPreferences = (prefs) => apiClient.put('/v1/user/preferences', prefs);

// --- MANAJEMEN PENGGUNA & HAK AKSES ---
export const getPermissionsCatalog = () => apiClient.get('/v1/permissions/catalog');
export const updateUserPermissions = (id, payload) => apiClient.put(`/v1/users/${id}/permissions`, payload);
export const resetUserPassword = (id, payload) => apiClient.post(`/v1/users/${id}/reset-password`, payload);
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

// --- WORKSPACE TOOLS (WHITEBOARD, MOM A4, KOP SURAT & ASISTEN AI) ---
export const getWhiteboards = () => apiClient.get('/v1/tools/whiteboards');
export const createWhiteboard = (data) => apiClient.post('/v1/tools/whiteboards', data);
export const updateWhiteboard = (id, data) => apiClient.put(`/v1/tools/whiteboards/${id}`, data);
export const deleteWhiteboard = (id) => apiClient.delete(`/v1/tools/whiteboards/${id}`);

export const getMomLetterheads = () => apiClient.get('/v1/tools/letterheads');
export const createMomLetterhead = (formData) =>
    apiClient.post('/v1/tools/letterheads', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const updateMomLetterhead = (id, formData) =>
    apiClient.post(`/v1/tools/letterheads/${id}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const deleteMomLetterhead = (id) => apiClient.delete(`/v1/tools/letterheads/${id}`);

export const getMeetingNotes = () => apiClient.get('/v1/tools/meeting-notes');
export const createMeetingNote = (data) => apiClient.post('/v1/tools/meeting-notes', data);
export const updateMeetingNote = (id, data) => apiClient.put(`/v1/tools/meeting-notes/${id}`, data);
export const deleteMeetingNote = (id) => apiClient.delete(`/v1/tools/meeting-notes/${id}`);
export const uploadMomEvidence = (momId, file, caption = '') => {
    const formData = new FormData();
    formData.append('image', file);
    if (caption) formData.append('caption', caption);
    return apiClient.post(`/v1/tools/meeting-notes/${momId}/evidence`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
};
export const deleteMomEvidence = (momId, evidenceId) =>
    apiClient.delete(`/v1/tools/meeting-notes/${momId}/evidence/${evidenceId}`);

export const getMomAiModels = () => apiClient.get('/v1/tools/mom/ai-models');
export const generateMomWithAi = (payload) => apiClient.post('/v1/tools/mom/generate-ai', payload);

// --- PENGAJUAN KELUHAN PENGGUNA -> ADMIN ---
export const getComplaints = (params = {}) => apiClient.get('/v1/complaints', { params: cleanParams(params) });
export const createComplaint = (formData) =>
    apiClient.post('/v1/complaints', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const respondComplaint = (id, payload) => apiClient.put(`/v1/complaints/${id}/respond`, payload);
export const deleteComplaint = (id) => apiClient.delete(`/v1/complaints/${id}`);

// --- PUSAT KONTROL ADMIN: LOG AKTIVITAS, ERROR LOG, & BACKUP SISTEM ---
export const getAdminLogs = (params = {}) => apiClient.get('/v1/admin/logs', { params: cleanParams(params) });
export const pruneAdminLogs = (days = 30) => apiClient.delete('/v1/admin/logs/prune', { params: { days } });
export const getAdminErrorLogs = (params = {}) => apiClient.get('/v1/admin/error-logs', { params: cleanParams(params) });
export const getAdminBackups = () => apiClient.get('/v1/admin/backups');
export const createAdminBackup = (includeMedia = false) =>
    apiClient.post('/v1/admin/backups', { include_media: includeMedia });
export const downloadAdminBackup = (filename) =>
    apiClient.get(`/v1/admin/backups/${encodeURIComponent(filename)}/download`, { responseType: 'blob' });
export const deleteAdminBackup = (filename) =>
    apiClient.delete(`/v1/admin/backups/${encodeURIComponent(filename)}`);

// --- TEMPLATE TUGAS SATUAN (TASK TEMPLATES) ---
export const getTaskTemplates = (projectId = null) =>
    apiClient.get('/v1/task-templates', { params: projectId ? { project_id: projectId } : {} });
export const createTaskTemplate = (data) => apiClient.post('/v1/task-templates', data);
export const deleteTaskTemplate = (id) => apiClient.delete(`/v1/task-templates/${id}`);

// --- ARSIP & MODUL DOKUMEN ---
export const getDocuments = (params = {}) => apiClient.get('/v1/documents', { params: cleanParams(params) });
export const createDocumentFolder = (data) => apiClient.post('/v1/document-folders', data);
export const updateDocumentFolder = (id, data) => apiClient.put(`/v1/document-folders/${id}`, data);
export const deleteDocumentFolder = (id) => apiClient.delete(`/v1/document-folders/${id}`);
export const uploadDocument = (formData) =>
    apiClient.post('/v1/documents', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const updateDocument = (id, data) => apiClient.put(`/v1/documents/${id}`, data);
export const deleteDocument = (id) => apiClient.delete(`/v1/documents/${id}`);
export const downloadDocument = (id) =>
    apiClient.get(`/v1/documents/${id}/download`, { responseType: 'blob' });

// --- POLLING TIM & POLLING MEDIA ---
export const getPolls = (params = {}) => apiClient.get('/v1/polls', { params: cleanParams(params) });
export const createPoll = (formData) =>
    apiClient.post('/v1/polls', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const votePoll = (pollId, optionIds) =>
    apiClient.post(`/v1/polls/${pollId}/vote`, { option_ids: optionIds });
export const closePoll = (pollId) => apiClient.post(`/v1/polls/${pollId}/close`);
export const deletePoll = (pollId) => apiClient.delete(`/v1/polls/${pollId}`);
