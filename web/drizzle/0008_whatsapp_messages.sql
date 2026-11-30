CREATE TABLE "whatsapp_messages" (
	"message_sid" text PRIMARY KEY NOT NULL,
	"reply" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
