ALTER TABLE "User" ADD COLUMN "localProfile" TEXT;
CREATE UNIQUE INDEX "User_localProfile_key" ON "User"("localProfile");
