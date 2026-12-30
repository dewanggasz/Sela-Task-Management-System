<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\Poll;
use App\Models\PollOption;
use App\Models\PollVote;
use App\Models\User;
use App\Services\SecureUploadService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class PollController extends Controller
{
    private function canViewPoll(User $user, Poll $poll): bool
    {
        if ($user->isAdmin() || (int) $poll->user_id === (int) $user->id) {
            return true;
        }
        if ($poll->audience_type === 'all') {
            return true;
        }
        return $poll->participants()->where('users.id', $user->id)->exists();
    }

    private function canManagePoll(User $user, Poll $poll): bool
    {
        return $user->isAdmin() || (int) $poll->user_id === (int) $user->id;
    }

    private function notifyPollUsers(array $recipientIds, User $actor, string $type, string $title, string $message): void
    {
        $now = now();
        $rows = [];
        foreach (array_unique(array_map('intval', $recipientIds)) as $uid) {
            if ($uid <= 0 || $uid === (int) $actor->id) {
                continue;
            }
            $rows[] = [
                'user_id' => $uid,
                'actor_id' => $actor->id,
                'type' => $type,
                'title' => $title,
                'message' => $message,
                'task_id' => null,
                'project_id' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        if (!empty($rows)) {
            AppNotification::insert($rows);
        }
    }

    private function autoCloseExpiredPolls(): void
    {
        $expired = Poll::with(['options.votes', 'participants', 'user'])
            ->where('status', 'open')
            ->whereNotNull('closes_at')
            ->where('closes_at', '<=', now())
            ->get();

        foreach ($expired as $poll) {
            $updated = Poll::where('id', $poll->id)
                ->where('status', 'open')
                ->update(['status' => 'closed', 'closed_at' => now()]);

            if ($updated > 0 && $poll->user) {
                $this->notifyClosedResult($poll->fresh()->load(['options.votes', 'participants']), $poll->user);
            }
        }
    }

    private function notifyClosedResult(Poll $poll, User $actor): void
    {
        $winnerLabel = $this->resolveWinnerSummary($poll);
        $recipientIds = $poll->audience_type === 'all'
            ? User::pluck('id')->all()
            : array_merge([$poll->user_id], $poll->participants->pluck('id')->all());

        $this->notifyPollUsers(
            $recipientIds,
            $actor,
            'poll_closed',
            'Polling Ditutup & Hasil Tersedia',
            "Polling \"{$poll->title}\" telah ditutup. Hasil teratas: {$winnerLabel}."
        );
    }

    private function resolveWinnerSummary(Poll $poll): string
    {
        $counts = $poll->options->map(fn($opt) => [
            'label' => $opt->label,
            'count' => $opt->votes->count(),
        ])->sortByDesc('count')->values();

        if ($counts->isEmpty() || $counts[0]['count'] === 0) {
            return 'Belum ada suara masuk';
        }
        $top = $counts[0]['count'];
        $winners = $counts->where('count', $top)->pluck('label')->all();
        return implode(', ', $winners) . " ({$top} suara)";
    }

    private function formatPoll(Poll $poll, User $user, int $totalAllUsers): array
    {
        $allVotes = $poll->options->flatMap(fn($o) => $o->votes);
        $uniqueVoterIds = $allVotes->pluck('user_id')->unique()->values();
        $totalVotes = $allVotes->count();
        $totalVoters = $uniqueVoterIds->count();
        $invitedCount = $poll->audience_type === 'all'
            ? $totalAllUsers
            : $poll->participants->count();

        $myOptionIds = $allVotes
            ->where('user_id', $user->id)
            ->pluck('poll_option_id')
            ->map(fn($id) => (int) $id)
            ->values()
            ->all();

        $maxOptionVotes = $poll->options->map(fn($o) => $o->votes->count())->max() ?? 0;
        $winnerOptionIds = $maxOptionVotes > 0
            ? $poll->options->filter(fn($o) => $o->votes->count() === $maxOptionVotes)->pluck('id')->values()->all()
            : [];

        $isOpen = $poll->status === 'open' && (!$poll->closes_at || $poll->closes_at->gt(now()));
        $isInvited = $poll->audience_type === 'all'
            || (int) $poll->user_id === (int) $user->id
            || $poll->participants->contains('id', $user->id);

        return [
            'id' => $poll->id,
            'user_id' => $poll->user_id,
            'title' => $poll->title,
            'description' => $poll->description,
            'allow_multiple' => (bool) $poll->allow_multiple,
            'is_anonymous' => (bool) $poll->is_anonymous,
            'audience_type' => $poll->audience_type,
            'status' => $isOpen ? 'open' : 'closed',
            'closes_at' => $poll->closes_at?->toISOString(),
            'closed_at' => $poll->closed_at?->toISOString(),
            'created_at' => $poll->created_at?->toISOString(),
            'total_votes' => $totalVotes,
            'total_voters' => $totalVoters,
            'invited_count' => $invitedCount,
            'participation_rate' => $invitedCount > 0 ? (int) round(($totalVoters / $invitedCount) * 100) : 0,
            'my_option_ids' => $myOptionIds,
            'has_voted' => !empty($myOptionIds),
            'winner_option_ids' => $winnerOptionIds,
            'can_vote' => $isOpen && $isInvited,
            'can_manage' => $this->canManagePoll($user, $poll),
            'user' => $poll->user ? [
                'id' => $poll->user->id,
                'name' => $poll->user->name,
                'division' => $poll->user->division,
                'profile_photo_url' => $poll->user->profile_photo_url,
            ] : null,
            'participants' => $poll->participants->map(fn($p) => [
                'id' => $p->id,
                'name' => $p->name,
                'division' => $p->division,
                'profile_photo_url' => $p->profile_photo_url,
            ])->values(),
            'options' => $poll->options->map(function ($opt) use ($totalVotes, $totalVoters, $poll, $winnerOptionIds) {
                $cnt = $opt->votes->count();
                $denom = $poll->allow_multiple ? max(1, $totalVoters) : max(1, $totalVotes);
                return [
                    'id' => $opt->id,
                    'label' => $opt->label,
                    'description' => $opt->description,
                    'media_url' => $opt->media_url,
                    'media_original_name' => $opt->media_original_name,
                    'media_type' => $opt->media_type,
                    'position' => (int) $opt->position,
                    'votes_count' => $cnt,
                    'percentage' => $totalVotes > 0 ? (int) round(($cnt / $denom) * 100) : 0,
                    'is_winner' => in_array($opt->id, $winnerOptionIds, true),
                    'voters' => $poll->is_anonymous ? [] : $opt->votes->map(fn($v) => $v->user ? [
                        'id' => $v->user->id,
                        'name' => $v->user->name,
                        'division' => $v->user->division,
                        'profile_photo_url' => $v->user->profile_photo_url,
                    ] : null)->filter()->values(),
                ];
            })->values(),
        ];
    }

    public function index(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $this->autoCloseExpiredPolls();

        $statusFilter = trim((string) $request->input('status', 'all'));
        $search = trim((string) $request->input('q', ''));

        $query = Poll::with(['user', 'participants', 'options.votes.user']);

        if (!$user->isAdmin()) {
            $query->where(function ($q) use ($user) {
                $q->where('audience_type', 'all')
                    ->orWhere('user_id', $user->id)
                    ->orWhereHas('participants', fn($p) => $p->where('users.id', $user->id));
            });
        }

        if (in_array($statusFilter, ['open', 'closed'], true)) {
            $query->where('status', $statusFilter);
        }

        if ($search !== '') {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $search) . '%';
            $query->where(fn($q) => $q->where('title', 'like', $like)->orWhere('description', 'like', $like));
        }

        $polls = $query->orderByRaw("CASE WHEN status = 'open' THEN 0 ELSE 1 END")
            ->orderByDesc('created_at')
            ->get();

        $totalAllUsers = User::count();

        return response()->json([
            'data' => $polls->map(fn($p) => $this->formatPoll($p, $user, $totalAllUsers))->values(),
            'can_create' => $user->hasPermission('polls.create') || $user->isAdmin(),
        ]);
    }

    public function store(Request $request, SecureUploadService $uploadService)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$user->hasPermission('polls.create') && !$user->isAdmin()) {
            abort(403, 'Anda tidak memiliki izin membuat polling baru.');
        }

        // Dukung payload multipart/form-data (options & participant_ids bisa berupa JSON string)
        if (is_string($request->input('options'))) {
            $decodedOptions = json_decode($request->input('options'), true);
            if (is_array($decodedOptions)) {
                $request->merge(['options' => $decodedOptions]);
            }
        }
        if (is_string($request->input('participant_ids'))) {
            $decodedPids = json_decode($request->input('participant_ids'), true);
            if (is_array($decodedPids)) {
                $request->merge(['participant_ids' => $decodedPids]);
            }
        }

        $validated = $request->validate([
            'title' => 'required|string|max:200',
            'description' => 'nullable|string|max:3000',
            'allow_multiple' => 'sometimes|boolean',
            'is_anonymous' => 'sometimes|boolean',
            'audience_type' => ['sometimes', Rule::in(['all', 'selected'])],
            'participant_ids' => 'required_if:audience_type,selected|array',
            'participant_ids.*' => 'integer|exists:users,id',
            'closes_at' => 'nullable|date|after:now',
            'options' => 'required|array|min:2|max:15',
            'options.*.label' => 'required|string|max:200',
            'options.*.description' => 'nullable|string|max:500',
            'option_files' => 'sometimes|array',
            'option_files.*' => 'nullable|file|max:8192|mimes:jpg,jpeg,png,webp,gif,pdf,doc,docx,xls,xlsx,ppt,pptx',
        ]);

        $audienceType = $validated['audience_type'] ?? 'all';
        $closesAt = !empty($validated['closes_at'])
            ? Carbon::parse($validated['closes_at'])->timezone(config('app.timezone'))
            : null;

        // Proses upload media per opsi terlebih dahulu sebelum transaksi DB
        $uploadedOptionMedia = [];
        $optionFiles = $request->file('option_files', []);
        foreach ($validated['options'] as $idx => $opt) {
            if (!empty($optionFiles[$idx])) {
                $file = $optionFiles[$idx];
                $ext = strtolower($file->getClientOriginalExtension());
                $stored = $uploadService->storeSafeAttachment($file, 'polls/media');
                $mediaType = $stored['resolved_type'] === 'image' ? 'image' : ($ext === 'pdf' ? 'pdf' : 'file');
                $uploadedOptionMedia[$idx] = [
                    'media_path' => $stored['path'],
                    'media_original_name' => $stored['original_name'],
                    'media_type' => $mediaType,
                ];
            }
        }

        $poll = DB::transaction(function () use ($user, $validated, $audienceType, $closesAt, $uploadedOptionMedia) {
            $poll = Poll::create([
                'user_id' => $user->id,
                'title' => trim($validated['title']),
                'description' => $validated['description'] ?? null,
                'allow_multiple' => (bool) ($validated['allow_multiple'] ?? false),
                'is_anonymous' => (bool) ($validated['is_anonymous'] ?? false),
                'audience_type' => $audienceType,
                'status' => 'open',
                'closes_at' => $closesAt,
            ]);

            foreach ($validated['options'] as $idx => $opt) {
                $media = $uploadedOptionMedia[$idx] ?? [];
                PollOption::create([
                    'poll_id' => $poll->id,
                    'label' => trim($opt['label']),
                    'description' => !empty($opt['description']) ? trim($opt['description']) : null,
                    'media_path' => $media['media_path'] ?? null,
                    'media_original_name' => $media['media_original_name'] ?? null,
                    'media_type' => $media['media_type'] ?? null,
                    'position' => $idx,
                ]);
            }

            $recipientIds = [];
            if ($audienceType === 'selected') {
                $pids = array_values(array_unique(array_merge([$user->id], array_map('intval', $validated['participant_ids'] ?? []))));
                $poll->participants()->sync($pids);
                $recipientIds = $pids;
            } else {
                $recipientIds = User::pluck('id')->all();
            }

            $this->notifyPollUsers(
                $recipientIds,
                $user,
                'poll_invited',
                'Undangan Polling Baru',
                "{$user->name} mengundang Anda untuk memberikan suara pada polling \"{$poll->title}\"."
            );

            return $poll;
        });

        $poll->load(['user', 'participants', 'options.votes.user']);
        return response()->json([
            'data' => $this->formatPoll($poll, $user, User::count()),
        ], 201);
    }

    public function vote(Request $request, Poll $poll)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $poll->loadMissing('participants');

        if (!$this->canViewPoll($user, $poll)) {
            abort(403, 'Anda tidak termasuk dalam daftar peserta polling ini.');
        }

        if ($poll->status !== 'open' || ($poll->closes_at && $poll->closes_at->lte(now()))) {
            abort(422, 'Polling ini sudah ditutup dan tidak menerima suara baru.');
        }

        $validated = $request->validate([
            'option_ids' => ['required', 'array', 'min:1'],
            'option_ids.*' => ['integer'],
        ]);

        $optionIds = array_values(array_unique(array_map('intval', $validated['option_ids'])));
        if (!$poll->allow_multiple && count($optionIds) > 1) {
            abort(422, 'Polling ini hanya memperbolehkan memilih 1 opsi.');
        }

        $validIds = $poll->options()->whereIn('id', $optionIds)->pluck('id')->map(fn($id) => (int) $id)->all();
        if (count($validIds) !== count($optionIds)) {
            abort(422, 'Pilihan polling tidak valid.');
        }

        DB::transaction(function () use ($poll, $user, $validIds) {
            PollVote::where('poll_id', $poll->id)->where('user_id', $user->id)->delete();
            $now = now();
            $rows = array_map(fn($oid) => [
                'poll_id' => $poll->id,
                'poll_option_id' => $oid,
                'user_id' => $user->id,
                'created_at' => $now,
                'updated_at' => $now,
            ], $validIds);
            PollVote::insert($rows);
        });

        $freshPoll = $poll->fresh()->load(['user', 'participants', 'options.votes.user']);
        return response()->json([
            'data' => $this->formatPoll($freshPoll, $user, User::count()),
            'message' => 'Suara Anda berhasil disimpan.',
        ]);
    }

    public function close(Poll $poll)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$this->canManagePoll($user, $poll)) {
            abort(403, 'Hanya pembuat polling atau Admin yang dapat menutup polling ini.');
        }

        $claimed = Poll::where('id', $poll->id)
            ->where('status', 'open')
            ->update(['status' => 'closed', 'closed_at' => now()]);

        $fresh = $poll->fresh()->load(['user', 'participants', 'options.votes.user']);
        if ($claimed > 0) {
            $this->notifyClosedResult($fresh, $user);
        }

        return response()->json([
            'data' => $this->formatPoll($fresh, $user, User::count()),
            'message' => 'Polling telah ditutup dan notifikasi hasil telah dikirim ke peserta.',
        ]);
    }

    public function destroy(Poll $poll)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$this->canManagePoll($user, $poll)) {
            abort(403, 'Hanya pembuat polling atau Admin yang dapat menghapus polling ini.');
        }

        $mediaPaths = $poll->options()->pluck('media_path')->filter()->all();
        $poll->delete();
        foreach ($mediaPaths as $path) {
            Storage::disk('public')->delete($path);
        }

        return response()->noContent();
    }
}
