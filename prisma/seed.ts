import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEMO_EMAIL = "admin@demo.local";
const DEMO_PASSWORD = "DemoAdmin123!";
const SYSTEM_EMAIL = "system@kodi.local";
const SYSTEM_PASSWORD = "SystemAdmin123!";

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await prisma.organization.upsert({
    where: { id: "org_demo" },
    update: { name: "Demo Fiber Co", plan: "trial" },
    create: { id: "org_demo", name: "Demo Fiber Co", plan: "trial" },
  });

  await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {
      name: "Demo Admin",
      passwordHash,
      role: "ADMIN",
      organizationId: "org_demo",
    },
    create: {
      organizationId: "org_demo",
      name: "Demo Admin",
      email: DEMO_EMAIL,
      passwordHash,
      role: "ADMIN",
    },
  });

  await prisma.warehouse.upsert({
    where: {
      organizationId_name: { organizationId: "org_demo", name: "Main warehouse" },
    },
    update: {},
    create: { organizationId: "org_demo", name: "Main warehouse" },
  });

  const systemHash = await bcrypt.hash(SYSTEM_PASSWORD, 10);
  await prisma.organization.upsert({
    where: { id: "org_system" },
    update: { name: "Kodi", suspended: false },
    create: { id: "org_system", name: "Kodi", plan: "trial", suspended: false },
  });
  await prisma.user.upsert({
    where: { email: SYSTEM_EMAIL },
    update: {
      name: "System Admin",
      passwordHash: systemHash,
      role: "SYSTEM",
      organizationId: "org_system",
    },
    create: {
      organizationId: "org_system",
      name: "System Admin",
      email: SYSTEM_EMAIL,
      passwordHash: systemHash,
      role: "SYSTEM",
    },
  });

  console.log(`Demo company: Demo Fiber Co`);
  console.log(`Demo login: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  console.log(`System admin: ${SYSTEM_EMAIL} / ${SYSTEM_PASSWORD}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
