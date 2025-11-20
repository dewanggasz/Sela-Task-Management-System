<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\User;
use App\Models\Task;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Carbon;
use App\Services\TaskProgressService; // Import service
use Illuminate\Support\Facades\DB; 
use Illuminate\Database\Eloquent\Collection;

class DemoDataSeeder extends Seeder
{
    // Helper untuk membuat set data KPI yang spesifik
    // --- PERUBAHAN: Sekarang menerima $parentTasks ---
    private function createTaskSetForUser(User $user, Collection $parentTasks, int $onTime, int $late, int $overdue, int $notStarted)
    {
        $taskService = new TaskProgressService();
        $collaborators = [$user->id => ['permission' => 'edit']];
        $now = Carbon::now();

        // 1. Tugas Selesai Tepat Waktu (Skor +1.0)
        if ($onTime > 0) {
            $tasks = Task::factory($onTime)->create([
                'user_id' => $user->id,
                'parent_task_id' => $parentTasks->random()->id, // <-- JADIKAN SUBTASK
                'story_points' => 3.0, // Bobot 3 SP
                'status' => 'completed',
                'created_at' => $now->copy()->subDays(10),
                'due_date' => $now->copy()->addDays(10), // Jatuh tempo di masa depan
                'updated_at' => $now->copy()->subDays(1), // Selesai kemarin (tepat waktu)
            ]);
            foreach ($tasks as $task) {
                $task->collaborators()->sync($collaborators);
                $task->progress_percent = $taskService->calculateLeafTaskProgress($task);
                $task->saveQuietly();
            }
        }

        // 2. Tugas Selesai Terlambat (Skor +0.5)
        if ($late > 0) {
            $tasks = Task::factory($late)->create([
                'user_id' => $user->id,
                'parent_task_id' => $parentTasks->random()->id, // <-- JADIKAN SUBTASK
                'story_points' => 3.0, // Bobot 3 SP
                'status' => 'completed',
                'created_at' => $now->copy()->subDays(10),
                'due_date' => $now->copy()->subDays(5), // Jatuh tempo 5 hari lalu
                'updated_at' => $now->copy()->subDays(1), // Selesai kemarin (terlambat)
            ]);
            foreach ($tasks as $task) {
                $task->collaborators()->sync($collaborators);
                $task->progress_percent = $taskService->calculateLeafTaskProgress($task);
                $task->saveQuietly();
            }
        }

        // 3. Tugas Terlambat (Overdue) (Skor -1.0)
        if ($overdue > 0) {
            $tasks = Task::factory($overdue)->create([
                'user_id' => $user->id,
                'parent_task_id' => $parentTasks->random()->id, // <-- JADIKAN SUBTASK
                'story_points' => 3.0, // Bobot 3 SP
                'status' => 'in_progress', // Masih dikerjakan
                'created_at' => $now->copy()->subDays(10),
                'due_date' => $now->copy()->subDays(5), // Jatuh tempo 5 hari lalu
                'updated_at' => $now->copy()->subDays(1), 
            ]);
             foreach ($tasks as $task) {
                $task->collaborators()->sync($collaborators);
                $task->progress_percent = $taskService->calculateLeafTaskProgress($task);
                $task->saveQuietly();
            }
        }

        // 4. Tugas Belum Dimulai (Tepat Waktu) (Skor 0.0)
        if ($notStarted > 0) {
            $tasks = Task::factory($notStarted)->create([
                'user_id' => $user->id,
                'parent_task_id' => $parentTasks->random()->id, // <-- JADIKAN SUBTASK
                'story_points' => 3.0, // Bobot 3 SP
                'status' => 'not_started',
                'created_at' => $now->copy()->subDays(10),
                'due_date' => $now->copy()->addDays(10), // Jatuh tempo di masa depan
                'updated_at' => $now->copy()->subDays(10),
            ]);
             foreach ($tasks as $task) {
                $task->collaborators()->sync($collaborators);
                $task->progress_percent = $taskService->calculateLeafTaskProgress($task);
                $task->saveQuietly();
            }
        }
    }


