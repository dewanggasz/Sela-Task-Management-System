<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Support\Carbon; // <-- 1. Tambahkan Carbon (Best practice)

class AnnouncementController extends Controller
{
    use AuthorizesRequests;

    /**
     * Tampilkan daftar pengumuman (difilter berdasarkan bulan/tahun).
     */
    public function index(Request $request)
    {
        $validated = $request->validate([
            'year' => 'required|integer|min:2000|max:2099',
            'month' => 'required|integer|min:1|max:12',
        ]);

        $year = $validated['year'];
        $month = $validated['month'];

        // Logika untuk mengambil event yang tumpang tindih dengan bulan yang dilihat
        // Ambil event yang dimulai SEBELUM 7 hari setelah akhir bulan
        // dan berakhir SETELAH 7 hari sebelum awal bulan
        // Ini memastikan event multi-minggu/bulan tetap tertangkap
        $startDate = Carbon::now()->setYear($year)->setMonth($month)->startOfMonth()->subDays(7);
        $endDate = Carbon::now()->setYear($year)->setMonth($month)->endOfMonth()->addDays(7);

        $announcements = Announcement::with('user:id,name,profile_photo_url')
            ->where(function ($query) use ($startDate, $endDate) {
                // 1. Event yang dimulai di dalam rentang
                $query->whereBetween('start_date', [$startDate, $endDate])
                      // 2. Event yang berakhir di dalam rentang
                      ->orWhereBetween('end_date', [$startDate, $endDate])
                      // 3. Event yang mencakup keseluruhan rentang (dimulai sebelum, berakhir setelah)
                      ->orWhere(function ($q) use ($startDate, $endDate) {
                          $q->where('start_date', '<', $startDate)
                            ->where('end_date', '>', $endDate);
                      });
            })
            ->orderBy('start_date')
            ->get();

        return response()->json($announcements);
    }

    /**
     * Simpan pengumuman baru.
     */
    public function store(Request $request)
    {
        $this->authorize('create', Announcement::class);

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'content' => 'nullable|string',
            'start_date' => 'required|date',
            'end_date' => 'required|date|after_or_equal:start_date',
            'color' => 'nullable|string|max:7', // e.g., #RRGGBB
        ]);

        // --- PERBAIKAN: Mengikuti pola TaskController.php ---
        
        // 1. Dapatkan instance User (seperti di TaskController)
        /** @var \App\Models\User $user */
        $user = Auth::user();
        
        // 2. Buat melalui relasi (seperti di TaskController)
        $announcement = $user->announcements()->create($validated);
        // --- AKHIR PERBAIKAN ---

        // 3. Load relasi user secara manual (karena $user->announcements() tidak otomatis me-load-nya)
        return response()->json($announcement->load('user:id,name,profile_photo_url'), 201);
    }

    /**
     * Tampilkan detail satu pengumuman.
     */
    public function show(Announcement $announcement)
    {
        // Policy akan otomatis berjalan (jika Anda mendaftarkannya)
        // tapi kita bisa membuatnya eksplisit jika 'view' policy ada
        // $this->authorize('view', $announcement); 
        
        // Untuk saat ini, kita izinkan siapa saja melihat detail
        return response()->json($announcement->load('user:id,name,profile_photo_url'));
    }

    /**
     * Perbarui pengumuman.
     */
    public function update(Request $request, Announcement $announcement)
    {
        // Ini akan memanggil AnnouncementPolicy@update
        $this->authorize('update', $announcement);

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'content' => 'nullable|string',
            'start_date' => 'required|date',
            'end_date' => 'required|date|after_or_equal:start_date',
            'color' => 'nullable|string|max:7',
        ]);

        $announcement->update($validated);

        return response()->json($announcement->load('user:id,name,profile_photo_url'));
    }

    /**
     * Hapus pengumuman.
     */
    public function destroy(Announcement $announcement)
    {
        // Ini akan memanggil AnnouncementPolicy@delete
        $this->authorize('delete', $announcement);

        $announcement->delete();

        return response()->noContent(); // HTTP 204
    }
}