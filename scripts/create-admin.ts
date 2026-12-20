import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = 'sanskar@gmail.com';
  const password = 'admin@123';
  const phone = '+919000000099';

  console.log('🔐 Creating Master Admin account...');

  // Check if already exists
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { phone }] },
  });

  if (existing) {
    console.log(`⚠️  An account with email "${email}" already exists. Updating password...`);
    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.user.update({
      where: { id: existing.id },
      data: { passwordHash, role: 'MASTER_ADMIN', status: 'ACTIVE' },
    });
    console.log('✅ Admin account updated successfully!');
  } else {
    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.user.create({
      data: {
        email,
        phone,
        passwordHash,
        role: 'MASTER_ADMIN',
        status: 'ACTIVE',
        isEmailVerified: true,
        isPhoneVerified: true,
      },
    });
    console.log('✅ Master Admin account created successfully!');
  }

  console.log('');
  console.log('🎉 Login credentials:');
  console.log(`   Email   : ${email}`);
  console.log(`   Password: ${password}`);
  console.log(`   Role    : MASTER_ADMIN`);
  console.log('');
  console.log('👉 Login at: http://localhost:5173/login');
}

main()
  .catch((e) => {
    console.error('❌ Failed to create admin:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
