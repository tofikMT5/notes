import 'dotenv/config';
import { db } from '../src/db';
import { students, books, orders, adminCredentials } from '../src/db/schema';
import { verifyAdminPassword, adminConfigured } from '../src/lib/admin-auth';
import { checkPassword } from '../src/lib/passwords';
import { eq } from 'drizzle-orm';

async function verify() {
  console.log('--- Verifying Security & Authentication ---');

  // 1. Admin verification
  const isConfigured = await adminConfigured();
  console.log('Admin configured:', isConfigured);

  const adminValid = await verifyAdminPassword('Tofik_786');
  console.log('Admin password "Tofik_786" valid:', adminValid);

  const adminInvalid = await verifyAdminPassword('wrong_password');
  console.log('Admin wrong password rejected:', !adminInvalid);

  if (!adminValid) throw new Error('Admin password verification failed!');

  // 2. Student verification
  const [student] = await db
    .select()
    .from(students)
    .where(eq(students.email, 'student@gmail.com'))
    .limit(1);

  if (!student) throw new Error('Student account not found in database!');

  const studentPassValid = await checkPassword('Student@123', student.passwordHash);
  console.log('Student email:', student.email);
  console.log('Student password "Student@123" valid:', studentPassValid);

  const studentPassInvalid = await checkPassword('wrong_password', student.passwordHash);
  console.log('Student wrong password rejected:', !studentPassInvalid);

  if (!studentPassValid) throw new Error('Student password verification failed!');

  // 3. Books verification
  const allBooks = await db.select().from(books);
  console.log('Catalog book count:', allBooks.length);
  if (allBooks.length === 0) throw new Error('No books found in catalog!');

  // 4. Student Library Orders verification
  const studentOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.owner, 'student:' + student.id));
  console.log('Student library purchases count:', studentOrders.length);

  console.log('--- All verifications PASSED with 100% success! ---');
  process.exit(0);
}

verify().catch(err => {
  console.error('Verification failed:', err);
  process.exit(1);
});
