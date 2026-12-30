<?php

use App\Http\Controllers\Api\V1\TaskController;
use App\Http\Controllers\Api\V1\TaskTemplateController;
use App\Http\Controllers\Api\V1\UserController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\StatisticsController;
use App\Http\Controllers\Api\V1\TaskCommentController;
use App\Http\Controllers\Api\V1\JournalController;
use App\Http\Controllers\Api\V1\TaskAttachmentController;
use App\Http\Controllers\Api\V1\AnnouncementController;
use App\Http\Controllers\Api\V1\ProjectController;
use App\Http\Controllers\Api\V1\LabelController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\HomeController;
use App\Http\Controllers\Api\V1\ExportController;
use App\Http\Controllers\Api\V1\WorkspaceToolController;
use App\Http\Controllers\Api\V1\AdminSystemController;
use App\Http\Controllers\Api\V1\ComplaintController;
use App\Http\Controllers\Api\V1\DocumentController;
use App\Http\Controllers\Api\V1\PollController;
use App\Http\Resources\Api\V1\UserResource;
use App\Services\SystemLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\ValidationException;

Route::post('/login', function (Request $request) {
    $loginInput = trim((string) ($request->input('login') ?? $request->input('email') ?? ''));

    $request->merge(['login_identifier' => $loginInput]);
    $request->validate([
        'login_identifier' => 'required|string',
        'password' => 'required|string',
    ]);

    $field = filter_var($loginInput, FILTER_VALIDATE_EMAIL) ? 'email' : 'username';

    if (!Auth::attempt([$field => $loginInput, 'password' => $request->input('password')])) {
        SystemLogService::record(
            category: 'auth',
            action: 'auth.login_failed',
            description: "Percobaan login gagal menggunakan akun \"{$loginInput}\".",
            level: 'warning',
            context: ['login_identifier' => $loginInput],
            statusCode: 422
        );
        throw ValidationException::withMessages([
            'login' => ['Email/username atau password tidak sesuai.'],
        ]);
    }

    /** @var \App\Models\User $user */
    $user = Auth::user();
    $token = $user->createToken('api-token')->plainTextToken;

    SystemLogService::record(
        category: 'auth',
        action: 'auth.login',
        description: "{$user->name} berhasil masuk ke Sela.",
        level: 'info',
        statusCode: 200,
        actor: $user
    );

    return response()->json([
        'user' => new UserResource($user),
        'token' => $token,
    ]);
})->middleware('throttle:login');

