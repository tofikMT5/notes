import { pgTable, text, integer, boolean, timestamp, uuid, jsonb, index } from 'drizzle-orm/pg-core';

export const books = pgTable('chapterly_books', {
  id: text('id').primaryKey(), title: text('title').notNull(), subject: text('subject').notNull(),
  grade: integer('grade').notNull(), board: text('board').notNull(), price: integer('price').notNull(),
  description: text('description').notNull(), cover: text('cover').notNull(), badge: text('badge').notNull().default(''),
  chapters: jsonb('chapters').$type<string[]>().notNull(), pages: integer('pages').notNull().default(8),
  hasFile: boolean('has_file').notNull().default(false), published: boolean('published').notNull().default(true),
  position: integer('position').notNull().default(100), createdAt: timestamp('created_at').notNull().defaultNow(),
});
export const documents = pgTable('chapterly_documents', {
  bookId: text('book_id').primaryKey().references(() => books.id), full: text('full_pdf').notNull(), preview: text('preview_pdf').notNull(),
});
export const bookFiles = pgTable('chapterly_book_files', {
  id: text('id').primaryKey(),
  bookId: text('book_id').notNull().references(() => books.id),
  title: text('title').notNull(),
  full: text('full_pdf').notNull(),
  preview: text('preview_pdf').notNull(),
  pages: integer('pages').notNull().default(8),
  position: integer('position').notNull().default(0),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});
export const students = pgTable('chapterly_students', {
  id: uuid('id').primaryKey().defaultRandom(), name: text('name').notNull(), email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(), createdAt: timestamp('created_at').notNull().defaultNow(),
});
export const sessions = pgTable('chapterly_sessions', {
  token: text('token_hash').primaryKey(), guestId: uuid('guest_id').notNull().defaultRandom(),
  studentId: uuid('student_id').references(() => students.id), admin: boolean('admin').notNull().default(false),
  expiresAt: timestamp('expires_at').notNull(),
});
export const orders = pgTable('chapterly_orders', {
  id: uuid('id').primaryKey().defaultRandom(), owner: text('owner').notNull(), bookId: text('book_id').notNull().references(() => books.id),
  email: text('email').notNull(), phone: text('phone').notNull(), price: integer('price').notNull(),
  status: text('status').notNull().default('pending'), delivery: text('delivery').notNull().default('pending'),
  gatewayId: text('gateway_order_id').unique(), paymentId: text('payment_id').unique(),
  termsVersion: text('terms_version'), termsAcceptedAt: timestamp('terms_accepted_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, t => [index('chapterly_order_owner_idx').on(t.owner)]);
export const tickets = pgTable('chapterly_tickets', {
  id: uuid('id').primaryKey().defaultRandom(), owner: text('owner').notNull(), orderId: uuid('order_id').references(() => orders.id),
  email: text('email').notNull(), subject: text('subject').notNull(), message: text('message').notNull(),
  status: text('status').notNull().default('Open'), reply: text('reply').notNull().default(''),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, t => [index('chapterly_ticket_owner_idx').on(t.owner)]);
export const challenges = pgTable('chapterly_challenges', {
  id: uuid('id').primaryKey().defaultRandom(), answer: text('answer_hash').notNull(), expiresAt: timestamp('expires_at').notNull(),
});
export const rateLimits = pgTable('chapterly_rate_limits', {
  key: text('key').primaryKey(), hits: integer('hits').notNull().default(1), expiresAt: timestamp('expires_at').notNull(),
});
export const adminCredentials = pgTable('chapterly_admin_credentials', {
  id: text('id').primaryKey(), passwordHash: text('password_hash').notNull(),
  updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
});
export const demoActivity = pgTable('chapterly_demo_activity', {
  id: text('id').primaryKey(), baseCount: integer('base_count').notNull().default(449),
  startedAt: timestamp('started_at',{withTimezone:true}).notNull().defaultNow(),
});
