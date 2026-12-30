<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\MeetingNote;
use App\Models\MomLetterhead;
use App\Models\User;
use App\Models\Whiteboard;
use App\Services\SecureUploadService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class WorkspaceToolController extends Controller
{
    // =========================================================
    // WHITEBOARDS
    // =========================================================

    public function indexWhiteboards()
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        $boards = Whiteboard::with(['user:id,name,profile_photo_path', 'project:id,name,color'])
            ->where(function ($q) use ($user) {
                $q->where('user_id', $user->id)
                  ->orWhere('is_shared', true);
            })
            ->orderByDesc('updated_at')
            ->limit(50)
            ->get();

        return response()->json(['data' => $boards]);
    }

    public function storeWhiteboard(Request $request)
    {
        $validated = $request->validate([
            'title' => 'required|string|max:140',
            'project_id' => 'nullable|integer|exists:projects,id',
            'canvas_data' => 'nullable|string',
            'is_shared' => 'sometimes|boolean',
        ]);

        $board = Whiteboard::create([
            'user_id' => Auth::id(),
            'project_id' => $validated['project_id'] ?? null,
            'title' => $validated['title'],
            'canvas_data' => $validated['canvas_data'] ?? json_encode(['strokes' => [], 'stickies' => []]),
            'is_shared' => (bool) ($validated['is_shared'] ?? true),
        ]);

        return response()->json([
            'data' => $board->load(['user:id,name,profile_photo_path', 'project:id,name,color']),
        ], 201);
    }

    public function updateWhiteboard(Request $request, Whiteboard $whiteboard)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$whiteboard->is_shared && $whiteboard->user_id !== $user->id && !$user->isAdmin()) {
            abort(403, 'Anda tidak memiliki akses ke whiteboard ini.');
        }

        $validated = $request->validate([
            'title' => 'sometimes|required|string|max:140',
            'project_id' => 'nullable|integer|exists:projects,id',
            'canvas_data' => 'nullable|string',
            'is_shared' => 'sometimes|boolean',
        ]);

        $whiteboard->update($validated);

        return response()->json([
            'data' => $whiteboard->fresh()->load(['user:id,name,profile_photo_path', 'project:id,name,color']),
        ]);
    }

    public function destroyWhiteboard(Whiteboard $whiteboard)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if ($whiteboard->user_id !== $user->id && !$user->isAdmin()) {
            abort(403, 'Hanya pembuat whiteboard atau Admin yang dapat menghapus papan ini.');
        }

        $whiteboard->delete();
        return response()->noContent();
    }

    // =========================================================
    // MOM LETTERHEADS (KOP / HEADER / FOOTER UKURAN A4)
    // =========================================================

    public function indexLetterheads()
    {
        $items = MomLetterhead::with('user:id,name')
            ->orderByDesc('is_default')
            ->orderByDesc('updated_at')
            ->get();

        return response()->json(['data' => $items]);
    }

    public function storeLetterhead(Request $request, SecureUploadService $uploadService)
    {
        if (!$request->user()?->hasPermission('tools.letterhead_manage')) {
            abort(403, 'Anda tidak memiliki izin untuk mengunggah Kop Surat A4 perusahaan.');
        }
        $validated = $request->validate([
            'name' => 'required|string|max:120',
            'mode' => ['required', Rule::in(['full_page', 'header_footer'])],
            'full_page_image' => 'nullable|image|mimes:png,jpg,jpeg,webp|max:8192',
            'header_image' => 'nullable|image|mimes:png,jpg,jpeg,webp|max:8192',
            'footer_image' => 'nullable|image|mimes:png,jpg,jpeg,webp|max:8192',
            'margin_top_mm' => 'sometimes|integer|min:8|max:100',
            'margin_bottom_mm' => 'sometimes|integer|min:8|max:100',
            'margin_x_mm' => 'sometimes|integer|min:6|max:40',
            'is_default' => 'sometimes|boolean',
        ]);

        if ($validated['mode'] === 'full_page' && !$request->hasFile('full_page_image')) {
            return response()->json(['message' => 'Unggah gambar Kop A4 Penuh terlebih dahulu.'], 422);
        }
        if ($validated['mode'] === 'header_footer' && !$request->hasFile('header_image') && !$request->hasFile('footer_image')) {
            return response()->json(['message' => 'Unggah minimal gambar Header atau Footer A4.'], 422);
        }

        $fullPagePath = $request->hasFile('full_page_image')
            ? $uploadService->storeSafeImage($request->file('full_page_image'), 'mom-letterheads', 3600)
            : null;
        $headerPath = $request->hasFile('header_image')
            ? $uploadService->storeSafeImage($request->file('header_image'), 'mom-letterheads', 3600)
            : null;
        $footerPath = $request->hasFile('footer_image')
            ? $uploadService->storeSafeImage($request->file('footer_image'), 'mom-letterheads', 3600)
            : null;

        $isDefault = (bool) ($validated['is_default'] ?? false);
        if ($isDefault || MomLetterhead::count() === 0) {
            MomLetterhead::query()->update(['is_default' => false]);
            $isDefault = true;
        }

        $letterhead = MomLetterhead::create([
            'user_id' => Auth::id(),
            'name' => $validated['name'],
            'mode' => $validated['mode'],
            'full_page_path' => $fullPagePath,
            'header_path' => $headerPath,
            'footer_path' => $footerPath,
            'margin_top_mm' => $validated['margin_top_mm'] ?? 36,
            'margin_bottom_mm' => $validated['margin_bottom_mm'] ?? 28,
            'margin_x_mm' => $validated['margin_x_mm'] ?? 16,
            'is_default' => $isDefault,
        ]);

        return response()->json(['data' => $letterhead->load('user:id,name')], 201);
    }

    public function updateLetterhead(Request $request, MomLetterhead $letterhead, SecureUploadService $uploadService)
    {
        if (!$request->user()?->hasPermission('tools.letterhead_manage')) {
            abort(403, 'Anda tidak memiliki izin untuk mengubah Kop Surat A4 perusahaan.');
        }
        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:120',
            'mode' => ['sometimes', Rule::in(['full_page', 'header_footer'])],
            'full_page_image' => 'nullable|image|mimes:png,jpg,jpeg,webp|max:8192',
            'header_image' => 'nullable|image|mimes:png,jpg,jpeg,webp|max:8192',
            'footer_image' => 'nullable|image|mimes:png,jpg,jpeg,webp|max:8192',
            'margin_top_mm' => 'sometimes|integer|min:8|max:100',
            'margin_bottom_mm' => 'sometimes|integer|min:8|max:100',
            'margin_x_mm' => 'sometimes|integer|min:6|max:40',
            'is_default' => 'sometimes|boolean',
        ]);

        if ($request->hasFile('full_page_image')) {
            $newPath = $uploadService->storeSafeImage($request->file('full_page_image'), 'mom-letterheads', 3600);
            if ($letterhead->full_page_path) Storage::disk('public')->delete($letterhead->full_page_path);
            $validated['full_page_path'] = $newPath;
        }
        if ($request->hasFile('header_image')) {
            $newPath = $uploadService->storeSafeImage($request->file('header_image'), 'mom-letterheads', 3600);
            if ($letterhead->header_path) Storage::disk('public')->delete($letterhead->header_path);
            $validated['header_path'] = $newPath;
        }
        if ($request->hasFile('footer_image')) {
            $newPath = $uploadService->storeSafeImage($request->file('footer_image'), 'mom-letterheads', 3600);
            if ($letterhead->footer_path) Storage::disk('public')->delete($letterhead->footer_path);
            $validated['footer_path'] = $newPath;
        }

        if (!empty($validated['is_default'])) {
            MomLetterhead::where('id', '!=', $letterhead->id)->update(['is_default' => false]);
        }

        $letterhead->update(collect($validated)->except(['full_page_image', 'header_image', 'footer_image'])->toArray());

        return response()->json(['data' => $letterhead->fresh()->load('user:id,name')]);
    }

    public function destroyLetterhead(MomLetterhead $letterhead)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$user->hasPermission('tools.letterhead_manage') || ($letterhead->user_id !== $user->id && !$user->isAdmin())) {
            abort(403, 'Anda tidak memiliki izin untuk menghapus template kop ini.');
        }

        foreach ([$letterhead->full_page_path, $letterhead->header_path, $letterhead->footer_path] as $path) {
            if ($path) Storage::disk('public')->delete($path);
        }

        $letterhead->delete();
        return response()->noContent();
    }

    // =========================================================
    // MOM (MINUTES OF MEETING) + EVIDENCE UPLOAD
    // =========================================================

    public function indexMeetingNotes()
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        $notes = MeetingNote::with(['user:id,name,profile_photo_path', 'project:id,name,color', 'letterhead'])
            ->where(function ($q) use ($user) {
                $q->where('user_id', $user->id)
                  ->orWhere('is_shared', true);
            })
            ->orderByDesc('meeting_date')
            ->orderByDesc('updated_at')
            ->limit(50)
            ->get();

        return response()->json(['data' => $notes]);
    }

    public function storeMeetingNote(Request $request)
    {
        $validated = $request->validate([
            'title' => 'required|string|max:160',
            'project_id' => 'nullable|integer|exists:projects,id',
            'meeting_date' => 'nullable|date',
            'meeting_time' => 'nullable|string|max:60',
            'location' => 'nullable|string|max:160',
            'info_header_label' => 'nullable|string|max:80',
            'attendees' => 'nullable|array',
            'summary' => 'nullable|string',
            'topics' => 'nullable|array',
            'action_items' => 'nullable|array',
            'evidence_images' => 'nullable|array',
            'theme' => ['nullable', 'string', 'max:30', 'regex:/^(forest|navy|gold|slate|teal|#[0-9a-fA-F]{6})$/'],
            'font_family' => ['nullable', Rule::in(['manrope', 'jakarta', 'inter', 'roboto', 'merriweather', 'georgia'])],
            'letterhead_id' => 'nullable|integer|exists:mom_letterheads,id',
            'show_action_items_in_pdf' => 'sometimes|boolean',
            'is_shared' => 'sometimes|boolean',
        ]);

        $note = MeetingNote::create([
            'user_id' => Auth::id(),
            'project_id' => $validated['project_id'] ?? null,
            'title' => $validated['title'],
            'meeting_date' => $validated['meeting_date'] ?? now()->format('Y-m-d'),
            'meeting_time' => $validated['meeting_time'] ?? null,
            'location' => $validated['location'] ?? null,
            'info_header_label' => $validated['info_header_label'] ?? 'Informasi Rapat',
            'attendees' => $validated['attendees'] ?? [],
            'summary' => $validated['summary'] ?? '',
            'topics' => $validated['topics'] ?? [],
            'action_items' => $validated['action_items'] ?? [],
            'evidence_images' => $validated['evidence_images'] ?? [],
            'theme' => $validated['theme'] ?? 'forest',
            'font_family' => $validated['font_family'] ?? 'manrope',
            'letterhead_id' => $validated['letterhead_id'] ?? null,
            'show_action_items_in_pdf' => (bool) ($validated['show_action_items_in_pdf'] ?? true),
            'is_shared' => (bool) ($validated['is_shared'] ?? true),
        ]);

        return response()->json([
            'data' => $note->load(['user:id,name,profile_photo_path', 'project:id,name,color', 'letterhead']),
        ], 201);
    }

    public function updateMeetingNote(Request $request, MeetingNote $meetingNote)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$meetingNote->is_shared && $meetingNote->user_id !== $user->id && !$user->isAdmin()) {
            abort(403, 'Anda tidak memiliki akses ke MoM ini.');
        }

        $validated = $request->validate([
            'title' => 'sometimes|required|string|max:160',
            'project_id' => 'nullable|integer|exists:projects,id',
            'meeting_date' => 'nullable|date',
            'meeting_time' => 'nullable|string|max:60',
            'location' => 'nullable|string|max:160',
            'info_header_label' => 'nullable|string|max:80',
            'attendees' => 'nullable|array',
            'summary' => 'nullable|string',
            'topics' => 'nullable|array',
            'action_items' => 'nullable|array',
            'evidence_images' => 'nullable|array',
            'theme' => ['nullable', 'string', 'max:30', 'regex:/^(forest|navy|gold|slate|teal|#[0-9a-fA-F]{6})$/'],
            'font_family' => ['nullable', Rule::in(['manrope', 'jakarta', 'inter', 'roboto', 'merriweather', 'georgia'])],
            'letterhead_id' => 'nullable|integer|exists:mom_letterheads,id',
            'show_action_items_in_pdf' => 'sometimes|boolean',
            'is_shared' => 'sometimes|boolean',
        ]);

        $meetingNote->update($validated);

        return response()->json([
            'data' => $meetingNote->fresh()->load(['user:id,name,profile_photo_path', 'project:id,name,color', 'letterhead']),
        ]);
    }

    public function destroyMeetingNote(MeetingNote $meetingNote)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if ($meetingNote->user_id !== $user->id && !$user->isAdmin()) {
            abort(403, 'Hanya pembuat MoM atau Admin yang dapat menghapus dokumen ini.');
        }

        foreach ($meetingNote->evidence_images ?? [] as $img) {
            if (!empty($img['path'])) {
                Storage::disk('public')->delete($img['path']);
            }
        }

        $meetingNote->delete();
        return response()->noContent();
    }

    public function uploadMomEvidence(Request $request, MeetingNote $meetingNote, SecureUploadService $uploadService)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$meetingNote->is_shared && $meetingNote->user_id !== $user->id && !$user->isAdmin()) {
            abort(403, 'Anda tidak memiliki akses ke dokumen MoM ini.');
        }

        $request->validate([
            'image' => 'required|image|mimes:png,jpg,jpeg,webp|max:8192',
            'caption' => 'nullable|string|max:200',
        ]);

        $path = $uploadService->storeSafeImage($request->file('image'), 'mom-evidence', 2400);
        $images = $meetingNote->evidence_images ?? [];
        $caption = trim((string) $request->input('caption', ''));
        $newItem = [
            'id' => (string) Str::uuid(),
            'path' => $path,
            'url' => SecureUploadService::publicUrl($path),
            'caption' => $caption,
            'show_caption' => $caption !== '',
            'scale' => 100,
        ];
        $images[] = $newItem;
        $meetingNote->update(['evidence_images' => $images]);

        return response()->json([
            'data' => $meetingNote->fresh()->load(['user:id,name,profile_photo_path', 'project:id,name,color', 'letterhead']),
            'uploaded' => $newItem,
        ], 201);
    }

    public function deleteMomEvidence(MeetingNote $meetingNote, string $evidenceId)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$meetingNote->is_shared && $meetingNote->user_id !== $user->id && !$user->isAdmin()) {
            abort(403, 'Anda tidak memiliki akses ke dokumen MoM ini.');
        }

        $images = $meetingNote->evidence_images ?? [];
        $remaining = [];
        foreach ($images as $img) {
            if (($img['id'] ?? '') === $evidenceId) {
                if (!empty($img['path'])) {
                    Storage::disk('public')->delete($img['path']);
                }
            } else {
                $remaining[] = $img;
            }
        }

        $meetingNote->update(['evidence_images' => $remaining]);

        return response()->json([
            'data' => $meetingNote->fresh()->load(['user:id,name,profile_photo_path', 'project:id,name,color', 'letterhead']),
        ]);
    }

    // =========================================================
    // ASISTEN AI PENYUSUN MOM (OPENAI-COMPATIBLE GATEWAY)
    // =========================================================

    public function listAiModels()
    {
        $baseUrl = config('services.ai_router.base_url');
        $apiKey = config('services.ai_router.api_key');
        $defaultModel = config('services.ai_router.model', 'auto');

        try {
            $req = Http::timeout(4)->acceptJson();
            if ($apiKey !== '') {
                $req = $req->withToken($apiKey);
            }
            $res = $req->get("{$baseUrl}/models");

            if ($res->successful()) {
                $models = collect($res->json('data', []))
                    ->map(fn($m) => $m['id'] ?? null)
                    ->filter()
                    ->values()
                    ->all();

                return response()->json([
                    'available' => true,
                    'default_model' => $defaultModel,
                    'models' => $models,
                ]);
            }
        } catch (\Throwable $e) {
            // Layanan AI belum aktif atau tidak terjangkau
        }

        return response()->json([
            'available' => false,
            'default_model' => $defaultModel,
            'models' => [],
        ]);
    }

    public function generateMomWithAi(Request $request)
    {
        $validated = $request->validate([
            'raw_notes' => 'required|string|min:10|max:20000',
            'model' => 'nullable|string|max:120',
            'meeting_date' => 'nullable|date',
            'meeting_time' => 'nullable|string|max:60',
            'location' => 'nullable|string|max:160',
            'use_offline_fallback' => 'sometimes|boolean',
        ]);

        $rawNotes = trim($validated['raw_notes']);
        $users = User::select(['id', 'name', 'jabatan', 'division'])->get();

        if (!empty($validated['use_offline_fallback'])) {
            return response()->json([
                'source' => 'offline_formatter',
                'data' => $this->offlineSmartFormat($rawNotes, $validated, $users),
            ]);
        }

        if (!$request->user()?->hasPermission('tools.ai_assistant')) {
            abort(403, 'Akun Anda tidak memiliki akses ke Asisten AI. Silakan gunakan tombol Format Otomatis.');
        }

        $baseUrl = config('services.ai_router.base_url');
        $apiKey = config('services.ai_router.api_key');
        $model = trim((string) ($validated['model'] ?? '')) ?: config('services.ai_router.model', 'auto');
        $timeout = (int) config('services.ai_router.timeout', 60);

        $teamHint = $users->map(fn($u) => "{$u->name} ({$u->jabatan})")->implode(', ');

        $systemPrompt = <<<PROMPT
Anda adalah Sekretaris Eksekutif Korporat profesional di Indonesia.
Tugas Anda adalah mengubah catatan rapat kasar / transkrip mentah menjadi dokumen Minutes of Meeting (MoM) yang rapi, terstruktur, jelas, dan berbahasa Indonesia bisnis yang profesional.

Daftar anggota tim internal perusahaan: {$teamHint}.

WAJIB kembalikan HANYA JSON valid (tanpa markdown code block, tanpa penjelasan tambahan) dengan struktur tepat berikut:
{
  "title": "Judul MoM singkat & profesional",
  "meeting_time": "Jam rapat jika disebut (misal 10:00 WIB) atau string kosong",
  "location": "Lokasi / platform rapat jika disebut (misal Zoom) atau string kosong",
  "attendees": ["Nama Peserta 1", "Nama Peserta 2"],
  "summary": "Ringkasan eksekutif singkat 1-2 kalimat",
  "topics": [
    {
      "topic": "Nama Topik Pembahasan 1",
      "points": [
        "Poin pembahasan rapi pertama.",
        "Poin pembahasan rapi kedua."
      ]
    }
  ],
  "action_items": [
    {
      "text": "Tindak lanjut konkret yang perlu dikerjakan",
      "assignee_name": "Nama PIC jika disebut atau string kosong",
      "due_date": "YYYY-MM-DD jika disebut atau null"
    }
  ]
}
PROMPT;

        try {
            $req = Http::timeout($timeout)->acceptJson();
            if ($apiKey !== '') {
                $req = $req->withToken($apiKey);
            }

            $response = $req->post("{$baseUrl}/chat/completions", [
                'model' => $model,
                'temperature' => 0.3,
                'messages' => [
                    ['role' => 'system', 'content' => $systemPrompt],
                    ['role' => 'user', 'content' => "Ubah catatan rapat mentah berikut menjadi MoM terstruktur:\n\n{$rawNotes}"],
                ],
            ]);

            if (!$response->successful()) {
                return response()->json([
                    'message' => 'Layanan Asisten AI sedang sibuk atau belum merespons. Silakan coba kembali beberapa saat lagi atau gunakan tombol Format Otomatis.',
                ], 502);
            }

            $content = (string) data_get($response->json(), 'choices.0.message.content', '');
            $cleaned = trim(preg_replace('/^```(?:json)?\s*|\s*```$/m', '', trim($content)));

            // Ekstrak blok JSON jika AI menambahkan teks di luar kurung kurawal
            if (preg_match('/\{[\s\S]*\}/', $cleaned, $matches)) {
                $cleaned = $matches[0];
            }

            $parsed = json_decode($cleaned, true);
            if (!is_array($parsed) || empty($parsed['topics'])) {
                return response()->json([
                    'message' => 'Asisten AI belum dapat menyusun format MoM dari catatan tersebut. Silakan ulangi atau gunakan tombol Format Otomatis.',
                ], 422);
            }

            $normalized = $this->normalizeMomPayload($parsed, $validated, $users);

            return response()->json([
                'source' => 'ai',
                'model' => $model,
                'data' => $normalized,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'message' => 'Layanan Asisten AI belum aktif saat ini. Silakan gunakan tombol Format Otomatis atau hubungi tim IT.',
            ], 503);
        }
    }

    private function normalizeMomPayload(array $parsed, array $input, $users): array
    {
        $topics = collect($parsed['topics'] ?? [])
            ->filter(fn($t) => !empty($t['topic']) || !empty($t['points']))
            ->values()
            ->map(function ($t, $idx) {
                $pts = collect($t['points'] ?? [])
                    ->map(fn($p) => trim((string) $p))
                    ->filter()
                    ->values()
                    ->all();

                return [
                    'id' => 'topic-' . (time() + $idx) . '-' . $idx,
                    'topic' => trim((string) ($t['topic'] ?? 'Pembahasan ' . ($idx + 1))),
                    'points' => !empty($pts) ? $pts : [''],
                ];
            })
            ->all();

        $actionItems = collect($parsed['action_items'] ?? [])
            ->filter(fn($a) => !empty($a['text']))
            ->values()
            ->map(function ($a, $idx) use ($users) {
                $matchedId = null;
                $nameHint = strtolower(trim((string) ($a['assignee_name'] ?? '')));
                if ($nameHint !== '') {
                    $found = $users->first(fn($u) => str_contains(strtolower($u->name), $nameHint) || str_contains($nameHint, strtolower(explode(' ', $u->name)[0])));
                    $matchedId = $found?->id;
                }

                return [
                    'id' => time() + $idx,
                    'text' => trim((string) $a['text']),
                    'assignee_id' => $matchedId,
                    'due_date' => !empty($a['due_date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $a['due_date']) ? $a['due_date'] : null,
                    'converted_task_id' => null,
                ];
            })
            ->all();

        return [
            'title' => trim((string) ($parsed['title'] ?? 'Minutes of Meeting')),
            'meeting_time' => trim((string) ($parsed['meeting_time'] ?? '')) ?: ($input['meeting_time'] ?? ''),
            'location' => trim((string) ($parsed['location'] ?? '')) ?: ($input['location'] ?? ''),
            'attendees' => collect($parsed['attendees'] ?? [])->map(fn($a) => trim((string) $a))->filter()->values()->all(),
            'summary' => trim((string) ($parsed['summary'] ?? '')),
            'topics' => $topics,
            'action_items' => $actionItems,
        ];
    }

    private function offlineSmartFormat(string $rawNotes, array $input, $users): array
    {
        $lines = collect(preg_split('/\r\n|\r|\n/', $rawNotes))
            ->map(fn($l) => trim($l))
            ->filter()
            ->values();

        $topics = [];
        $currentTopic = null;

        foreach ($lines as $line) {
            // Deteksi judul topik (baris berakhiran ":" atau diawali "#")
            if (str_starts_with($line, '#') || (str_ends_with($line, ':') && strlen($line) <= 80)) {
                if ($currentTopic) $topics[] = $currentTopic;
                $currentTopic = [
                    'id' => 'topic-' . count($topics) . '-' . time(),
                    'topic' => trim($line, "#: \t"),
                    'points' => [],
                ];
                continue;
            }

            $cleanPoint = preg_replace('/^(\d+[\.\)]\s*|[-*•]\s*)/', '', $line);
            if (!$currentTopic) {
                $currentTopic = [
                    'id' => 'topic-0-' . time(),
                    'topic' => 'Pokok Pembahasan Utama',
                    'points' => [],
                ];
            }
            $currentTopic['points'][] = ucfirst(trim($cleanPoint));
        }
        if ($currentTopic) $topics[] = $currentTopic;

        // Deteksi nama tim internal yang disebut di catatan
        $detectedAttendees = $users
            ->filter(fn($u) => stripos($rawNotes, explode(' ', $u->name)[0]) !== false)
            ->pluck('name')
            ->values()
            ->all();

        return [
            'title' => 'MoM Rapat ' . now()->translatedFormat('d F Y'),
            'meeting_time' => $input['meeting_time'] ?? '',
            'location' => $input['location'] ?? '',
            'attendees' => $detectedAttendees,
            'summary' => '',
            'topics' => $topics,
            'action_items' => [],
        ];
    }
}
