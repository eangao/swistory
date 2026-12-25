CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"display_name" text,
	"picture_credits" integer DEFAULT 0 NOT NULL,
	"video_credits" integer DEFAULT 0 NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"terms_version" text,
	"terms_accepted_at" timestamp with time zone,
	"privacy_version" text,
	"privacy_accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_picture_credits_check" CHECK ("accounts"."picture_credits" >= 0),
	CONSTRAINT "accounts_video_credits_check" CHECK ("accounts"."video_credits" >= 0),
	CONSTRAINT "accounts_terms_check" CHECK (("accounts"."terms_version" is null) = ("accounts"."terms_accepted_at" is null)),
	CONSTRAINT "accounts_privacy_check" CHECK (("accounts"."privacy_version" is null) = ("accounts"."privacy_accepted_at" is null))
);
--> statement-breakpoint
ALTER TABLE "accounts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "consent_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"document" text NOT NULL,
	"version" text NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consent_events_account_id_document_version_unique" UNIQUE("account_id","document","version"),
	CONSTRAINT "consent_events_document_check" CHECK ("consent_events"."document" in ('terms', 'privacy'))
);
--> statement-breakpoint
ALTER TABLE "consent_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "books" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"scripture_ref" text,
	"value" text,
	"closing_verse_ref" text,
	"translation" text NOT NULL,
	"questions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"age_band" text NOT NULL,
	"page_count" integer NOT NULL,
	"style_id" text NOT NULL,
	"idea" text NOT NULL,
	"story_plan" text NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"visibility" text DEFAULT 'only_me' NOT NULL,
	"state" text DEFAULT 'draft' NOT NULL,
	"faithfulness" jsonb,
	"approved_at" timestamp with time zone,
	"cover_illustration_prompt" text DEFAULT '' NOT NULL,
	"cover_art_key" text,
	"cover_art_mime_type" text,
	"cover_art_width" integer,
	"cover_art_height" integer,
	"cover_art_state" text DEFAULT 'waiting' NOT NULL,
	"cover_titled_key" text,
	"cover_titled_mime_type" text,
	"cover_titled_width" integer,
	"cover_titled_height" integer,
	"cover_title_position" text DEFAULT 'top' NOT NULL,
	"cover_show_reference" boolean DEFAULT true NOT NULL,
	"cover_approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "books_kind_check" CHECK ("books"."kind" in ('bible', 'character')),
	CONSTRAINT "books_translation_check" CHECK ("books"."translation" in ('web', 'kjv')),
	CONSTRAINT "books_age_band_check" CHECK ("books"."age_band" in ('3-5', '6-8', '9-12')),
	CONSTRAINT "books_style_id_check" CHECK ("books"."style_id" in ('soft-watercolor', 'classic-storybook', 'bright-cartoon', 'paper-cutout', 'crayon-drawing', 'clay-3d', 'flat-pastel', 'pencil-sketch')),
	CONSTRAINT "books_language_check" CHECK ("books"."language" in ('en')),
	CONSTRAINT "books_visibility_check" CHECK ("books"."visibility" in ('only_me', 'private_link', 'public')),
	CONSTRAINT "books_state_check" CHECK ("books"."state" in ('draft', 'making', 'failed', 'in_review', 'approved')),
	CONSTRAINT "books_cover_art_state_check" CHECK ("books"."cover_art_state" in ('waiting', 'making', 'ready', 'failed', 'blocked')),
	CONSTRAINT "books_cover_title_position_check" CHECK ("books"."cover_title_position" in ('top', 'bottom')),
	CONSTRAINT "books_page_count_check" CHECK ("books"."page_count" in (6, 10, 14)),
	CONSTRAINT "books_kind_fits_check" CHECK (("books"."kind" = 'bible' and "books"."scripture_ref" is not null and "books"."value" is null) or ("books"."kind" = 'character' and "books"."scripture_ref" is null and "books"."value" is not null)),
	CONSTRAINT "books_faithfulness_check" CHECK ("books"."faithfulness" is null or "books"."kind" = 'bible'),
	CONSTRAINT "books_approved_check" CHECK (("books"."state" = 'approved') = ("books"."approved_at" is not null)),
	CONSTRAINT "books_cover_art_file_check" CHECK (("books"."cover_art_key" is null) = ("books"."cover_art_mime_type" is null) and ("books"."cover_art_width" is null) = ("books"."cover_art_height" is null) and ("books"."cover_art_key" is not null or "books"."cover_art_width" is null)),
	CONSTRAINT "books_cover_titled_file_check" CHECK (("books"."cover_titled_key" is null) = ("books"."cover_titled_mime_type" is null) and ("books"."cover_titled_width" is null) = ("books"."cover_titled_height" is null) and ("books"."cover_titled_key" is not null or "books"."cover_titled_width" is null)),
	CONSTRAINT "books_cover_art_ready_check" CHECK ("books"."cover_art_state" <> 'ready' or "books"."cover_art_key" is not null),
	CONSTRAINT "books_cover_approved_check" CHECK ("books"."cover_approved_at" is null or "books"."cover_art_state" = 'ready')
);
--> statement-breakpoint
ALTER TABLE "books" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "characters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"book_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"reference_key" text,
	"reference_mime_type" text,
	"reference_width" integer,
	"reference_height" integer,
	"reference_state" text DEFAULT 'waiting' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "characters_book_id_position_unique" UNIQUE("book_id","position"),
	CONSTRAINT "characters_position_check" CHECK ("characters"."position" >= 1),
	CONSTRAINT "characters_reference_state_check" CHECK ("characters"."reference_state" in ('waiting', 'making', 'ready', 'failed', 'blocked')),
	CONSTRAINT "characters_reference_file_check" CHECK (("characters"."reference_key" is null) = ("characters"."reference_mime_type" is null) and ("characters"."reference_width" is null) = ("characters"."reference_height" is null) and ("characters"."reference_key" is not null or "characters"."reference_width" is null)),
	CONSTRAINT "characters_reference_ready_check" CHECK ("characters"."reference_state" <> 'ready' or "characters"."reference_key" is not null)
);
--> statement-breakpoint
ALTER TABLE "characters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "narrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"page_id" uuid NOT NULL,
	"voice_id" text NOT NULL,
	"audio_key" text NOT NULL,
	"audio_mime_type" text NOT NULL,
	"audio_width" integer,
	"audio_height" integer,
	"duration_ms" integer NOT NULL,
	"words" jsonb NOT NULL,
	"text_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "narrations_page_id_voice_id_unique" UNIQUE("page_id","voice_id"),
	CONSTRAINT "narrations_duration_ms_check" CHECK ("narrations"."duration_ms" > 0),
	CONSTRAINT "narrations_audio_file_check" CHECK (("narrations"."audio_key" is null) = ("narrations"."audio_mime_type" is null) and ("narrations"."audio_width" is null) = ("narrations"."audio_height" is null) and ("narrations"."audio_key" is not null or "narrations"."audio_width" is null))
);
--> statement-breakpoint
ALTER TABLE "narrations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"book_id" uuid NOT NULL,
	"page_number" integer NOT NULL,
	"text" text NOT NULL,
	"illustration_prompt" text NOT NULL,
	"picture_key" text,
	"picture_mime_type" text,
	"picture_width" integer,
	"picture_height" integer,
	"picture_state" text DEFAULT 'waiting' NOT NULL,
	"tap_label" text NOT NULL,
	"tap_object" text NOT NULL,
	"tap_x" double precision,
	"tap_y" double precision,
	"tap_radius" double precision,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pages_book_id_page_number_unique" UNIQUE("book_id","page_number"),
	CONSTRAINT "pages_page_number_check" CHECK ("pages"."page_number" >= 1),
	CONSTRAINT "pages_picture_state_check" CHECK ("pages"."picture_state" in ('waiting', 'making', 'ready', 'failed', 'blocked')),
	CONSTRAINT "pages_picture_file_check" CHECK (("pages"."picture_key" is null) = ("pages"."picture_mime_type" is null) and ("pages"."picture_width" is null) = ("pages"."picture_height" is null) and ("pages"."picture_key" is not null or "pages"."picture_width" is null)),
	CONSTRAINT "pages_picture_ready_check" CHECK ("pages"."picture_state" <> 'ready' or "pages"."picture_key" is not null),
	CONSTRAINT "pages_approved_check" CHECK ("pages"."approved_at" is null or "pages"."picture_state" = 'ready'),
	CONSTRAINT "pages_tap_spot_check" CHECK (num_nulls("pages"."tap_x", "pages"."tap_y", "pages"."tap_radius") in (0, 3) and ("pages"."tap_x" is null or ("pages"."tap_x" between 0 and 1 and "pages"."tap_y" between 0 and 1 and "pages"."tap_radius" > 0 and "pages"."tap_radius" <= 1)))
);
--> statement-breakpoint
ALTER TABLE "pages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_stages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"attempt" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"input" jsonb,
	"output" jsonb,
	"input_hash" text,
	"failure_code" text,
	"failure_message" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_stages_job_id_kind_attempt_unique" UNIQUE("job_id","kind","attempt"),
	CONSTRAINT "job_stages_attempt_check" CHECK ("job_stages"."attempt" >= 1),
	CONSTRAINT "job_stages_kind_check" CHECK ("job_stages"."kind" in ('story', 'characters', 'pictures', 'cover', 'voice')),
	CONSTRAINT "job_stages_status_check" CHECK ("job_stages"."status" in ('pending', 'running', 'done', 'failed', 'skipped'))
);
--> statement-breakpoint
ALTER TABLE "job_stages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"book_id" uuid NOT NULL,
	"page_id" uuid,
	"kind" text NOT NULL,
	"state" text DEFAULT 'queued' NOT NULL,
	"run_id" text,
	"progress" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"failure_code" text,
	"failure_message" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_kind_check" CHECK ("jobs"."kind" in ('book', 'page_picture', 'page_words', 'characters', 'cover', 'narration')),
	CONSTRAINT "jobs_state_check" CHECK ("jobs"."state" in ('queued', 'running', 'done', 'failed', 'cancelled'))
);
--> statement-breakpoint
ALTER TABLE "jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "provider_calls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid,
	"job_id" uuid,
	"stage_id" uuid,
	"book_id" uuid,
	"capability" text NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"provider_request_id" text,
	"input_hash" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"estimate_usd" numeric(12, 6) DEFAULT 0 NOT NULL,
	"cost_usd" numeric(12, 6),
	"request" jsonb,
	"response" jsonb,
	"error_code" text,
	"error_message" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_calls_capability_check" CHECK ("provider_calls"."capability" in ('story_plan', 'story', 'rewrite', 'faithfulness', 'picture', 'picture_check', 'voice', 'screen')),
	CONSTRAINT "provider_calls_status_check" CHECK ("provider_calls"."status" in ('running', 'done', 'failed')),
	CONSTRAINT "provider_calls_cost_check" CHECK ("provider_calls"."estimate_usd" >= 0 and ("provider_calls"."cost_usd" is null or "provider_calls"."cost_usd" >= 0))
);
--> statement-breakpoint
ALTER TABLE "provider_calls" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid,
	"price_code" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"credit_kind" text,
	"credits" integer,
	"amount_centavos" integer NOT NULL,
	"currency" text DEFAULT 'PHP' NOT NULL,
	"provider" text NOT NULL,
	"provider_checkout_id" text,
	"provider_payment_id" text,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_provider_checkout_id_unique" UNIQUE("provider_checkout_id"),
	CONSTRAINT "orders_status_check" CHECK ("orders"."status" in ('pending', 'paid', 'failed', 'expired', 'refunded')),
	CONSTRAINT "orders_credit_kind_check" CHECK ("orders"."credit_kind" in ('picture', 'video')),
	CONSTRAINT "orders_credits_check" CHECK (("orders"."credit_kind" is null) = ("orders"."credits" is null) and ("orders"."credits" is null or "orders"."credits" > 0)),
	CONSTRAINT "orders_amount_centavos_check" CHECK ("orders"."amount_centavos" >= 0)
);
--> statement-breakpoint
ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid,
	"credit_kind" text NOT NULL,
	"kind" text NOT NULL,
	"delta" integer NOT NULL,
	"balance_after" integer NOT NULL,
	"job_id" uuid,
	"order_id" uuid,
	"book_id" uuid,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_entries_credit_kind_check" CHECK ("ledger_entries"."credit_kind" in ('picture', 'video')),
	CONSTRAINT "ledger_entries_kind_check" CHECK ("ledger_entries"."kind" in ('purchase', 'debit', 'refund', 'free', 'adjustment')),
	CONSTRAINT "ledger_entries_delta_check" CHECK (case "ledger_entries"."kind" when 'debit' then "ledger_entries"."delta" < 0 when 'adjustment' then "ledger_entries"."delta" <> 0 else "ledger_entries"."delta" > 0 end),
	CONSTRAINT "ledger_entries_balance_after_check" CHECK ("ledger_entries"."balance_after" >= 0)
);
--> statement-breakpoint
ALTER TABLE "ledger_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"kind" text NOT NULL,
	"credit_kind" text,
	"credits" integer,
	"amount_centavos" integer,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prices_code_unique" UNIQUE("code"),
	CONSTRAINT "prices_kind_check" CHECK ("prices"."kind" in ('pack', 'cost', 'allowance', 'cap')),
	CONSTRAINT "prices_credit_kind_check" CHECK ("prices"."credit_kind" in ('picture', 'video')),
	CONSTRAINT "prices_numbers_check" CHECK (("prices"."credits" is null or "prices"."credits" >= 0) and ("prices"."amount_centavos" is null or "prices"."amount_centavos" >= 0))
);
--> statement-breakpoint
ALTER TABLE "prices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "device_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"code_hash" text,
	"code_expires_at" timestamp with time zone,
	"token_hash" text,
	"label" text NOT NULL,
	"linked_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "device_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "device_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "private_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"book_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"switched_off_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "private_links_book_id_unique" UNIQUE("book_id"),
	CONSTRAINT "private_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "private_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_id_users_id_fk" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_events" ADD CONSTRAINT "consent_events_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "books" ADD CONSTRAINT "books_owner_id_accounts_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "narrations" ADD CONSTRAINT "narrations_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_stages" ADD CONSTRAINT "job_stages_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_calls" ADD CONSTRAINT "provider_calls_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_calls" ADD CONSTRAINT "provider_calls_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_calls" ADD CONSTRAINT "provider_calls_stage_id_job_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."job_stages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_calls" ADD CONSTRAINT "provider_calls_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_links" ADD CONSTRAINT "device_links_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "private_links" ADD CONSTRAINT "private_links_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "books_owner_id_updated_at_index" ON "books" USING btree ("owner_id","updated_at");--> statement-breakpoint
