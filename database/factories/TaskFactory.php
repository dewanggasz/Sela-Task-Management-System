<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;
use App\Models\User;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Task>
 */
class TaskFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $statuses = ['not_started', 'in_progress', 'completed', 'cancelled'];
        $priorities = ['low', 'medium', 'high'];
        $storyPoints = [0.5, 1, 1.5, 2, 3, 5, 8]; // Skala fibonacci-like
        
        $createdAt = fake()->dateTimeBetween('-2 months', 'now');
        $status = $statuses[array_rand($statuses)];
        $dueDate = fake()->dateTimeBetween($createdAt, (clone $createdAt)->modify('+20 days'));
        
        // Tentukan updated_at secara realistis
        $updatedAt = $createdAt;
        if ($status === 'completed') {
            // Jika selesai, update_at adalah antara tgl dibuat dan tgl selesai (bisa jadi terlambat)
            $completionDate = fake()->dateTimeBetween($createdAt, (clone $dueDate)->modify('+5 days'));
            $updatedAt = $completionDate;
        } elseif ($status === 'in_progress') {
            // Jika in_progress, diupdate antara tgl dibuat dan hari ini
            $updatedAt = fake()->dateTimeBetween($createdAt, 'now');
        }

        return [
            'title' => $this->faker->sentence(4),
            'description' => $this->faker->paragraph(2),
            'status' => $status,
            'priority' => $priorities[array_rand($priorities)],
            'story_points' => $storyPoints[array_rand($storyPoints)],
            'progress_percent' => 0, // Akan dihitung oleh observer
            'parent_task_id' => null, // Akan di-set di seeder
            'created_at' => $createdAt,
            'updated_at' => $updatedAt,
            'due_date' => $dueDate,
        ];
    }
}