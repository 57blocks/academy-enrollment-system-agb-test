-- Seats each decision run allocated against (per offering): results of a finished run keep showing them (A15).
ALTER TABLE "decision_runs" ADD COLUMN "seat_snapshot" JSONB;
