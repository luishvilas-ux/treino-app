/**
 * Tipos do banco, escritos à mão a partir de supabase/schema.sql, no mesmo
 * formato gerado pelo Supabase CLI. Se preferir regenerar automaticamente:
 *
 *   npx supabase gen types typescript --project-id <id> --schema public > src/lib/database.types.ts
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = "trainer" | "student";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          role: UserRole;
          trainer_id: string | null;
          full_name: string;
          email: string;
          phone: string | null;
          birth_date: string | null;
          goal: string | null;
          notes: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: {
          // role/trainer_id só podem ser alterados com a service_role (trigger no banco bloqueia o resto).
          role?: UserRole;
          trainer_id?: string | null;
          full_name?: string;
          phone?: string | null;
          birth_date?: string | null;
          goal?: string | null;
          notes?: string | null;
          is_active?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_trainer_id_fkey";
            columns: ["trainer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      exercises: {
        Row: {
          id: string;
          trainer_id: string;
          name: string;
          muscle_group: string;
          video_url: string | null;
          execution_tips: string | null;
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          trainer_id: string;
          name: string;
          muscle_group: string;
          video_url?: string | null;
          execution_tips?: string | null;
          is_archived?: boolean;
        };
        Update: {
          name?: string;
          muscle_group?: string;
          video_url?: string | null;
          execution_tips?: string | null;
          is_archived?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "exercises_trainer_id_fkey";
            columns: ["trainer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      workout_plans: {
        Row: {
          id: string;
          trainer_id: string;
          student_id: string;
          name: string;
          description: string | null;
          is_active: boolean;
          start_date: string | null;
          end_date: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          trainer_id: string;
          student_id: string;
          name: string;
          description?: string | null;
          is_active?: boolean;
          start_date?: string | null;
          end_date?: string | null;
        };
        Update: {
          name?: string;
          description?: string | null;
          is_active?: boolean;
          start_date?: string | null;
          end_date?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "workout_plans_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workout_plans_trainer_id_fkey";
            columns: ["trainer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      workout_sessions: {
        Row: {
          id: string;
          plan_id: string;
          name: string;
          description: string | null;
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          plan_id: string;
          name: string;
          description?: string | null;
          position?: number;
        };
        Update: {
          name?: string;
          description?: string | null;
          position?: number;
        };
        Relationships: [
          {
            foreignKeyName: "workout_sessions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "workout_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      session_exercises: {
        Row: {
          id: string;
          session_id: string;
          exercise_id: string;
          position: number;
          sets: number;
          reps_min: number;
          reps_max: number | null;
          rest_seconds: number;
          suggested_load_kg: number | null;
          notes: string | null;
          technique: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          exercise_id: string;
          position?: number;
          sets: number;
          reps_min: number;
          reps_max?: number | null;
          rest_seconds?: number;
          suggested_load_kg?: number | null;
          notes?: string | null;
          technique?: string | null;
        };
        Update: {
          position?: number;
          sets?: number;
          reps_min?: number;
          reps_max?: number | null;
          rest_seconds?: number;
          suggested_load_kg?: number | null;
          notes?: string | null;
          technique?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "session_exercises_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "workout_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_exercises_exercise_id_fkey";
            columns: ["exercise_id"];
            isOneToOne: false;
            referencedRelation: "exercises";
            referencedColumns: ["id"];
          },
        ];
      };
      workout_logs: {
        Row: {
          id: string;
          student_id: string;
          plan_id: string | null;
          session_id: string | null;
          session_name: string;
          started_at: string;
          finished_at: string | null;
          perceived_effort: number | null;
          comment: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          session_id: string;
          started_at?: string;
          finished_at?: string | null;
        };
        Update: {
          finished_at?: string | null;
          perceived_effort?: number | null;
          comment?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "workout_logs_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workout_logs_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "workout_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workout_logs_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "workout_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      set_logs: {
        Row: {
          id: string;
          workout_log_id: string;
          session_exercise_id: string | null;
          exercise_id: string | null;
          exercise_name: string;
          set_number: number;
          load_kg: number | null;
          reps_done: number | null;
          completed: boolean;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workout_log_id: string;
          session_exercise_id: string;
          set_number: number;
          load_kg?: number | null;
          reps_done?: number | null;
          completed?: boolean;
        };
        Update: {
          load_kg?: number | null;
          reps_done?: number | null;
          completed?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "set_logs_workout_log_id_fkey";
            columns: ["workout_log_id"];
            isOneToOne: false;
            referencedRelation: "workout_logs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "set_logs_session_exercise_id_fkey";
            columns: ["session_exercise_id"];
            isOneToOne: false;
            referencedRelation: "session_exercises";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "set_logs_exercise_id_fkey";
            columns: ["exercise_id"];
            isOneToOne: false;
            referencedRelation: "exercises";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      last_exercise_loads: {
        Row: {
          student_id: string;
          exercise_id: string;
          load_kg: number;
          reps_done: number | null;
          performed_at: string;
          workout_log_id: string;
        };
        Relationships: [];
      };
    };
    Functions: {
      duplicate_workout_plan: {
        Args: { p_plan_id: string; p_target_student_id: string; p_new_name?: string | null };
        Returns: string;
      };
    };
    Enums: {
      user_role: UserRole;
    };
    CompositeTypes: Record<string, never>;
  };
};

type PublicTables = Database["public"]["Tables"];
export type Tables<T extends keyof PublicTables> = PublicTables[T]["Row"];

export type Profile = Tables<"profiles">;
export type Exercise = Tables<"exercises">;
export type WorkoutPlan = Tables<"workout_plans">;
export type WorkoutSession = Tables<"workout_sessions">;
export type SessionExercise = Tables<"session_exercises">;
export type WorkoutLog = Tables<"workout_logs">;
export type SetLog = Tables<"set_logs">;
