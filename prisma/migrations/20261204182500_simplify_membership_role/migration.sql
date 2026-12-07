-- Remove o valor OWNER do enum MembershipRole: a posse do box já é
-- modelada em Box.ownerId, então membership é sempre COACH ou STUDENT.
ALTER TYPE "MembershipRole" RENAME TO "MembershipRole_old";
CREATE TYPE "MembershipRole" AS ENUM ('COACH', 'STUDENT');
ALTER TABLE "box_memberships" ALTER COLUMN "role" TYPE "MembershipRole" USING ("role"::text::"MembershipRole");
DROP TYPE "MembershipRole_old";