CREATE INDEX "jobs_account_id_index" ON "jobs" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "jobs_book_id_created_at_index" ON "jobs" USING btree ("book_id","created_at");--> statement-breakpoint
CREATE INDEX "jobs_page_id_index" ON "jobs" USING btree ("page_id");--> statement-breakpoint
CREATE INDEX "jobs_run_id_index" ON "jobs" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "provider_calls_account_id_index" ON "provider_calls" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "provider_calls_job_id_index" ON "provider_calls" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "provider_calls_stage_id_index" ON "provider_calls" USING btree ("stage_id");--> statement-breakpoint
CREATE INDEX "provider_calls_book_id_index" ON "provider_calls" USING btree ("book_id");--> statement-breakpoint
CREATE INDEX "provider_calls_started_at_index" ON "provider_calls" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "orders_account_id_index" ON "orders" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "ledger_entries_account_id_created_at_index" ON "ledger_entries" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "ledger_entries_book_id_index" ON "ledger_entries" USING btree ("book_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_entries_one_debit_per_job" ON "ledger_entries" USING btree ("job_id") WHERE "ledger_entries"."kind" = 'debit';--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_entries_one_refund_per_job" ON "ledger_entries" USING btree ("job_id") WHERE "ledger_entries"."kind" = 'refund';--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_entries_one_purchase_per_order" ON "ledger_entries" USING btree ("order_id") WHERE "ledger_entries"."kind" = 'purchase';--> statement-breakpoint
CREATE INDEX "device_links_account_id_index" ON "device_links" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "device_links_code_hash_index" ON "device_links" USING btree ("code_hash");