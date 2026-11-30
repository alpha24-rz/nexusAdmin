CREATE TYPE "public"."account_trend" AS ENUM('expanding', 'stable', 'at_risk');--> statement-breakpoint
CREATE TYPE "public"."api_key_status" AS ENUM('active', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."audit_category" AS ENUM('auth', 'users', 'rbac', 'billing', 'security', 'analytics');--> statement-breakpoint
CREATE TYPE "public"."audit_severity" AS ENUM('info', 'warning', 'critical');--> statement-breakpoint
CREATE TYPE "public"."billing_cycle" AS ENUM('monthly', 'annual');--> statement-breakpoint
CREATE TYPE "public"."billing_plan" AS ENUM('starter', 'growth', 'enterprise');--> statement-breakpoint
CREATE TYPE "public"."flag_environment" AS ENUM('production', 'staging');--> statement-breakpoint
CREATE TYPE "public"."invoice_status" AS ENUM('paid', 'open', 'void');--> statement-breakpoint
CREATE TYPE "public"."plan_tier" AS ENUM('Enterprise', 'Growth', 'Starter');--> statement-breakpoint
CREATE TYPE "public"."role_id" AS ENUM('super_admin', 'admin', 'analyst', 'viewer');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('active', 'invited', 'suspended');--> statement-breakpoint
CREATE TABLE "api_keys" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"prefix" text NOT NULL,
	"key_hash" text NOT NULL,
	"scopes" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"status" "api_key_status" DEFAULT 'active' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"timestamp" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_id" text NOT NULL,
	"actor_name" text NOT NULL,
	"actor_email" text NOT NULL,
	"actor_role" "role_id" NOT NULL,
	"action" text NOT NULL,
	"category" "audit_category" NOT NULL,
	"resource" text NOT NULL,
	"severity" "audit_severity" DEFAULT 'info' NOT NULL,
	"ip_address" text NOT NULL,
	"details" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing_state" (
	"id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
	"current_plan_id" "billing_plan" NOT NULL,
	"billing_cycle" "billing_cycle" NOT NULL,
	"next_billing_date" text NOT NULL,
	"card_brand" text NOT NULL,
	"card_last4" text NOT NULL,
	"billing_email" text NOT NULL,
	"api_events_used" integer NOT NULL,
	"api_events_limit" integer NOT NULL,
	"seats_used" integer NOT NULL,
	"seats_limit" integer NOT NULL,
	"storage_gb_used" integer NOT NULL,
	"storage_gb_limit" integer NOT NULL,
	"retention_days" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "channels" (
	"channel" text PRIMARY KEY NOT NULL,
	"sort_order" integer NOT NULL,
	"signups" integer NOT NULL,
	"conversions" integer NOT NULL,
	"conversion_rate" double precision NOT NULL,
	"cac" integer NOT NULL,
	"mrr_added" integer NOT NULL,
	"roi_multiple" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cohorts" (
	"cohort" text PRIMARY KEY NOT NULL,
	"sort_order" integer NOT NULL,
	"size" integer NOT NULL,
	"retention" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enterprise_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"company" text NOT NULL,
	"industry" text NOT NULL,
	"plan" "plan_tier" NOT NULL,
	"mrr" integer NOT NULL,
	"seats_used" integer NOT NULL,
	"seats_total" integer NOT NULL,
	"health_score" integer NOT NULL,
	"trend" "account_trend" NOT NULL,
	"renewal_date" text NOT NULL,
	"owner" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feature_flags" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"rollout_pct" integer DEFAULT 0 NOT NULL,
	"environment" "flag_environment" DEFAULT 'staging' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feature_flags_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" text PRIMARY KEY NOT NULL,
	"number" text NOT NULL,
	"date" text NOT NULL,
	"due_date" text NOT NULL,
	"amount" integer NOT NULL,
	"status" "invoice_status" NOT NULL,
	"plan" text NOT NULL,
	"period" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_number_unique" UNIQUE("number")
);
--> statement-breakpoint
CREATE TABLE "monthly_metrics" (
	"month" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"mrr" integer NOT NULL,
	"arr" integer NOT NULL,
	"new_mrr" integer NOT NULL,
	"expansion_mrr" integer NOT NULL,
	"contraction_mrr" integer NOT NULL,
	"churned_mrr" integer NOT NULL,
	"active_orgs" integer NOT NULL,
	"active_users" integer NOT NULL,
	"churn_rate" double precision NOT NULL,
	"nrr" double precision NOT NULL,
	"cac" integer NOT NULL,
	"arpa" integer NOT NULL,
	"api_calls_millions" double precision NOT NULL,
	"p95_latency_ms" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "monthly_plan_metrics" (
	"month" text NOT NULL,
	"plan_tier" "plan_tier" NOT NULL,
	"mrr" integer NOT NULL,
	"orgs" integer NOT NULL,
	CONSTRAINT "monthly_plan_metrics_month_plan_tier_pk" PRIMARY KEY("month","plan_tier")
);
--> statement-breakpoint
CREATE TABLE "regions" (
	"code" text PRIMARY KEY NOT NULL,
	"sort_order" integer NOT NULL,
	"region" text NOT NULL,
	"mrr" integer NOT NULL,
	"orgs" integer NOT NULL,
	"growth_pct" double precision NOT NULL,
	"share_pct" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"role_id" "role_id" NOT NULL,
	"permission" text NOT NULL,
	CONSTRAINT "role_permissions_role_id_permission_pk" PRIMARY KEY("role_id","permission")
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" "role_id" PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"badge_color" text NOT NULL,
	"locked" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "security_settings" (
	"id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
	"enforce_sso" boolean DEFAULT true NOT NULL,
	"require_admin_mfa" boolean DEFAULT true NOT NULL,
	"ip_allowlist_enabled" boolean DEFAULT false NOT NULL,
	"allowed_cidrs" jsonb NOT NULL,
	"session_timeout_hours" integer DEFAULT 24 NOT NULL,
	"webhook_signing_enabled" boolean DEFAULT true NOT NULL,
	"audit_retention_days" integer DEFAULT 365 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"role_id" "role_id" NOT NULL,
	"department" text NOT NULL,
	"title" text NOT NULL,
	"status" "user_status" DEFAULT 'active' NOT NULL,
	"mfa_enabled" boolean DEFAULT false NOT NULL,
	"last_active_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"region" text DEFAULT 'North America' NOT NULL,
	"avatar_initials" text NOT NULL,
	"avatar_color" text NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "monthly_plan_metrics" ADD CONSTRAINT "monthly_plan_metrics_month_monthly_metrics_month_fk" FOREIGN KEY ("month") REFERENCES "public"."monthly_metrics"("month") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_api_keys_status_created" ON "api_keys" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_timestamp" ON "audit_logs" USING btree ("timestamp");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_category_ts" ON "audit_logs" USING btree ("category","timestamp");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_severity_ts" ON "audit_logs" USING btree ("severity","timestamp");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_action" ON "audit_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "idx_accounts_plan" ON "enterprise_accounts" USING btree ("plan");--> statement-breakpoint
CREATE INDEX "idx_accounts_trend_health" ON "enterprise_accounts" USING btree ("trend","health_score");--> statement-breakpoint
CREATE INDEX "idx_invoices_date" ON "invoices" USING btree ("date");--> statement-breakpoint
CREATE INDEX "idx_role_permissions_role_id" ON "role_permissions" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "idx_users_role_id" ON "users" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "idx_users_status" ON "users" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_users_created_at" ON "users" USING btree ("created_at");