<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\AppNotification;
use App\Models\User;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AnnouncementController extends Controller
{
    use AuthorizesRequests;

    /**
     * Tampilkan daftar pengumuman (difilter bulan/tahun & hak visibilitas penerima).
     */
    public function index(Request $request)
    {
        $validated = $request->validate([
            'year' => 'required|integer|min:2000|max:2099',
            'month' => 'required|integer|min:1|max:12',
        ]);

        /** @var \App\Models\User $user */
        $user = Auth::user();
        $year = (int) $validated['year'];
        $month = (int) $validated['month'];

        $startDate = Carbon::create($year, $month, 1)->startOfMonth()->subDays(7);
        $endDate = Carbon::create($year, $month, 1)->endOfMonth()->addDays(7);

        $query = Announcement::with([
            'user:id,name,profile_photo_path',
            'recipients:id,name,division',
        ])
            ->where(function ($query) use ($startDate, $endDate) {
                $query->whereBetween('start_date', [$startDate, $endDate])
                    ->orWhereBetween('end_date', [$startDate, $endDate])
                    ->orWhere(function ($q) use ($startDate, $endDate) {
                        $q->where('start_date', '<', $startDate)
                            ->where('end_date', '>', $endDate);
                    });
            });

        // Filter visibilitas: Admin melihat semua; pengguna lain melihat pengumuman umum, buatannya sendiri, atau yang ditujukan padanya
        if (!$user->isAdmin()) {
            $query->where(function ($q) use ($user) {
                $q->where('audience_type', 'all')
                    ->orWhereNull('audience_type')
                    ->orWhere('user_id', $user->id)
                    ->orWhereHas('recipients', fn($r) => $r->where('users.id', $user->id));
            });
        }

        return response()->json($query->orderBy('start_date')->get());
    }

    /**
     * Simpan pengumuman baru + kirim notifikasi ke Kotak Masuk penerima.
     */
    public function store(Request $request)
    {
        $this->authorize('create', Announcement::class);

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'content' => 'nullable|string|max:5000',
            'start_date' => 'required|date',
            'end_date' => 'required|date|after_or_equal:start_date',
            'color' => 'nullable|string|max:7',
            'audience_type' => ['sometimes', Rule::in(['all', 'selected'])],
            'recipient_ids' => ['required_if:audience_type,selected', 'array'],
            'recipient_ids.*' => ['integer', 'exists:users,id'],
            'notify_inbox' => ['sometimes', 'boolean'],
        ]);

        /** @var \App\Models\User $user */
        $user = Auth::user();
        $audienceType = $validated['audience_type'] ?? 'all';
        $notifyInbox = $request->has('notify_inbox') ? $request->boolean('notify_inbox') : true;

        $announcement = $user->announcements()->create([
            'title' => trim($validated['title']),
            'content' => $validated['content'] ?? null,
            'start_date' => $validated['start_date'],
            'end_date' => $validated['end_date'],
            'color' => $validated['color'] ?? '#1F4D3A',
            'audience_type' => $audienceType,
        ]);

        $recipientIds = [];
        if ($audienceType === 'selected') {
            $recipientIds = collect($validated['recipient_ids'] ?? [])
                ->map(fn($id) => (int) $id)
                ->unique()
                ->values()
                ->all();
            $announcement->recipients()->sync($recipientIds);
        }

        // Kirim notifikasi Kotak Masuk secara bulk (1 query, tanpa N+1)
        if ($notifyInbox) {
            $targetIds = $audienceType === 'all'
                ? User::where('id', '!=', $user->id)->pluck('id')->all()
                : array_values(array_filter($recipientIds, fn($id) => $id !== (int) $user->id));

            $this->dispatchInboxNotifications($announcement, $user, $targetIds);
        }

        return response()->json(
            $announcement->load(['user:id,name,profile_photo_path', 'recipients:id,name,division']),
            201
        );
    }

    /**
     * Tampilkan detail satu pengumuman.
     */
    public function show(Announcement $announcement)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (
            !$user->isAdmin() &&
            $announcement->audience_type === 'selected' &&
            $announcement->user_id !== $user->id &&
            !$announcement->recipients()->where('users.id', $user->id)->exists()
        ) {
            abort(403, 'Anda tidak memiliki akses ke pengumuman ini.');
        }

        return response()->json(
            $announcement->load(['user:id,name,profile_photo_path', 'recipients:id,name,division'])
        );
    }

    /**
     * Perbarui pengumuman dan daftar penerima.
     */
    public function update(Request $request, Announcement $announcement)
    {
        $this->authorize('update', $announcement);

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'content' => 'nullable|string|max:5000',
            'start_date' => 'required|date',
            'end_date' => 'required|date|after_or_equal:start_date',
            'color' => 'nullable|string|max:7',
            'audience_type' => ['sometimes', Rule::in(['all', 'selected'])],
            'recipient_ids' => ['required_if:audience_type,selected', 'array'],
            'recipient_ids.*' => ['integer', 'exists:users,id'],
            'notify_inbox' => ['sometimes', 'boolean'],
        ]);

        /** @var \App\Models\User $user */
        $user = Auth::user();
        $audienceType = $validated['audience_type'] ?? $announcement->audience_type ?? 'all';
        $previousRecipientIds = $announcement->recipients()->pluck('users.id')->all();

        $announcement->update([
            'title' => trim($validated['title']),
            'content' => $validated['content'] ?? null,
            'start_date' => $validated['start_date'],
            'end_date' => $validated['end_date'],
            'color' => $validated['color'] ?? $announcement->color,
            'audience_type' => $audienceType,
        ]);

        if ($audienceType === 'selected') {
            $newIds = collect($validated['recipient_ids'] ?? [])
                ->map(fn($id) => (int) $id)
                ->unique()
                ->values()
                ->all();
            $announcement->recipients()->sync($newIds);

            if ($request->boolean('notify_inbox')) {
                $addedIds = array_values(array_diff($newIds, $previousRecipientIds, [(int) $user->id]));
                $this->dispatchInboxNotifications($announcement, $user, $addedIds);
            }
        } else {
            $announcement->recipients()->detach();
        }

        return response()->json(
            $announcement->fresh()->load(['user:id,name,profile_photo_path', 'recipients:id,name,division'])
        );
    }

    /**
     * Hapus pengumuman.
     */
    public function destroy(Announcement $announcement)
    {
        $this->authorize('delete', $announcement);
        $announcement->delete();

        return response()->noContent();
    }

    private function dispatchInboxNotifications(Announcement $announcement, User $actor, array $targetUserIds): void
    {
        if (empty($targetUserIds)) {
            return;
        }

        $now = now();
        $dateRange = $announcement->start_date?->format('d M Y');
        if ($announcement->end_date && !$announcement->end_date->isSameDay($announcement->start_date)) {
            $dateRange .= ' - ' . $announcement->end_date->format('d M Y');
        }

        $snippet = $announcement->content
            ? Str::limit(trim($announcement->content), 140)
            : "Jadwal: {$dateRange}";

        $scopeLabel = $announcement->audience_type === 'selected' ? 'Pengumuman Khusus' : 'Pengumuman Baru';

        $rows = [];
        foreach ($targetUserIds as $uid) {
            $rows[] = [
                'user_id' => (int) $uid,
                'actor_id' => $actor->id,
                'type' => 'announcement',
                'title' => "{$scopeLabel}: {$announcement->title}",
                'message' => "{$actor->name} membagikan pengumuman ({$dateRange}). {$snippet}",
                'task_id' => null,
                'project_id' => null,
                'read_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        AppNotification::insert($rows);
    }
}