    public function run(): void
    {
        $this->command->info('Memulai Demo Data Seeder...');
        $taskService = new TaskProgressService(); // <-- Panggil service

        // 1. Bersihkan data lama
        $this->command->info('Membersihkan database...');
        \Illuminate\Support\Facades\Schema::disableForeignKeyConstraints();
        Task::query()->truncate();
        User::query()->truncate();
        DB::table('task_user')->truncate(); 
        \Illuminate\Support\Facades\Schema::enableForeignKeyConstraints();

        // 2. Buat Pengguna
        $this->command->info('Membuat 15 pengguna dengan profil kinerja spesifik...');
        $allCreatedParents = new Collection();
        
        // --- 2 Admin ---
        $admin1 = User::factory()->admin()->create([
            'name' => 'Admin Utama (Skor 80)',
            'email' => 'admin@example.com',
            'jabatan' => 'System Administrator'
        ]);
        $admin1Parents = Task::factory(2)->create(['user_id' => $admin1->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($admin1Parents);
        $this->createTaskSetForUser($admin1, $admin1Parents, 8, 0, 0, 2);

        $admin2 = User::factory()->admin()->create([
            'name' => 'Admin Kedua (Skor 50)',
            'email' => 'admin2@example.com',
            'jabatan' => 'System Administrator'
        ]);
        $admin2Parents = Task::factory(2)->create(['user_id' => $admin2->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($admin2Parents);
        $this->createTaskSetForUser($admin2, $admin2Parents, 0, 10, 0, 0);

        // --- 4 Semi-Admin ---
        $headHR = User::factory()->semiAdmin()->create(['name' => 'Head HR (Skor 70)', 'jabatan' => 'Head of HR', 'division' => 'HR']);
        $headHRParents = Task::factory(2)->create(['user_id' => $headHR->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($headHRParents);
        $this->createTaskSetForUser($headHR, $headHRParents, 5, 4, 0, 1);
        
        $headFinance = User::factory()->semiAdmin()->create(['name' => 'Head Finance (Skor 0)', 'jabatan' => 'Head of Finance', 'division' => 'Finance']);
        $headFinanceParents = Task::factory(2)->create(['user_id' => $headFinance->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($headFinanceParents);
        $this->createTaskSetForUser($headFinance, $headFinanceParents, 1, 0, 3, 6);

        $headIT = User::factory()->semiAdmin()->create(['name' => 'Head IT (Skor 15)', 'jabatan' => 'Head of IT', 'division' => 'IT']);
        $headITParents = Task::factory(2)->create(['user_id' => $headIT->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($headITParents);
        $this->createTaskSetForUser($headIT, $headITParents, 0, 3, 0, 7);

        $headCreative = User::factory()->semiAdmin()->create(['name' => 'Head Creative (Skor 85)', 'jabatan' => 'Head of Creative', 'division' => 'Creative']);
        $headCreativeParents = Task::factory(2)->create(['user_id' => $headCreative->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($headCreativeParents);
        $this->createTaskSetForUser($headCreative, $headCreativeParents, 7, 4, 0, 0);


        // --- 9 Karyawan ---
        $employee1 = User::factory()->create(['name' => 'Karyawan 1 (Skor 75)', 'role' => 'employee']);
        $employee1Parents = Task::factory(2)->create(['user_id' => $employee1->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($employee1Parents);
        $this->createTaskSetForUser($employee1, $employee1Parents, 6, 3, 0, 1); 
        
        $employee2 = User::factory()->create(['name' => 'Karyawan 2 (Skor 45)', 'role' => 'employee']);
        $employee2Parents = Task::factory(2)->create(['user_id' => $employee2->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($employee2Parents);
        $this->createTaskSetForUser($employee2, $employee2Parents, 0, 9, 0, 1); 

        $employee3 = User::factory()->create(['name' => 'Karyawan 3 (Skor 10)', 'role' => 'employee']);
        $employee3Parents = Task::factory(2)->create(['user_id' => $employee3->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($employee3Parents);
        $this->createTaskSetForUser($employee3, $employee3Parents, 0, 2, 0, 8); 

        $employee4 = User::factory()->create(['name' => 'Karyawan 4 (Skor 0)', 'role' => 'employee']);
        $employee4Parents = Task::factory(2)->create(['user_id' => $employee4->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($employee4Parents);
        $this->createTaskSetForUser($employee4, $employee4Parents, 0, 0, 3, 7); 

        $employee5 = User::factory()->create(['name' => 'Karyawan 5 (Skor 55)', 'role' => 'employee']);
        $employee5Parents = Task::factory(2)->create(['user_id' => $employee5->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($employee5Parents);
        $this->createTaskSetForUser($employee5, $employee5Parents, 2, 7, 0, 1); 

        $userBagus = User::factory()->create(['name' => 'User Bagus (Skor 95)', 'role' => 'employee']);
        $userBagusParents = Task::factory(2)->create(['user_id' => $userBagus->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($userBagusParents);
        $this->createTaskSetForUser($userBagus, $userBagusParents, 9, 1, 0, 0); 

        $userCukup = User::factory()->create(['name' => 'User Cukup (Skor 65)', 'role' => 'employee']);
        $userCukupParents = Task::factory(2)->create(['user_id' => $userCukup->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($userCukupParents);
        $this->createTaskSetForUser($userCukup, $userCukupParents, 3, 7, 0, 0); 
        
        $userKurang = User::factory()->create(['name' => 'User Kurang (Skor 20)', 'role' => 'employee']);
        $userKurangParents = Task::factory(2)->create(['user_id' => $userKurang->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($userKurangParents);
        $this->createTaskSetForUser($userKurang, $userKurangParents, 1, 2, 0, 7); 

        $userBuruk = User::factory()->create(['name' => 'User Buruk (Skor 0)', 'role' => 'employee']);
        $userBurukParents = Task::factory(2)->create(['user_id' => $userBuruk->id, 'parent_task_id' => null, 'story_points' => null]);
        $allCreatedParents = $allCreatedParents->merge($userBurukParents);
        $this->createTaskSetForUser($userBuruk, $userBurukParents, 0, 0, 5, 5); 

        $this->command->info('15 pengguna dengan profil kinerja spesifik dan subtask berhasil dibuat.');

        // 3. Hitung Ulang Progress Parent
        $this->command->info('Menghitung progress untuk semua parent task...');
        foreach ($allCreatedParents as $parent) {
             // Sinkronkan kolaborator ke parent juga (hanya user pembuat)
             $parent->collaborators()->sync([$parent->user_id => ['permission' => 'edit']]);
             // Panggil service untuk menghitung progress parent berdasarkan subtask
             $taskService->updateParentProgressAndStatus($parent);
        }
        $this->command->info($allCreatedParents->count() . ' parent tasks telah diproses.');

        $this->command->info("\nDemo Data Seeder Selesai!");
        $this->command->info("Semua 15 pengguna sekarang memiliki skor kinerja yang dirancang.");
        $this->command->info("Halaman Tugas sekarang akan menampilkan data hierarkis (parent/subtask).");
        $this->command->info("Login sebagai: admin@example.com / password");
    }
}