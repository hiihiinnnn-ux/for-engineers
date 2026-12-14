import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';

const globalDb = globalThis as typeof globalThis & { engineeringDb?: PrismaClient };

export function database() {
  if (!process.env.DATABASE_URL || process.env.FE_USE_DATABASE === '0' && process.env.NODE_ENV !== 'production') return null;
  globalDb.engineeringDb ??= new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000, max: 5 }),
  });
  return globalDb.engineeringDb;
}
