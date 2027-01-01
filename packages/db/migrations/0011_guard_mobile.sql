CREATE TABLE "guard_mobile" (
	"user_id" text PRIMARY KEY NOT NULL,
	"digest" text NOT NULL,
	"expires" timestamp with time zone NOT NULL,
	CONSTRAINT "guard_mobile_digest_unique" UNIQUE("digest")
);
--> statement-breakpoint
ALTER TABLE "guard_mobile" ADD CONSTRAINT "guard_mobile_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;