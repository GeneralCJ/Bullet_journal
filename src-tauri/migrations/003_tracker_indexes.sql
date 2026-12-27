CREATE INDEX IF NOT EXISTS idx_tracker_logs_date ON tracker_logs(log_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_stack_events_date ON tracker_stack_events(log_date) WHERE deleted_at IS NULL;
