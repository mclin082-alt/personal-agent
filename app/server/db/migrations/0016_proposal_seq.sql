-- Chat round 2 (docs/design/chat-input.md): one message can hold several new items, so a
-- proposal is unique per (message, seq) instead of per message. Same table: the RLS policy
-- task_proposals_owner and the table-level grants of 0002 already cover the new column.
DROP INDEX "task_proposals_message_idx";--> statement-breakpoint
ALTER TABLE "task_proposals" ADD COLUMN "seq" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "task_proposals_message_seq_idx" ON "task_proposals" USING btree ("message_id","seq");