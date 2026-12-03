CREATE TYPE "Role" AS ENUM ('PARTICIPANT', 'ORGANIZER');
CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

CREATE TABLE "User" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "role" "Role" NOT NULL DEFAULT 'PARTICIPANT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Workshop" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "cuisine" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "venue" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "durationMins" INTEGER NOT NULL,
  "price" INTEGER NOT NULL,
  "capacity" INTEGER NOT NULL,
  "coverColor" TEXT NOT NULL DEFAULT '#ef563d',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "organizerId" TEXT NOT NULL,
  CONSTRAINT "Workshop_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Booking" (
  "id" TEXT NOT NULL,
  "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT NOT NULL,
  "workshopId" TEXT NOT NULL,
  CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "Workshop_startsAt_cuisine_city_idx" ON "Workshop"("startsAt", "cuisine", "city");
CREATE INDEX "Workshop_organizerId_idx" ON "Workshop"("organizerId");
CREATE UNIQUE INDEX "Booking_userId_workshopId_key" ON "Booking"("userId", "workshopId");
CREATE INDEX "Booking_workshopId_status_idx" ON "Booking"("workshopId", "status");

ALTER TABLE "Workshop" ADD CONSTRAINT "Workshop_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES "Workshop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
