CREATE TABLE "guard_trip" (
	"user_id" text NOT NULL,
	"trip_id" text NOT NULL,
	"summary" jsonb NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guard_trip_user_id_trip_id_pk" PRIMARY KEY("user_id","trip_id")
);
--> statement-breakpoint
ALTER TABLE "guard_trip" ADD CONSTRAINT "guard_trip_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;