import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🧹 Purging all non-admin user credentials from the database...');

  // 1. Identify or ensure the Master Admin user (sanskar@gmail.com)
  const adminEmail = 'sanskar@gmail.com';
  const adminPhone = '+919000000099';
  const adminPassword = 'admin@123';

  let admin = await prisma.user.findFirst({
    where: {
      OR: [{ email: adminEmail }, { phone: adminPhone }],
    },
  });

  const passwordHash = await bcrypt.hash(adminPassword, 10);

  if (!admin) {
    console.log(`Creating Master Admin account (${adminEmail})...`);
    admin = await prisma.user.create({
      data: {
        email: adminEmail,
        phone: adminPhone,
        passwordHash,
        role: 'MASTER_ADMIN',
        status: 'ACTIVE',
        isEmailVerified: true,
        isPhoneVerified: true,
      },
    });
  } else {
    // Ensure password and role are active
    admin = await prisma.user.update({
      where: { id: admin.id },
      data: {
        passwordHash,
        role: 'MASTER_ADMIN',
        status: 'ACTIVE',
      },
    });
  }

  const adminId = admin.id;
  console.log(`🔒 Preserved Master Admin: ${admin.email} (ID: ${adminId})`);

  // 2. Delete child records that depend on non-admin users
  console.log('Deleting dependent medical records, consultations, and associations...');
  await prisma.auditLog.deleteMany({});
  await prisma.notification.deleteMany({});
  await prisma.paymentInvoice.deleteMany({});
  await prisma.medicalReport.deleteMany({});
  await prisma.diagnosticRequest.deleteMany({});
  await prisma.prescriptionItem.deleteMany({});
  await prisma.prescription.deleteMany({});
  await prisma.diagnosis.deleteMany({});
  await prisma.consultation.deleteMany({});
  await prisma.appointment.deleteMany({});
  await prisma.doctorAvailabilitySlot.deleteMany({});
  await prisma.doctorClinicAssociation.deleteMany({});

  // 3. Delete Patient, Doctor, ClinicStaff records
  await prisma.clinicStaff.deleteMany({});
  await prisma.doctor.deleteMany({});
  await prisma.patient.deleteMany({});

  // 4. Delete all other users except admin
  const deleteResult = await prisma.user.deleteMany({
    where: {
      id: { not: adminId },
    },
  });

  console.log(`✅ Removed ${deleteResult.count} credential record(s) from the database.`);

  // 5. Verify remaining users
  const remainingUsers = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      phone: true,
      role: true,
      status: true,
    },
  });

  console.log('\n📋 Active Database Users:');
  console.table(remainingUsers);
}

main()
  .catch((e) => {
    console.error('❌ Failed to clean database credentials:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
