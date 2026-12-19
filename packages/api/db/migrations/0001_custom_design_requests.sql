CREATE TYPE "public"."design_request_status" AS ENUM('received', 'in_progress', 'review', 'done');--> statement-breakpoint
CREATE TABLE "design_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"style" text NOT NULL,
	"budget" text NOT NULL,
	"liked_template_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"colors" text DEFAULT '' NOT NULL,
	"deadline" date,
	"description" text NOT NULL,
	"contact_phone" text NOT NULL,
	"status" "design_request_status" DEFAULT 'received' NOT NULL,
	"designer_note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "design_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "design_requests" ADD CONSTRAINT "design_requests_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "design_requests_event_created_idx" ON "design_requests" USING btree ("event_id","created_at");