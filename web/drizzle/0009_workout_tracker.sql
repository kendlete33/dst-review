CREATE TABLE "exercise_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"exercise_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"blob_pathname" text,
	"external_url" text,
	"content_type" text,
	"byte_size" integer,
	"alt_text" text,
	"caption" text,
	"source" text,
	"license" text,
	"attribution" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exercise_images_exercise_position_unique" UNIQUE("exercise_id","position"),
	CONSTRAINT "exercise_images_source_check" CHECK (("exercise_images"."blob_pathname" is not null and length(trim("exercise_images"."blob_pathname")) > 0 and "exercise_images"."external_url" is null) or ("exercise_images"."external_url" is not null and length(trim("exercise_images"."external_url")) > 0 and "exercise_images"."blob_pathname" is null)),
	CONSTRAINT "exercise_images_position_check" CHECK ("exercise_images"."position" >= 0 and "exercise_images"."position" < 'Infinity'::double precision),
	CONSTRAINT "exercise_images_byte_size_check" CHECK ("exercise_images"."byte_size" >= 0 and "exercise_images"."byte_size" < 'Infinity'::double precision)
);
--> statement-breakpoint
CREATE TABLE "exercises" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"instructions" text,
	"cues" text[] DEFAULT '{}'::text[] NOT NULL,
	"equipment" text[] DEFAULT '{}'::text[] NOT NULL,
	"category" text,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"notes" text,
	"tracking_mode" text NOT NULL,
	"default_set_count" integer,
	"default_reps" integer,
	"default_weight" double precision,
	"default_duration_seconds" integer,
	"default_distance" double precision,
	"weight_unit" text DEFAULT 'kg' NOT NULL,
	"distance_unit" text DEFAULT 'm' NOT NULL,
	"duration_unit" text DEFAULT 's' NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exercises_id_owner_unique" UNIQUE("id","owner_id"),
	CONSTRAINT "exercises_tracking_mode_check" CHECK ("exercises"."tracking_mode" in ('sets_reps_weight', 'timed_sets', 'distance', 'distance_duration')),
	CONSTRAINT "exercises_name_check" CHECK (length(trim("exercises"."name")) > 0),
	CONSTRAINT "exercises_default_set_count_check" CHECK ("exercises"."default_set_count" >= 0 and "exercises"."default_set_count" < 'Infinity'::double precision),
	CONSTRAINT "exercises_default_reps_check" CHECK ("exercises"."default_reps" >= 0 and "exercises"."default_reps" < 'Infinity'::double precision),
	CONSTRAINT "exercises_default_weight_check" CHECK ("exercises"."default_weight" >= 0 and "exercises"."default_weight" < 'Infinity'::double precision),
	CONSTRAINT "exercises_default_duration_check" CHECK ("exercises"."default_duration_seconds" >= 0 and "exercises"."default_duration_seconds" < 'Infinity'::double precision),
	CONSTRAINT "exercises_default_distance_check" CHECK ("exercises"."default_distance" >= 0 and "exercises"."default_distance" < 'Infinity'::double precision)
);
--> statement-breakpoint
CREATE TABLE "workout_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"workout_id" uuid NOT NULL,
	"exercise_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"exercise_name" text NOT NULL,
	"exercise_instructions" text,
	"exercise_images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tracking_mode" text NOT NULL,
	"planned_distance" double precision,
	"planned_duration_seconds" integer,
	"actual_distance" double precision,
	"actual_duration_seconds" integer,
	"weight_unit" text DEFAULT 'kg' NOT NULL,
	"distance_unit" text DEFAULT 'm' NOT NULL,
	"duration_unit" text DEFAULT 's' NOT NULL,
	"completed" boolean DEFAULT false NOT NULL,
	"completed_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workout_items_id_owner_unique" UNIQUE("id","owner_id"),
	CONSTRAINT "workout_items_position_unique" UNIQUE("workout_id","position"),
	CONSTRAINT "workout_items_tracking_mode_check" CHECK ("workout_items"."tracking_mode" in ('sets_reps_weight', 'timed_sets', 'distance', 'distance_duration')),
	CONSTRAINT "workout_items_position_check" CHECK ("workout_items"."position" >= 0 and "workout_items"."position" < 'Infinity'::double precision),
	CONSTRAINT "workout_items_planned_distance_check" CHECK ("workout_items"."planned_distance" >= 0 and "workout_items"."planned_distance" < 'Infinity'::double precision),
	CONSTRAINT "workout_items_planned_duration_check" CHECK ("workout_items"."planned_duration_seconds" >= 0 and "workout_items"."planned_duration_seconds" < 'Infinity'::double precision),
	CONSTRAINT "workout_items_actual_distance_check" CHECK ("workout_items"."actual_distance" >= 0 and "workout_items"."actual_distance" < 'Infinity'::double precision),
	CONSTRAINT "workout_items_actual_duration_check" CHECK ("workout_items"."actual_duration_seconds" >= 0 and "workout_items"."actual_duration_seconds" < 'Infinity'::double precision),
	CONSTRAINT "workout_items_completion_check" CHECK ("workout_items"."completed" = ("workout_items"."completed_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "workout_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"workout_item_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"planned_reps" integer,
	"planned_weight" double precision,
	"planned_duration_seconds" integer,
	"actual_reps" integer,
	"actual_weight" double precision,
	"actual_duration_seconds" integer,
	"weight_unit" text DEFAULT 'kg' NOT NULL,
	"duration_unit" text DEFAULT 's' NOT NULL,
	"completed" boolean DEFAULT false NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workout_sets_position_unique" UNIQUE("workout_item_id","position"),
	CONSTRAINT "workout_sets_position_check" CHECK ("workout_sets"."position" >= 0 and "workout_sets"."position" < 'Infinity'::double precision),
	CONSTRAINT "workout_sets_planned_reps_check" CHECK ("workout_sets"."planned_reps" >= 0 and "workout_sets"."planned_reps" < 'Infinity'::double precision),
	CONSTRAINT "workout_sets_planned_weight_check" CHECK ("workout_sets"."planned_weight" >= 0 and "workout_sets"."planned_weight" < 'Infinity'::double precision),
	CONSTRAINT "workout_sets_planned_duration_check" CHECK ("workout_sets"."planned_duration_seconds" >= 0 and "workout_sets"."planned_duration_seconds" < 'Infinity'::double precision),
	CONSTRAINT "workout_sets_actual_reps_check" CHECK ("workout_sets"."actual_reps" >= 0 and "workout_sets"."actual_reps" < 'Infinity'::double precision),
	CONSTRAINT "workout_sets_actual_weight_check" CHECK ("workout_sets"."actual_weight" >= 0 and "workout_sets"."actual_weight" < 'Infinity'::double precision),
	CONSTRAINT "workout_sets_actual_duration_check" CHECK ("workout_sets"."actual_duration_seconds" >= 0 and "workout_sets"."actual_duration_seconds" < 'Infinity'::double precision),
	CONSTRAINT "workout_sets_completion_check" CHECK ("workout_sets"."completed" = ("workout_sets"."completed_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "workout_template_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"template_id" uuid NOT NULL,
	"exercise_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"exercise_name" text NOT NULL,
	"exercise_instructions" text,
	"exercise_images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tracking_mode" text NOT NULL,
	"planned_distance" double precision,
	"planned_duration_seconds" integer,
	"weight_unit" text DEFAULT 'kg' NOT NULL,
	"distance_unit" text DEFAULT 'm' NOT NULL,
	"duration_unit" text DEFAULT 's' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workout_template_items_id_owner_unique" UNIQUE("id","owner_id"),
	CONSTRAINT "workout_template_items_position_unique" UNIQUE("template_id","position"),
	CONSTRAINT "workout_template_items_tracking_mode_check" CHECK ("workout_template_items"."tracking_mode" in ('sets_reps_weight', 'timed_sets', 'distance', 'distance_duration')),
	CONSTRAINT "workout_template_items_position_check" CHECK ("workout_template_items"."position" >= 0 and "workout_template_items"."position" < 'Infinity'::double precision),
	CONSTRAINT "workout_template_items_distance_check" CHECK ("workout_template_items"."planned_distance" >= 0 and "workout_template_items"."planned_distance" < 'Infinity'::double precision),
	CONSTRAINT "workout_template_items_duration_check" CHECK ("workout_template_items"."planned_duration_seconds" >= 0 and "workout_template_items"."planned_duration_seconds" < 'Infinity'::double precision)
);
--> statement-breakpoint
CREATE TABLE "workout_template_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"template_item_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"planned_reps" integer,
	"planned_weight" double precision,
	"planned_duration_seconds" integer,
	"weight_unit" text DEFAULT 'kg' NOT NULL,
	"duration_unit" text DEFAULT 's' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workout_template_sets_position_unique" UNIQUE("template_item_id","position"),
	CONSTRAINT "workout_template_sets_position_check" CHECK ("workout_template_sets"."position" >= 0 and "workout_template_sets"."position" < 'Infinity'::double precision),
	CONSTRAINT "workout_template_sets_reps_check" CHECK ("workout_template_sets"."planned_reps" >= 0 and "workout_template_sets"."planned_reps" < 'Infinity'::double precision),
	CONSTRAINT "workout_template_sets_weight_check" CHECK ("workout_template_sets"."planned_weight" >= 0 and "workout_template_sets"."planned_weight" < 'Infinity'::double precision),
	CONSTRAINT "workout_template_sets_duration_check" CHECK ("workout_template_sets"."planned_duration_seconds" >= 0 and "workout_template_sets"."planned_duration_seconds" < 'Infinity'::double precision)
);
--> statement-breakpoint
CREATE TABLE "workout_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"notes" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workout_templates_id_owner_unique" UNIQUE("id","owner_id"),
	CONSTRAINT "workout_templates_name_check" CHECK (length(trim("workout_templates"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "workouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"source_template_id" uuid,
	"status" text DEFAULT 'active' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"discarded_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workouts_id_owner_unique" UNIQUE("id","owner_id"),
	CONSTRAINT "workouts_status_check" CHECK ("workouts"."status" in ('active', 'completed', 'discarded'))
);
--> statement-breakpoint
ALTER TABLE "exercise_images" ADD CONSTRAINT "exercise_images_owner_id_auth_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "exercise_images" ADD CONSTRAINT "exercise_images_exercise_owner_fk" FOREIGN KEY ("exercise_id","owner_id") REFERENCES "public"."exercises"("id","owner_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "exercises" ADD CONSTRAINT "exercises_owner_id_auth_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workout_items" ADD CONSTRAINT "workout_items_owner_id_auth_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workout_items" ADD CONSTRAINT "workout_items_workout_owner_fk" FOREIGN KEY ("workout_id","owner_id") REFERENCES "public"."workouts"("id","owner_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workout_items" ADD CONSTRAINT "workout_items_exercise_owner_fk" FOREIGN KEY ("exercise_id","owner_id") REFERENCES "public"."exercises"("id","owner_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workout_sets" ADD CONSTRAINT "workout_sets_owner_id_auth_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workout_sets" ADD CONSTRAINT "workout_sets_item_owner_fk" FOREIGN KEY ("workout_item_id","owner_id") REFERENCES "public"."workout_items"("id","owner_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workout_template_items" ADD CONSTRAINT "workout_template_items_owner_id_auth_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workout_template_items" ADD CONSTRAINT "workout_template_items_template_owner_fk" FOREIGN KEY ("template_id","owner_id") REFERENCES "public"."workout_templates"("id","owner_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workout_template_items" ADD CONSTRAINT "workout_template_items_exercise_owner_fk" FOREIGN KEY ("exercise_id","owner_id") REFERENCES "public"."exercises"("id","owner_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workout_template_sets" ADD CONSTRAINT "workout_template_sets_owner_id_auth_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workout_template_sets" ADD CONSTRAINT "workout_template_sets_item_owner_fk" FOREIGN KEY ("template_item_id","owner_id") REFERENCES "public"."workout_template_items"("id","owner_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workout_templates" ADD CONSTRAINT "workout_templates_owner_id_auth_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_owner_id_auth_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_source_template_owner_fk" FOREIGN KEY ("source_template_id","owner_id") REFERENCES "public"."workout_templates"("id","owner_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "exercise_images_owner_idx" ON "exercise_images" USING btree ("owner_id");
--> statement-breakpoint
CREATE INDEX "exercises_owner_archive_name_idx" ON "exercises" USING btree ("owner_id","archived_at","name");
--> statement-breakpoint
CREATE INDEX "workout_items_owner_idx" ON "workout_items" USING btree ("owner_id");
--> statement-breakpoint
CREATE INDEX "workout_sets_owner_idx" ON "workout_sets" USING btree ("owner_id");
--> statement-breakpoint
CREATE INDEX "workout_template_items_owner_idx" ON "workout_template_items" USING btree ("owner_id");
--> statement-breakpoint
CREATE INDEX "workout_template_sets_owner_idx" ON "workout_template_sets" USING btree ("owner_id");
--> statement-breakpoint
CREATE INDEX "workout_templates_owner_archive_idx" ON "workout_templates" USING btree ("owner_id","archived_at");
--> statement-breakpoint
CREATE INDEX "workouts_owner_status_started_idx" ON "workouts" USING btree ("owner_id","status","started_at");
