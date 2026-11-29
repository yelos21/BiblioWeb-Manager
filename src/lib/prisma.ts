import "dotenv/config"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../generated/prisma/client";

const adapter = new PrismaPg({connectionString: process.env.DATABASE_URL});

const globalForPrisma = global as unknown as {prisma: PrismaClient}

export const prisma = globalForPrisma.prisma || new PrismaClient({ adapter });

// Neon puede tardar varios segundos en despertar. El timeout por defecto de
// las transacciones interactivas es de 5 s y provoca P2028 en el primer uso.
export const opcionesTransaccion = {
  maxWait: 10_000,
  timeout: 20_000,
} as const;

if(process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