Route::middleware('auth:sanctum')->prefix('v1')->group(function () {
    // Pengguna & Profil
    Route::get('/user', function (Request $request) {
        return new UserResource($request->user());
    });
    Route::get('permissions/catalog', [UserController::class, 'permissionsCatalog']);
    Route::put('users/{user}/permissions', [UserController::class, 'updatePermissions']);
    Route::post('users/{user}/reset-password', [UserController::class, 'resetPassword']);
    Route::apiResource('users', UserController::class);
    Route::post('user/photo', [ProfileController::class, 'updatePhoto'])->middleware('throttle:uploads');
    Route::post('user/avatar', [ProfileController::class, 'updateAvatarPreset']);
    Route::put('user/preferences', [ProfileController::class, 'updatePreferences']);
    Route::put('user/profile', [ProfileController::class, 'updateProfile']);
    Route::put('user/password', [ProfileController::class, 'updatePassword']);

    // Beranda Personal (Home ala Asana)
    Route::get('home', [HomeController::class, 'index']);

    // Statistik & Export Laporan
    Route::get('statistics', [StatisticsController::class, 'index']);
    Route::get('exports/tasks', [ExportController::class, 'tasksCsv']);
    Route::get('exports/kpi', [ExportController::class, 'kpiCsv']);

    // Notifikasi In-App
    Route::get('notifications', [NotificationController::class, 'index']);
    Route::get('notifications/unread-count', [NotificationController::class, 'unreadCount']);
    Route::post('notifications/read-all', [NotificationController::class, 'markAllAsRead']);
    Route::post('notifications/{notification}/read', [NotificationController::class, 'markAsRead']);

    // Projects / Boards, Custom Kanban Columns, Custom Fields, Favorite, & Templates
    Route::apiResource('projects', ProjectController::class);
    Route::post('projects/{project}/favorite', [ProjectController::class, 'toggleFavorite']);
    Route::post('projects/{project}/clone', [ProjectController::class, 'cloneProject']);
    Route::post('projects/{project}/columns', [ProjectController::class, 'storeColumn']);
    Route::put('projects/{project}/columns/{column}', [ProjectController::class, 'updateColumn']);
    Route::delete('projects/{project}/columns/{column}', [ProjectController::class, 'destroyColumn']);
    Route::post('projects/{project}/columns/reorder', [ProjectController::class, 'reorderColumns']);
    Route::post('projects/{project}/custom-fields', [ProjectController::class, 'storeCustomField']);
    Route::delete('projects/{project}/custom-fields/{field}', [ProjectController::class, 'destroyCustomField']);

    // Labels / Tags
    Route::apiResource('labels', LabelController::class)->except(['show']);

    // Jurnal Pribadi
    Route::prefix('journals')->group(function () {
        Route::get('/month/{year}/{month}', [JournalController::class, 'getMonthData']);
        Route::get('/day/{date}', [JournalController::class, 'getDayDetails']);
        Route::post('/mood', [JournalController::class, 'updateMood']);
        Route::post('/notes', [JournalController::class, 'addNote']);
        Route::put('/notes/{note}', [JournalController::class, 'updateNote']);
        Route::delete('/notes/{note}', [JournalController::class, 'deleteNote']);
    });

    // Tugas, Kanban Reorder, Calendar, Archive, & Trash
    Route::get('tasks/board', [TaskController::class, 'board']);
    Route::get('tasks/calendar', [TaskController::class, 'calendar']);
    Route::get('tasks/summary', [TaskController::class, 'summary']);
    Route::get('tasks/trashed', [TaskController::class, 'trashed']);
    Route::post('tasks/reorder', [TaskController::class, 'reorder']);
    Route::post('tasks/bulk', [TaskController::class, 'bulkAction']);
    Route::post('tasks/{id}/restore', [TaskController::class, 'restore']);
    Route::delete('tasks/{id}/force', [TaskController::class, 'forceDelete']);
    Route::post('tasks/{task}/duplicate', [TaskController::class, 'duplicate']);
    Route::patch('tasks/{task}/toggle-status', [TaskController::class, 'toggleStatus']);
    Route::post('tasks/{task}/submit-review', [TaskController::class, 'submitReview']);
    Route::post('tasks/{task}/review', [TaskController::class, 'review']);
    Route::post('tasks/{task}/dependencies', [TaskController::class, 'addDependency']);
    Route::delete('tasks/{task}/dependencies/{dependency}', [TaskController::class, 'removeDependency']);
    Route::post('tasks/{task}/archive', [TaskController::class, 'archive']);
    Route::post('tasks/{task}/unarchive', [TaskController::class, 'unarchive']);
    Route::get('tasks/{task}/activities', [TaskController::class, 'activities']);
    Route::post('tasks/{task}/updates', [TaskController::class, 'postUpdate']);
    Route::apiResource('tasks', TaskController::class);

    // Template Tugas Satuan (Task Templates)
    Route::get('task-templates', [TaskTemplateController::class, 'index']);
    Route::post('task-templates', [TaskTemplateController::class, 'store']);
    Route::delete('task-templates/{taskTemplate}', [TaskTemplateController::class, 'destroy']);

    // Lampiran & Komentar
    Route::post('tasks/{task}/attachments', [TaskAttachmentController::class, 'store'])->middleware('throttle:uploads');
    Route::delete('attachments/{attachment}', [TaskAttachmentController::class, 'destroy']);
    Route::get('tasks/{task}/comments', [TaskCommentController::class, 'index']);
    Route::post('tasks/{task}/comments', [TaskCommentController::class, 'store']);

    // Pengumuman
    Route::apiResource('announcements', AnnouncementController::class);

    // Arsip & Modul Dokumen (Folder Bertingkat + Hak Akses + Notifikasi)
    Route::get('documents', [DocumentController::class, 'index']);
    Route::post('document-folders', [DocumentController::class, 'storeFolder']);
    Route::put('document-folders/{folder}', [DocumentController::class, 'updateFolder']);
    Route::delete('document-folders/{folder}', [DocumentController::class, 'destroyFolder']);
    Route::post('documents', [DocumentController::class, 'storeDocument'])->middleware('throttle:uploads');
    Route::put('documents/{document}', [DocumentController::class, 'updateDocument']);
    Route::delete('documents/{document}', [DocumentController::class, 'destroyDocument']);
    Route::get('documents/{document}/download', [DocumentController::class, 'downloadDocument']);

    // Polling Tim & Polling Media (Teks, Gambar, Dokumen + Export PDF)
    Route::get('polls', [PollController::class, 'index']);
    Route::post('polls', [PollController::class, 'store'])->middleware('throttle:uploads');
    Route::post('polls/{poll}/vote', [PollController::class, 'vote']);
    Route::post('polls/{poll}/close', [PollController::class, 'close']);
    Route::delete('polls/{poll}', [PollController::class, 'destroy']);

    // Workspace Tools (Whiteboard, MoM A4, Kop Surat, Dokumentasi, & Asisten AI)
    Route::get('tools/whiteboards', [WorkspaceToolController::class, 'indexWhiteboards']);
    Route::post('tools/whiteboards', [WorkspaceToolController::class, 'storeWhiteboard']);
    Route::put('tools/whiteboards/{whiteboard}', [WorkspaceToolController::class, 'updateWhiteboard']);
    Route::delete('tools/whiteboards/{whiteboard}', [WorkspaceToolController::class, 'destroyWhiteboard']);

    Route::get('tools/letterheads', [WorkspaceToolController::class, 'indexLetterheads']);
    Route::post('tools/letterheads', [WorkspaceToolController::class, 'storeLetterhead'])->middleware('throttle:uploads');
    Route::post('tools/letterheads/{letterhead}', [WorkspaceToolController::class, 'updateLetterhead'])->middleware('throttle:uploads');
    Route::delete('tools/letterheads/{letterhead}', [WorkspaceToolController::class, 'destroyLetterhead']);

    Route::get('tools/meeting-notes', [WorkspaceToolController::class, 'indexMeetingNotes']);
    Route::post('tools/meeting-notes', [WorkspaceToolController::class, 'storeMeetingNote']);
    Route::put('tools/meeting-notes/{meetingNote}', [WorkspaceToolController::class, 'updateMeetingNote']);
    Route::delete('tools/meeting-notes/{meetingNote}', [WorkspaceToolController::class, 'destroyMeetingNote']);
    Route::post('tools/meeting-notes/{meetingNote}/evidence', [WorkspaceToolController::class, 'uploadMomEvidence'])->middleware('throttle:uploads');
    Route::delete('tools/meeting-notes/{meetingNote}/evidence/{evidenceId}', [WorkspaceToolController::class, 'deleteMomEvidence']);

    Route::get('tools/mom/ai-models', [WorkspaceToolController::class, 'listAiModels']);
    Route::post('tools/mom/generate-ai', [WorkspaceToolController::class, 'generateMomWithAi']);

    // Pengajuan Keluhan Pengguna -> Admin
    Route::get('complaints', [ComplaintController::class, 'index']);
    Route::post('complaints', [ComplaintController::class, 'store'])->middleware('throttle:uploads');
    Route::put('complaints/{complaint}/respond', [ComplaintController::class, 'respond']);
    Route::delete('complaints/{complaint}', [ComplaintController::class, 'destroy']);

    // Pusat Kontrol Admin: Log Aktivitas, Error Log, & Backup Sistem (Khusus Admin)
    Route::get('admin/logs', [AdminSystemController::class, 'indexLogs']);
    Route::delete('admin/logs/prune', [AdminSystemController::class, 'pruneLogs']);
    Route::get('admin/error-logs', [AdminSystemController::class, 'serverErrorLog']);
    Route::get('admin/backups', [AdminSystemController::class, 'listBackups']);
    Route::post('admin/backups', [AdminSystemController::class, 'createBackup']);
    Route::get('admin/backups/{filename}/download', [AdminSystemController::class, 'downloadBackup']);
    Route::delete('admin/backups/{filename}', [AdminSystemController::class, 'deleteBackup']);

    // Logout
    Route::post('/logout', function (Request $request) {
        $user = $request->user();
        SystemLogService::record(
            category: 'auth',
            action: 'auth.logout',
            description: "{$user->name} keluar dari sesi Sela.",
            level: 'info',
            statusCode: 200,
            actor: $user
        );
        $user->currentAccessToken()->delete();
        return response()->json(['message' => 'Logged out successfully']);
    });
});
