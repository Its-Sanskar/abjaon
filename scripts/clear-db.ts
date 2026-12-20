import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🧹 Clearing all data from the database...');

  const tablenames = [
    'AuditLog',
    'Notification',
    'PaymentInvoice',
    'MedicalReport',
    'DiagnosticRequest',
    'PrescriptionItem',
    'Prescription',
    'Diagnosis',
    'Consultation',
    'Appointment',
    'DoctorAvailabilitySlot',
    'DoctorClinicAssociation',
    'ClinicStaff',
    'Doctor',
    'Patient',
    'Clinic',
    'City',
    'User',
  ];

  for (const table of tablenames) {
    try {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${table}" CASCADE;`);
      console.log(`  ✔ Cleared table: ${table}`);
    } catch (err: any) {
      console.warn(`  ⚠ Could not truncate ${table}, falling back to deleteMany: ${err.message}`);
      const modelDelegate = (prisma as any)[table.charAt(0).toLowerCase() + table.slice(1)];
      if (modelDelegate && typeof modelDelegate.deleteMany === 'function') {
        await modelDelegate.deleteMany({});
      }
    }
  }

  console.log('✨ All data cleared successfully from the database!');
}

main()
  .catch((e) => {
    console.error('❌ Failed to clear database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
