<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\Document;
use App\Models\DocumentFolder;
use App\Models\User;
use App\Services\SecureUploadService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class DocumentController extends Controller
{
    private function canViewFolder(User $user, DocumentFolder $folder): bool
    {
        if ($user->isAdmin() || (int) $folder->user_id === (int) $user->id) {
            return true;
        }
        if ($folder->visibility_type === 'all') {
            return true;
        }
        return $folder->members()->where('users.id', $user->id)->exists();
    }

    private function canEditFolder(User $user, DocumentFolder $folder): bool
    {
        if ($user->isAdmin() || (int) $folder->user_id === (int) $user->id) {
            return true;
        }
        if ($folder->visibility_type === 'all') {
            return $user->hasPermission('documents.manage');
        }
        return $folder->members()
            ->where('users.id', $user->id)
            ->wherePivot('permission', 'edit')
            ->exists();
    }

    private function canViewDocument(User $user, Document $doc): bool
    {
        if ($user->isAdmin() || (int) $doc->user_id === (int) $user->id) {
            return true;
        }
        if ($doc->visibility_type === 'selected') {
            return $doc->members()->where('users.id', $user->id)->exists();
        }
        if ($doc->folder) {
            return $this->canViewFolder($user, $doc->folder);
        }
        return true;
    }

    private function canEditDocument(User $user, Document $doc): bool
    {
        if ($user->isAdmin() || (int) $doc->user_id === (int) $user->id) {
            return true;
        }
        if ($doc->visibility_type === 'selected') {
            return $doc->members()
                ->where('users.id', $user->id)
                ->wherePivot('permission', 'edit')
                ->exists();
        }
        if ($doc->folder) {
            return $this->canEditFolder($user, $doc->folder);
        }
        return false;
    }

    private function resolveFileType(string $ext, string $resolvedType): string
    {
        if ($resolvedType === 'image') {
            return 'image';
        }
        return match (strtolower($ext)) {
            'pdf' => 'pdf',
            'doc', 'docx', 'ppt', 'pptx', 'txt' => 'document',
            'xls', 'xlsx', 'csv' => 'spreadsheet',
            'zip' => 'archive',
            default => 'file',
        };
    }

    private function sendDocumentNotifications(array $recipientIds, User $actor, string $type, string $title, string $message): void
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

    private function formatFolder(DocumentFolder $folder, User $user): array
    {
        $canEdit = $this->canEditFolder($user, $folder);
        $canDelete = $user->isAdmin() || (int) $folder->user_id === (int) $user->id;
        return [
            'id' => $folder->id,
            'parent_id' => $folder->parent_id,
            'user_id' => $folder->user_id,
            'name' => $folder->name,
            'description' => $folder->description,
            'color' => $folder->color,
            'visibility_type' => $folder->visibility_type,
            'children_count' => (int) ($folder->children_count ?? 0),
            'documents_count' => (int) ($folder->documents_count ?? 0),
            'can_edit' => $canEdit,
            'can_delete' => $canDelete,
            'created_at' => $folder->created_at?->toISOString(),
            'updated_at' => $folder->updated_at?->toISOString(),
            'user' => $folder->relationLoaded('user') && $folder->user ? [
                'id' => $folder->user->id,
                'name' => $folder->user->name,
                'profile_photo_url' => $folder->user->profile_photo_url,
            ] : null,
            'members' => $folder->relationLoaded('members') ? $folder->members->map(fn($m) => [
                'id' => $m->id,
                'name' => $m->name,
                'division' => $m->division,
                'permission' => $m->pivot->permission,
                'profile_photo_url' => $m->profile_photo_url,
            ])->values() : [],
        ];
    }

    private function formatDocument(Document $doc, User $user): array
    {
        $canEdit = $this->canEditDocument($user, $doc);
        $canDelete = $user->isAdmin() || (int) $doc->user_id === (int) $user->id;
        return [
            'id' => $doc->id,
            'folder_id' => $doc->folder_id,
            'user_id' => $doc->user_id,
            'title' => $doc->title,
            'description' => $doc->description,
            'original_name' => $doc->original_name,
            'file_type' => $doc->file_type,
            'mime_type' => $doc->mime_type,
            'file_size' => (int) $doc->file_size,
            'file_url' => $doc->file_url,
            'visibility_type' => $doc->visibility_type,
            'download_count' => (int) $doc->download_count,
            'can_edit' => $canEdit,
            'can_delete' => $canDelete,
            'created_at' => $doc->created_at?->toISOString(),
            'updated_at' => $doc->updated_at?->toISOString(),
            'folder' => $doc->relationLoaded('folder') && $doc->folder ? [
                'id' => $doc->folder->id,
                'name' => $doc->folder->name,
                'color' => $doc->folder->color,
            ] : null,
            'user' => $doc->relationLoaded('user') && $doc->user ? [
                'id' => $doc->user->id,
                'name' => $doc->user->name,
                'division' => $doc->user->division,
                'profile_photo_url' => $doc->user->profile_photo_url,
            ] : null,
            'members' => $doc->relationLoaded('members') ? $doc->members->map(fn($m) => [
                'id' => $m->id,
                'name' => $m->name,
                'division' => $m->division,
                'permission' => $m->pivot->permission,
                'profile_photo_url' => $m->profile_photo_url,
            ])->values() : [],
        ];
    }

    public function index(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $folderId = $request->filled('folder_id') ? (int) $request->input('folder_id') : null;
        $search = trim((string) $request->input('q', ''));
        $fileType = trim((string) $request->input('file_type', ''));

        $currentFolder = null;
        $breadcrumbs = [];
        if ($folderId) {
            $currentFolder = DocumentFolder::with(['user', 'members'])->withCount(['children', 'documents'])->findOrFail($folderId);
            if (!$this->canViewFolder($user, $currentFolder)) {
                abort(403, 'Anda tidak memiliki izin akses untuk membuka folder ini.');
            }
            $cursor = $currentFolder;
            $guard = 0;
            while ($cursor && $guard < 15) {
                array_unshift($breadcrumbs, ['id' => $cursor->id, 'name' => $cursor->name]);
                $cursor = $cursor->parent_id ? DocumentFolder::select(['id', 'parent_id', 'name'])->find($cursor->parent_id) : null;
                $guard++;
            }
        }

        // Daftar Folder
        $foldersQuery = DocumentFolder::with(['user', 'members'])->withCount(['children', 'documents']);
        if ($search !== '') {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $search) . '%';
            $foldersQuery->where(fn($q) => $q->where('name', 'like', $like)->orWhere('description', 'like', $like));
        } else {
            if ($folderId) {
                $foldersQuery->where('parent_id', $folderId);
            } else {
                $foldersQuery->whereNull('parent_id');
            }
        }

        if (!$user->isAdmin()) {
            $foldersQuery->where(function ($q) use ($user) {
                $q->where('visibility_type', 'all')
                    ->orWhere('user_id', $user->id)
                    ->orWhereHas('members', fn($m) => $m->where('users.id', $user->id));
            });
        }

        $folders = $foldersQuery->orderBy('name')->get();

        // Daftar Dokumen
        $docsQuery = Document::with(['user', 'folder', 'members']);
        if ($search !== '') {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $search) . '%';
            $docsQuery->where(fn($q) => $q->where('title', 'like', $like)->orWhere('original_name', 'like', $like)->orWhere('description', 'like', $like));
        } else {
            if ($folderId) {
                $docsQuery->where('folder_id', $folderId);
            } else {
                $docsQuery->whereNull('folder_id');
            }
        }

        if ($fileType !== '' && $fileType !== 'all') {
            $docsQuery->where('file_type', $fileType);
        }

        if (!$user->isAdmin()) {
            $docsQuery->where(function ($q) use ($user) {
                $q->where('user_id', $user->id)
                    ->orWhere(function ($sel) use ($user) {
                        $sel->where('visibility_type', 'selected')
                            ->whereHas('members', fn($m) => $m->where('users.id', $user->id));
                    })
                    ->orWhere(function ($pub) use ($user) {
                        $pub->where('visibility_type', 'all')
                            ->where(function ($inFolder) use ($user) {
                                $inFolder->whereNull('folder_id')
                                    ->orWhereHas('folder', function ($f) use ($user) {
                                        $f->where('visibility_type', 'all')
                                            ->orWhere('user_id', $user->id)
                                            ->orWhereHas('members', fn($m) => $m->where('users.id', $user->id));
                                    });
                            });
                    });
            });
        }

        $documents = $docsQuery->orderByDesc('created_at')->get();

        return response()->json([
            'current_folder' => $currentFolder ? $this->formatFolder($currentFolder, $user) : null,
            'breadcrumbs' => $breadcrumbs,
            'folders' => $folders->map(fn($f) => $this->formatFolder($f, $user))->values(),
            'documents' => $documents->map(fn($d) => $this->formatDocument($d, $user))->values(),
            'can_create_root' => $user->hasPermission('documents.manage') || $user->isAdmin(),
        ]);
    }

    public function storeFolder(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$user->hasPermission('documents.manage') && !$user->isAdmin()) {
            abort(403, 'Anda tidak memiliki izin membuat folder arsip.');
        }

        $validated = $request->validate([
            'name' => 'required|string|max:140',
            'description' => 'nullable|string|max:2000',
            'color' => 'nullable|string|max:20',
            'parent_id' => 'nullable|integer|exists:document_folders,id',
            'visibility_type' => ['sometimes', Rule::in(['all', 'selected'])],
            'members' => 'sometimes|array',
            'members.*.user_id' => 'required|integer|exists:users,id',
            'members.*.permission' => ['required', Rule::in(['view', 'edit'])],
        ]);

        if (!empty($validated['parent_id'])) {
            $parent = DocumentFolder::findOrFail($validated['parent_id']);
            if (!$this->canEditFolder($user, $parent)) {
                abort(403, 'Anda tidak memiliki izin menambah subfolder di dalam folder ini.');
            }
        }

        $visibility = $validated['visibility_type'] ?? 'all';

        $folder = DB::transaction(function () use ($user, $validated, $visibility) {
            $folder = DocumentFolder::create([
                'parent_id' => $validated['parent_id'] ?? null,
                'user_id' => $user->id,
                'name' => trim($validated['name']),
                'description' => $validated['description'] ?? null,
                'color' => $validated['color'] ?? '#1F4D3A',
                'visibility_type' => $visibility,
            ]);

            $recipientIds = [];
            if ($visibility === 'selected') {
                $sync = [$user->id => ['permission' => 'edit']];
                foreach ($validated['members'] ?? [] as $m) {
                    $uid = (int) $m['user_id'];
                    $sync[$uid] = ['permission' => $m['permission']];
                    $recipientIds[] = $uid;
                }
                $folder->members()->sync($sync);
            } else {
                $recipientIds = User::pluck('id')->all();
            }

            $this->sendDocumentNotifications(
                $recipientIds,
                $user,
                'document_shared',
                'Folder Arsip Baru Dibagikan',
                "{$user->name} membagikan folder \"{$folder->name}\" kepada Anda di Arsip & Modul."
            );

            return $folder;
        });

        $folder->load(['user', 'members'])->loadCount(['children', 'documents']);
        return response()->json(['data' => $this->formatFolder($folder, $user)], 201);
    }

    public function updateFolder(Request $request, DocumentFolder $folder)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$this->canEditFolder($user, $folder)) {
            abort(403, 'Anda tidak memiliki izin mengubah folder ini.');
        }

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:140',
            'description' => 'nullable|string|max:2000',
            'color' => 'nullable|string|max:20',
            'visibility_type' => ['sometimes', Rule::in(['all', 'selected'])],
            'members' => 'sometimes|array',
            'members.*.user_id' => 'required|integer|exists:users,id',
            'members.*.permission' => ['required', Rule::in(['view', 'edit'])],
        ]);

        DB::transaction(function () use ($user, $folder, $validated, $request) {
            $oldMemberIds = $folder->members()->pluck('users.id')->map(fn($id) => (int) $id)->all();
            $oldVis = $folder->visibility_type;

            $folder->update([
                'name' => array_key_exists('name', $validated) ? trim($validated['name']) : $folder->name,
                'description' => array_key_exists('description', $validated) ? $validated['description'] : $folder->description,
                'color' => $validated['color'] ?? $folder->color,
                'visibility_type' => $validated['visibility_type'] ?? $folder->visibility_type,
            ]);

            if ($folder->visibility_type === 'selected' && $request->has('members')) {
                $sync = [$folder->user_id => ['permission' => 'edit']];
                $newMemberIds = [];
                foreach ($validated['members'] ?? [] as $m) {
                    $uid = (int) $m['user_id'];
                    $sync[$uid] = ['permission' => $m['permission']];
                    $newMemberIds[] = $uid;
                }
                $folder->members()->sync($sync);
                $newlyAdded = array_diff($newMemberIds, $oldMemberIds);
                if (!empty($newlyAdded)) {
                    $this->sendDocumentNotifications(
                        $newlyAdded,
                        $user,
                        'document_shared',
                        'Akses Folder Arsip Diberikan',
                        "{$user->name} memberi Anda akses ke folder \"{$folder->name}\" di Arsip & Modul."
                    );
                }
            } elseif ($folder->visibility_type === 'all' && $oldVis === 'selected') {
                $folder->members()->detach();
                $this->sendDocumentNotifications(
                    User::pluck('id')->all(),
                    $user,
                    'document_shared',
                    'Folder Arsip Dibuka Untuk Semua Tim',
                    "{$user->name} membuka akses folder \"{$folder->name}\" untuk seluruh anggota tim."
                );
            }
        });

        $freshFolder = $folder->fresh()->load(['user', 'members'])->loadCount(['children', 'documents']);
        return response()->json(['data' => $this->formatFolder($freshFolder, $user)]);
    }

    public function destroyFolder(DocumentFolder $folder)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$user->isAdmin() && (int) $folder->user_id !== (int) $user->id) {
            abort(403, 'Hanya pembuat folder atau Admin yang dapat menghapus folder ini.');
        }

        // Kumpulkan semua path file di folder ini & subfoldernya sebelum dihapus
        $folderIds = [$folder->id];
        $frontier = [$folder->id];
        $depth = 0;
        while (!empty($frontier) && $depth < 15) {
            $childIds = DocumentFolder::whereIn('parent_id', $frontier)->pluck('id')->all();
            $folderIds = array_merge($folderIds, $childIds);
            $frontier = $childIds;
            $depth++;
        }

        $filePaths = Document::whereIn('folder_id', $folderIds)->pluck('file_path')->filter()->all();
        $folder->delete();

        foreach ($filePaths as $path) {
            Storage::disk('public')->delete($path);
        }

        return response()->noContent();
    }

    public function storeDocument(Request $request, SecureUploadService $uploadService)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$user->hasPermission('documents.manage') && !$user->isAdmin()) {
            abort(403, 'Anda tidak memiliki izin mengunggah dokumen arsip.');
        }

        $validated = $request->validate([
            'title' => 'required|string|max:180',
            'description' => 'nullable|string|max:3000',
            'folder_id' => 'nullable|integer|exists:document_folders,id',
            'visibility_type' => ['sometimes', Rule::in(['all', 'selected'])],
            'members' => 'sometimes|string', // JSON string saat multipart/form-data
            'file' => [
                'required',
                'file',
                'max:10240', // 10 MB
                'mimes:jpg,jpeg,png,webp,gif,pdf,doc,docx,xls,xlsx,ppt,pptx,csv,txt,zip',
            ],
        ]);

        $folder = null;
        if (!empty($validated['folder_id'])) {
            $folder = DocumentFolder::with('members')->findOrFail($validated['folder_id']);
            if (!$this->canEditFolder($user, $folder)) {
                abort(403, 'Anda tidak memiliki izin mengunggah dokumen ke folder ini.');
            }
        }

        $membersList = [];
        if (!empty($validated['members'])) {
            $decoded = json_decode($validated['members'], true);
            if (is_array($decoded)) {
                foreach ($decoded as $item) {
                    if (!empty($item['user_id']) && in_array($item['permission'] ?? 'view', ['view', 'edit'], true)) {
                        $membersList[] = [
                            'user_id' => (int) $item['user_id'],
                            'permission' => $item['permission'] ?? 'view',
                        ];
                    }
                }
            }
        }

        $file = $request->file('file');
        $fileSize = (int) $file->getSize();
        $mimeType = (string) ($file->getMimeType() ?: '');
        $ext = strtolower($file->getClientOriginalExtension());
        $stored = $uploadService->storeSafeAttachment($file, 'documents/' . ($folder ? $folder->id : 'root'));
        $fileType = $this->resolveFileType($ext, $stored['resolved_type']);
        $visibility = $validated['visibility_type'] ?? 'all';

        $doc = DB::transaction(function () use ($user, $validated, $folder, $stored, $fileType, $mimeType, $fileSize, $visibility, $membersList) {
            $doc = Document::create([
                'folder_id' => $folder?->id,
                'user_id' => $user->id,
                'title' => trim($validated['title']),
                'description' => $validated['description'] ?? null,
                'file_path' => $stored['path'],
                'original_name' => $stored['original_name'],
                'file_type' => $fileType,
                'mime_type' => $mimeType,
                'file_size' => $fileSize,
                'visibility_type' => $visibility,
            ]);

            $recipientIds = [];
            if ($visibility === 'selected') {
                $sync = [$user->id => ['permission' => 'edit']];
                foreach ($membersList as $m) {
                    $sync[$m['user_id']] = ['permission' => $m['permission']];
                    $recipientIds[] = $m['user_id'];
                }
                $doc->members()->sync($sync);
            } elseif ($folder && $folder->visibility_type === 'selected') {
                $recipientIds = array_merge([$folder->user_id], $folder->members->pluck('id')->all());
            } else {
                $recipientIds = User::pluck('id')->all();
            }

            $loc = $folder ? "di folder \"{$folder->name}\"" : 'di Arsip & Modul';
            $this->sendDocumentNotifications(
                $recipientIds,
                $user,
                'document_uploaded',
                'Dokumen Baru Diunggah',
                "{$user->name} mengunggah \"{$doc->title}\" {$loc}."
            );

            return $doc;
        });

        return response()->json(['data' => $this->formatDocument($doc->load(['user', 'folder', 'members']), $user)], 201);
    }

    public function updateDocument(Request $request, Document $document)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$this->canEditDocument($user, $document)) {
            abort(403, 'Anda tidak memiliki izin mengubah dokumen ini.');
        }

        $validated = $request->validate([
            'title' => 'sometimes|required|string|max:180',
            'description' => 'nullable|string|max:3000',
            'visibility_type' => ['sometimes', Rule::in(['all', 'selected'])],
            'members' => 'sometimes|array',
            'members.*.user_id' => 'required|integer|exists:users,id',
            'members.*.permission' => ['required', Rule::in(['view', 'edit'])],
        ]);

        DB::transaction(function () use ($user, $document, $validated, $request) {
            $oldMemberIds = $document->members()->pluck('users.id')->map(fn($id) => (int) $id)->all();

            $document->update([
                'title' => array_key_exists('title', $validated) ? trim($validated['title']) : $document->title,
                'description' => array_key_exists('description', $validated) ? $validated['description'] : $document->description,
                'visibility_type' => $validated['visibility_type'] ?? $document->visibility_type,
            ]);

            if ($document->visibility_type === 'selected' && $request->has('members')) {
                $sync = [$document->user_id => ['permission' => 'edit']];
                $newIds = [];
                foreach ($validated['members'] ?? [] as $m) {
                    $uid = (int) $m['user_id'];
                    $sync[$uid] = ['permission' => $m['permission']];
                    $newIds[] = $uid;
                }
                $document->members()->sync($sync);
                $newlyAdded = array_diff($newIds, $oldMemberIds);
                if (!empty($newlyAdded)) {
                    $this->sendDocumentNotifications(
                        $newlyAdded,
                        $user,
                        'document_shared',
                        'Dokumen Dibagikan kepada Anda',
                        "{$user->name} membagikan dokumen \"{$document->title}\" kepada Anda."
                    );
                }
            } elseif ($document->visibility_type === 'all') {
                $document->members()->detach();
            }
        });

        return response()->json(['data' => $this->formatDocument($document->fresh()->load(['user', 'folder', 'members']), $user)]);
    }

    public function destroyDocument(Document $document)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$user->isAdmin() && (int) $document->user_id !== (int) $user->id) {
            abort(403, 'Hanya pengunggah dokumen atau Admin yang dapat menghapus dokumen ini.');
        }

        $path = $document->file_path;
        $document->delete();
        if ($path) {
            Storage::disk('public')->delete($path);
        }

        return response()->noContent();
    }

    public function downloadDocument(Document $document)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $document->loadMissing('folder');
        if (!$this->canViewDocument($user, $document)) {
            abort(403, 'Anda tidak memiliki izin mengunduh dokumen ini.');
        }

        $fullPath = Storage::disk('public')->path($document->file_path);
        if (!file_exists($fullPath)) {
            abort(404, 'File dokumen tidak ditemukan di penyimpanan server.');
        }

        $document->increment('download_count');

        return response()->download($fullPath, $document->original_name);
    }
}
