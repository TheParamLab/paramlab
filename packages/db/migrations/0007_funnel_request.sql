CREATE TABLE "funnel_request" (
	"visitor" uuid NOT NULL,
	"topic" varchar(24) NOT NULL,
	"vehicle" varchar(110),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "funnel_request_visitor_topic_pk" PRIMARY KEY("visitor","topic")
);
