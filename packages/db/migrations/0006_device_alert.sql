CREATE TABLE "device_alert" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"device" varchar(64) NOT NULL,
	"email" varchar(254) NOT NULL,
	"consent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	CONSTRAINT "device_alert_device_email_unique" UNIQUE("device","email")
);
