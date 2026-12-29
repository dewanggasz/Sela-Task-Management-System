<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\Complaint;
use App\Models\User;
use App\Services\SecureUploadService;
use App\Services\SystemLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ComplaintController extends Controller
{
    public function index(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = $request->user();
        $isAdmin = $user->isAdmin() || $user->hasPermission('complaints.manage');

        $baseQuery = Complaint::query();
        if (!$isAdmin) {
            $baseQuery->where('user_id', $user->id);
        }

        $counts = [
            'open' => (clone $baseQuery)->where('status', 'open')->count(),
            'in_progress' => (clone $baseQuery)->where('status', 'in_progress')->count(),
            'resolved' => (clone $baseQuery)->where('status', 'resolved')->count(),
            'rejected' => (clone $baseQuery)->where('status', 'rejected')->count(),
        ];

        $query = (clone $baseQuery)
            ->with(['user:id,name,jabatan,division,profile_photo_path', 'handler:id,name'])
            ->orderByDesc('created_at');

        if ($status = trim((string) $request->input('status', ''))) {
            $query->where('status', $status);
        }

        if ($category = trim((string) $request->input('category', ''))) {
            $query->where('category', $category);
        }

        if ($priority = trim((string) $request->input('priority', ''))) {
            $query->where('priority', $priority);
        }

        if ($search = trim((string) $request->input('q', ''))) {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $search) . '%';
            $query->where(function ($sub) use ($like) {
                $sub->where('title', 'like', $like)
                    ->orWhere('ticket_code', 'like', $like)
                    ->orWhere('description', 'like', $like);
            });
        }

        $perPage = min(40, max(10, (int) $request->input('per_page', 15)));
        $paginated = $query->paginate($perPage);

        return response()->json([
            'data' => $paginated->items(),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
            'counts' => $counts,
            'is_admin' => $isAdmin,
        ]);
    }

    public function store(Request $request, SecureUploadService $uploadService)
    {
        /** @var \App\Models\User $user */
        $user = $request->user();

        $validated = $request->validate([
            'title' => 'required|string|max:180',
            'category' => ['required', Rule::in(['technical', 'account', 'workflow', 'suggestion', 'other'])],
            'priority' => ['required', Rule::in(['low', 'normal', 'urgent'])],
            'description' => 'required|string|min:10|max:5000',
            'attachment' => 'nullable|image|mimes:png,jpg,jpeg,webp|max:5120',
        ]);

        $attachmentPath = null;
        if ($request->hasFile('attachment')) {
            $attachmentPath = $uploadService->storeSafeImage($request->file('attachment'), 'complaints', 2000);
        }

        $ticketCode = 'KLH-' . now()->format('Ym') . '-' . strtoupper(Str::random(4));

        $complaint = Complaint::create([
            'user_id' => $user->id,
            'ticket_code' => $ticketCode,
            'title' => trim($validated['title']),
            'category' => $validated['category'],
            'priority' => $validated['priority'],
            'description' => trim($validated['description']),
            'attachment_path' => $attachmentPath,
            'status' => 'open',
        ]);

        // Kirim notifikasi Kotak Masuk ke seluruh Admin
        $adminIds = User::where('role', 'admin')->where('id', '!=', $user->id)->pluck('id');
        foreach ($adminIds as $adminId) {
            AppNotification::create([
                'user_id' => $adminId,
                'actor_id' => $user->id,
                'type' => 'complaint_new',
                'title' => "Keluhan Baru [{$ticketCode}]",
                'message' => "{$user->name} mengajukan keluhan: {$complaint->title}",
            ]);
        }

        SystemLogService::record(
            category: 'complaint',
            action: 'complaint.created',
            description: "{$user->name} mengajukan keluhan {$ticketCode}: {$complaint->title}",
            level: 'info'
        );

        return response()->json([
            'message' => "Pengajuan keluhan berhasil dikirim dengan nomor tiket {$ticketCode}.",
            'data' => $complaint->load(['user:id,name,jabatan,division,profile_photo_path', 'handler:id,name']),
        ], 201);
    }

    public function respond(Request $request, Complaint $complaint)
    {
        /** @var \App\Models\User $admin */
        $admin = $request->user();
        if (!$admin->isAdmin() && !$admin->hasPermission('complaints.manage')) {
            abort(403, 'Anda tidak memiliki izin untuk menanggapi dan mengubah status keluhan.');
        }

        $validated = $request->validate([
            'status' => ['required', Rule::in(['open', 'in_progress', 'resolved', 'rejected'])],
            'admin_response' => 'nullable|string|max:5000',
        ]);

        $complaint->update([
            'status' => $validated['status'],
            'admin_response' => isset($validated['admin_response']) ? trim((string) $validated['admin_response']) : $complaint->admin_response,
            'handled_by' => $admin->id,
            'resolved_at' => in_array($validated['status'], ['resolved', 'rejected'], true) ? now() : null,
        ]);

        $statusLabels = [
            'open' => 'Menunggu',
            'in_progress' => 'Diproses',
            'resolved' => 'Selesai',
            'rejected' => 'Ditolak',
        ];
        $label = $statusLabels[$validated['status']] ?? $validated['status'];

        if ($complaint->user_id !== $admin->id) {
            AppNotification::create([
                'user_id' => $complaint->user_id,
                'actor_id' => $admin->id,
                'type' => 'complaint_updated',
                'title' => "Pembaruan Keluhan [{$complaint->ticket_code}]",
                'message' => "Admin memperbarui status keluhan \"{$complaint->title}\" menjadi {$label}.",
            ]);
        }

        SystemLogService::record(
            category: 'complaint',
            action: 'complaint.responded',
            description: "{$admin->name} menanggapi keluhan {$complaint->ticket_code} (Status: {$label}).",
            level: 'info'
        );

        return response()->json([
            'message' => 'Tanggapan keluhan berhasil disimpan.',
            'data' => $complaint->fresh()->load(['user:id,name,jabatan,division,profile_photo_path', 'handler:id,name']),
        ]);
    }

    public function destroy(Request $request, Complaint $complaint)
    {
        /** @var \App\Models\User $user */
        $user = $request->user();
        $isOwnerOpen = $complaint->user_id === $user->id && $complaint->status === 'open';

        if (!$user->isAdmin() && !$user->hasPermission('complaints.manage') && !$isOwnerOpen) {
            abort(403, 'Keluhan yang sudah diproses hanya dapat dihapus oleh pengelola keluhan / Admin.');
        }

        if ($complaint->attachment_path) {
            Storage::disk('public')->delete($complaint->attachment_path);
        }

        $code = $complaint->ticket_code;
        $complaint->delete();

        SystemLogService::record(
            category: 'complaint',
            action: 'complaint.deleted',
            description: "{$user->name} menghapus tiket keluhan {$code}.",
            level: 'warning'
        );

        return response()->noContent();
    }
}
