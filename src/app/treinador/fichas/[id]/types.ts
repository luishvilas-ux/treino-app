import type { Exercise, SessionExercise, WorkoutSession } from "@/lib/database.types";

export type BuilderExercise = Pick<
  SessionExercise,
  "id" | "position" | "sets" | "reps_min" | "reps_max" | "rest_seconds" | "suggested_load_kg" | "notes" | "technique"
> & {
  exercise: Pick<Exercise, "id" | "name" | "muscle_group" | "video_url" | "is_archived"> | null;
};

export type BuilderSession = Pick<WorkoutSession, "id" | "name" | "description" | "position"> & {
  exercises: BuilderExercise[];
};

export type LibraryExercise = Pick<Exercise, "id" | "name" | "muscle_group">;

export type StudentOption = { id: string; full_name: string; is_active: boolean };
