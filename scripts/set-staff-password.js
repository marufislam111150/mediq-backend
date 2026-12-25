require('dotenv').config();
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  const [email, password] = process.argv.slice(2);

  if (!email || !password) {
    console.error('Use: node scripts/set-staff-password.js <email> <password>');
    process.exit(1);
  }
  if (password.length < 8) {
    console.error('Password komporse 8 character hote hobe');
    process.exit(1);
  }

  const user = await prisma.users.findUnique({
    where: { email: email.toLowerCase().trim() },
  });
  if (!user) {
    console.error(`User paoa jay nai: ${email}`);
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 12);
  await prisma.users.update({
    where: { id: user.id },
    data: { password_hash: hash },
  });

  console.log(`OK: ${user.email} (role: ${user.role}) password set holo`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());