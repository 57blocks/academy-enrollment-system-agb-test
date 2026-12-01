-- Domain invariants Prisma cannot express, so the database refuses what the API validation already refuses
-- (Q-010, Q-011, Q-012, Q-004). Keep them when regenerating migrations.
ALTER TABLE "disciplines" ADD CONSTRAINT "ck_disciplines_credit_value" CHECK ("credit_value" >= 1);
ALTER TABLE "offerings" ADD CONSTRAINT "ck_offerings_seat_capacity" CHECK ("seat_capacity" >= 1);
ALTER TABLE "discipline_prerequisites" ADD CONSTRAINT "ck_prerequisites_not_self" CHECK ("discipline_id" <> "prerequisite_id");
ALTER TABLE "academic_profiles" ADD CONSTRAINT "ck_profiles_completed_credits" CHECK ("completed_credits" IS NULL OR "completed_credits" >= 0);
ALTER TABLE "academic_profiles" ADD CONSTRAINT "ck_profiles_grade_average" CHECK ("grade_average" IS NULL OR "grade_average" BETWEEN 0 AND 10);
ALTER TABLE "enrollment_cycles" ADD CONSTRAINT "ck_cycles_cycle_number" CHECK ("cycle_number" BETWEEN 1 AND 3);
