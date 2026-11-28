import 'dotenv/config';
import { db, SCHEMA_SQL, persistDb } from '../src/db';
import { adminCredentials, students, books, orders, demoActivity } from '../src/db/schema';
import { passwordHash } from '../src/lib/passwords';
import { ensureCatalog } from '../src/lib/catalog';
import { eq } from 'drizzle-orm';

async function main() {
  console.log('--- Initializing Chapterly Database ---');

  // 1. Admin Credentials
  const adminPass = process.env.ADMIN_PASSWORD || 'Tofik_786';
  const adminDigest = await passwordHash(adminPass);
  await db
    .insert(adminCredentials)
    .values({ id: 'super-admin', passwordHash: adminDigest })
    .onConflictDoUpdate({
      target: adminCredentials.id,
      set: { passwordHash: adminDigest, updatedAt: new Date() },
    });
  console.log('Admin credentials seeded (Password: ' + adminPass + ')');

  // 2. Ensure Catalog
  await ensureCatalog();
  console.log('Book catalog seeded.');

  // 3. Student Account
  const studentEmail = 'student@gmail.com';
  const studentPass = 'Student@123';
  const studentDigest = await passwordHash(studentPass);
  
  const [existingStudent] = await db
    .select()
    .from(students)
    .where(eq(students.email, studentEmail))
    .limit(1);

  let studentId = existingStudent?.id;

  if (!existingStudent) {
    const [created] = await db
      .insert(students)
      .values({
        name: 'Student User',
        email: studentEmail,
        passwordHash: studentDigest,
      })
      .returning();
    studentId = created.id;
    console.log('Student account created: ' + studentEmail + ' (Password: ' + studentPass + ')');
  } else {
    await db
      .update(students)
      .set({ passwordHash: studentDigest })
      .where(eq(students.id, studentId));
    console.log('Student account updated: ' + studentEmail + ' (Password: ' + studentPass + ')');
  }

  // 4. Seed Demo Purchase for Student so Library has content
  const [sampleBook] = await db.select().from(books).limit(1);
  if (sampleBook && studentId) {
    const owner = 'student:' + studentId;
    const [existingOrder] = await db
      .select()
      .from(orders)
      .where(eq(orders.owner, owner))
      .limit(1);

    if (!existingOrder) {
      await db.insert(orders).values({
        owner,
        bookId: sampleBook.id,
        email: studentEmail,
        phone: '9876543210',
        price: sampleBook.price,
        status: 'demo',
        delivery: 'demo',
        termsVersion: '2026-Q1',
        termsAcceptedAt: new Date(),
      });
      console.log('Sample demo order created for student library: ' + sampleBook.title);
    }
  }

  // 5. Seed Demo Activity
  await db
    .insert(demoActivity)
    .values({ id: 'live', baseCount: 449, startedAt: new Date() })
    .onConflictDoNothing();
  console.log('Demo activity counter initialized.');

  // Persist snapshot to disk
  await persistDb();
  console.log('Snapshot persisted to .chapterly_db.tar.gz');

  console.log('--- Database seeding completed successfully! ---');
  process.exit(0);
}

main().catch(err => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
