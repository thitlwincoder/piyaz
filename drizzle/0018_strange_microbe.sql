CREATE TABLE "usage_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"agent" text NOT NULL,
	"session_id" text NOT NULL,
	"day" date NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"reasoning_tokens" integer DEFAULT 0 NOT NULL,
	"cache_read_tokens" integer DEFAULT 0 NOT NULL,
	"cost" numeric(14, 6),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usage_records_key_unique" UNIQUE("project_id","agent","session_id","day","model"),
	CONSTRAINT "usage_records_agent_check" CHECK ("usage_records"."agent" IN ('opencode', 'claude-code', 'codex', 'cursor', 'antigravity', 'manual')),
	CONSTRAINT "usage_records_tokens_nonneg" CHECK ("usage_records"."input_tokens" >= 0 AND "usage_records"."output_tokens" >= 0 AND "usage_records"."reasoning_tokens" >= 0 AND "usage_records"."cache_read_tokens" >= 0)
);
--> statement-breakpoint
ALTER TABLE "usage_records" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "repo_path" text;--> statement-breakpoint
ALTER TABLE "usage_records" ADD CONSTRAINT "usage_records_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "usage_records_project_id_day_idx" ON "usage_records" USING btree ("project_id","day");