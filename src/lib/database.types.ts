/**
 * Tipos do banco, escritos à mão a partir de supabase/schema.sql, no mesmo
 * formato gerado pelo Supabase CLI. Se preferir regenerar automaticamente:
 *
 *   npx supabase gen types typescript --project-id <id> --schema public > src/lib/database.types.ts
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = "trainer" | "student";

export type FeedbackStatus = "requested" | "draft" | "submitted" | "analyzed" | "used" | "closed";
export type ReviewStatus = "pending" | "in_progress" | "done";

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
          student_id: string | null;
          name: string;
          description: string | null;
          is_active: boolean;
          is_template: boolean;
          start_date: string | null;
          end_date: string | null;
          previous_plan_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          trainer_id: string;
          student_id: string | null;
          name: string;
          description?: string | null;
          is_active?: boolean;
          is_template?: boolean;
          start_date?: string | null;
          end_date?: string | null;
          previous_plan_id?: string | null;
        };
        Update: {
          name?: string;
          description?: string | null;
          is_active?: boolean;
          start_date?: string | null;
          end_date?: string | null;
          previous_plan_id?: string | null;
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
      body_assessments: {
        Row: {
          id: string;
          student_id: string;
          created_by: string | null;
          measured_on: string;
          weight_kg: number | null;
          height_cm: number | null;
          body_fat_pct: number | null;
          sex: "M" | "F" | null;
          chest_cm: number | null;
          waist_cm: number | null;
          abdomen_cm: number | null;
          hip_cm: number | null;
          arm_cm: number | null;
          thigh_cm: number | null;
          calf_cm: number | null;
          sf_chest: number | null;
          sf_abdominal: number | null;
          sf_thigh: number | null;
          sf_triceps: number | null;
          sf_subscapular: number | null;
          sf_suprailiac: number | null;
          sf_midaxillary: number | null;
          photo_front: string | null;
          photo_side: string | null;
          photo_back: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          created_by?: string | null;
          measured_on?: string;
          weight_kg?: number | null;
          height_cm?: number | null;
          body_fat_pct?: number | null;
          sex?: "M" | "F" | null;
          chest_cm?: number | null;
          waist_cm?: number | null;
          abdomen_cm?: number | null;
          hip_cm?: number | null;
          arm_cm?: number | null;
          thigh_cm?: number | null;
          calf_cm?: number | null;
          sf_chest?: number | null;
          sf_abdominal?: number | null;
          sf_thigh?: number | null;
          sf_triceps?: number | null;
          sf_subscapular?: number | null;
          sf_suprailiac?: number | null;
          sf_midaxillary?: number | null;
          photo_front?: string | null;
          photo_side?: string | null;
          photo_back?: string | null;
          notes?: string | null;
        };
        Update: {
          student_id?: string;
          created_by?: string | null;
          measured_on?: string;
          weight_kg?: number | null;
          height_cm?: number | null;
          body_fat_pct?: number | null;
          sex?: "M" | "F" | null;
          chest_cm?: number | null;
          waist_cm?: number | null;
          abdomen_cm?: number | null;
          hip_cm?: number | null;
          arm_cm?: number | null;
          thigh_cm?: number | null;
          calf_cm?: number | null;
          sf_chest?: number | null;
          sf_abdominal?: number | null;
          sf_thigh?: number | null;
          sf_triceps?: number | null;
          sf_subscapular?: number | null;
          sf_suprailiac?: number | null;
          sf_midaxillary?: number | null;
          photo_front?: string | null;
          photo_side?: string | null;
          photo_back?: string | null;
          notes?: string | null;
        };
        Relationships: [];
      };
      student_billing: {
        Row: {
          student_id: string;
          monthly_fee: number;
          due_day: number;
          active: boolean;
          updated_at: string;
        };
        Insert: {
          student_id: string;
          monthly_fee: number;
          due_day?: number;
          active?: boolean;
        };
        Update: {
          student_id?: string;
          monthly_fee?: number;
          due_day?: number;
          active?: boolean;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          id: string;
          student_id: string;
          reference_month: string;
          amount: number;
          paid_on: string;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          reference_month: string;
          amount: number;
          paid_on?: string;
          note?: string | null;
        };
        Update: {
          student_id?: string;
          reference_month?: string;
          amount?: number;
          paid_on?: string;
          note?: string | null;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
        };
        Update: {
          user_id?: string;
          endpoint?: string;
          p256dh?: string;
          auth?: string;
        };
        Relationships: [];
      };
      notification_prefs: {
        Row: {
          user_id: string;
          training_days: number[];
          enabled: boolean;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          training_days?: number[];
          enabled?: boolean;
        };
        Update: {
          user_id?: string;
          training_days?: number[];
          enabled?: boolean;
        };
        Relationships: [];
      };
      notification_log: {
        Row: {
          user_id: string;
          kind: string;
          sent_on: string;
        };
        Insert: {
          user_id: string;
          kind: string;
          sent_on: string;
        };
        Update: {
          user_id?: string;
          kind?: string;
          sent_on?: string;
        };
        Relationships: [];
      };
      trainer_settings: {
        Row: {
          trainer_id: string;
          feedback_enabled: boolean;
          feedback_lead_days: number;
          reminder_days: number[];
          notifications_enabled: boolean;
          required_questions: string[];
          claude_url: string | null;
          updated_at: string;
        };
        Insert: {
          claude_url?: string | null;
          trainer_id: string;
          feedback_enabled?: boolean;
          feedback_lead_days?: number;
          reminder_days?: number[];
          notifications_enabled?: boolean;
          required_questions?: string[];
          updated_at?: string;
        };
        Update: {
          feedback_enabled?: boolean;
          feedback_lead_days?: number;
          reminder_days?: number[];
          notifications_enabled?: boolean;
          required_questions?: string[];
          updated_at?: string;
        };
        Relationships: [];
      };
      plan_feedbacks: {
        Row: {
          id: string;
          student_id: string;
          trainer_id: string | null;
          plan_id: string | null;
          plan_name: string;
          plan_end_date: string | null;
          status: FeedbackStatus;
          satisfaction: number | null;
          adherence: string | null;
          intensity: string | null;
          progress: string | null;
          has_pain: boolean | null;
          pain_level: number | null;
          answers: Json;
          requested_at: string | null;
          requested_by: string | null;
          submitted_at: string | null;
          next_plan_id: string | null;
          used_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          plan_id?: string | null;
          status?: FeedbackStatus;
          satisfaction?: number | null;
          adherence?: string | null;
          intensity?: string | null;
          progress?: string | null;
          has_pain?: boolean | null;
          pain_level?: number | null;
          answers?: Json;
          requested_at?: string | null;
          requested_by?: string | null;
          next_plan_id?: string | null;
          used_at?: string | null;
        };
        Update: {
          status?: FeedbackStatus;
          satisfaction?: number | null;
          adherence?: string | null;
          intensity?: string | null;
          progress?: string | null;
          has_pain?: boolean | null;
          pain_level?: number | null;
          answers?: Json;
          requested_at?: string | null;
          requested_by?: string | null;
          next_plan_id?: string | null;
          used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "plan_feedbacks_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plan_feedbacks_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "workout_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      feedback_reviews: {
        Row: {
          feedback_id: string;
          technical_notes: string | null;
          cycle_analysis: string | null;
          recommendations: string | null;
          status: ReviewStatus;
          analyzed_at: string | null;
          analyzed_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          feedback_id: string;
          technical_notes?: string | null;
          cycle_analysis?: string | null;
          recommendations?: string | null;
          status?: ReviewStatus;
          analyzed_at?: string | null;
          analyzed_by?: string | null;
        };
        Update: {
          technical_notes?: string | null;
          cycle_analysis?: string | null;
          recommendations?: string | null;
          status?: ReviewStatus;
          analyzed_at?: string | null;
          analyzed_by?: string | null;
        };
        Relationships: [];
      };
      app_notifications: {
        Row: {
          id: string;
          user_id: string;
          kind: string;
          title: string;
          body: string;
          url: string | null;
          dedupe_key: string;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind: string;
          title: string;
          body?: string;
          url?: string | null;
          dedupe_key: string;
          read_at?: string | null;
        };
        Update: {
          read_at?: string | null;
        };
        Relationships: [];
      };
      motivational_quotes: {
        Row: {
          id: string;
          trainer_id: string;
          text: string;
          author: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          /** Padrão no banco: o usuário logado. */
          trainer_id?: string;
          text: string;
          author?: string | null;
          is_active?: boolean;
        };
        Update: {
          text?: string;
          author?: string | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      workout_reactions: {
        Row: {
          workout_log_id: string;
          student_id: string;
          trainer_id: string;
          emoji: string | null;
          message: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          workout_log_id: string;
          trainer_id: string;
          /** Preenchido pelo gatilho a partir do treino. */
          student_id?: string;
          emoji?: string | null;
          message?: string | null;
        };
        Update: {
          emoji?: string | null;
          message?: string | null;
        };
        Relationships: [];
      };
      feed_members: {
        Row: { user_id: string; trainer_id: string; joined_at: string };
        /** trainer_id e joined_at são preenchidos pelo banco. */
        Insert: { user_id: string; trainer_id?: string; joined_at?: string };
        Update: Record<string, never>;
        Relationships: [];
      };
      feed_comments: {
        Row: { id: string; workout_log_id: string; author_id: string; body: string; created_at: string };
        Insert: { id?: string; workout_log_id: string; author_id: string; body: string };
        Update: Record<string, never>;
        Relationships: [];
      };
      feed_likes: {
        Row: { workout_log_id: string; user_id: string; created_at: string };
        Insert: { workout_log_id: string; user_id: string };
        Update: Record<string, never>;
        Relationships: [];
      };
      student_questionnaires: {
        Row: {
          id: string;
          student_id: string;
          trainer_id: string;
          kind: "anamnese" | "nova_ficha";
          status: "pendente" | "respondido" | "usado";
          answers: Record<string, string | string[]>;
          requested_at: string;
          answered_at: string | null;
          plan_id: string | null;
        };
        Insert: {
          id?: string;
          student_id: string;
          trainer_id: string;
          kind: "anamnese" | "nova_ficha";
          status?: "pendente" | "respondido" | "usado";
          answers?: Record<string, string | string[]>;
        };
        Update: { status?: "pendente" | "respondido" | "usado"; answers?: Record<string, string | string[]>; plan_id?: string | null };
        Relationships: [];
      };
      student_goals: {
        Row: {
          id: string;
          student_id: string;
          kind: GoalKind;
          target: number;
          exercise_id: string | null;
          exercise_name: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          kind: GoalKind;
          target: number;
          exercise_id?: string | null;
          exercise_name?: string | null;
          created_by?: string;
        };
        Update: { target?: number; exercise_id?: string | null; exercise_name?: string | null };
        Relationships: [];
      };
      feed_challenges: {
        Row: {
          id: string;
          trainer_id: string;
          title: string;
          target: number;
          starts_on: string;
          ends_on: string;
          show_ranking: boolean;
          created_at: string;
        };
        /** trainer_id é preenchido pelo banco (quem cria). */
        Insert: { id?: string; title: string; target: number; starts_on: string; ends_on: string; show_ranking?: boolean };
        Update: { title?: string; target?: number; starts_on?: string; ends_on?: string; show_ranking?: boolean };
        Relationships: [];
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
        Args: { p_plan_id: string; p_target_student_id: string | null; p_new_name?: string | null };
        Returns: string;
      };
      feed_posts: {
        Args: { p_before?: string | null; p_limit?: number };
        Returns: FeedPost[];
      };
      feed_comment_list: {
        Args: { p_log: string };
        Returns: FeedComment[];
      };
      challenge_board: {
        Args: { p_challenge: string };
        Returns: ChallengeRow[];
      };
    };
    Enums: {
      user_role: UserRole;
    };
    CompositeTypes: Record<string, never>;
  };
};

export type GoalKind = "weekly_workouts" | "exercise_load";

export type ChallengeRow = { user_id: string; full_name: string; workouts: number; is_me: boolean };

export type FeedPost = {
  log_id: string;
  author_id: string;
  author_name: string;
  session_name: string;
  finished_at: string;
  duration_min: number;
  exercises: number;
  sets_done: number;
  records: number;
  likes: number;
  liked: boolean;
  comments: number;
  is_mine: boolean;
};
export type FeedComment = {
  id: string;
  author_id: string;
  author_name: string;
  body: string;
  created_at: string;
  can_delete: boolean;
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
export type BodyAssessment = Tables<"body_assessments">;
export type StudentBilling = Tables<"student_billing">;
export type Payment = Tables<"payments">;
export type TrainerSettings = Tables<"trainer_settings">;
export type PlanFeedback = Tables<"plan_feedbacks">;
export type FeedbackReview = Tables<"feedback_reviews">;
export type AppNotification = Tables<"app_notifications">;
