export type BookFile = {
  id: string;
  bookId?: string;
  title: string;
  pages: number;
  position?: number;
};
export type Book = {
  id: string; title: string; subject: string; grade: number; board: string; price: number; description: string;
  cover: string; badge: string; chapters: string[]; pages: number; hasFile: boolean; published: boolean; position: number;
  files?: BookFile[];
};
export type Student = { name: string; email: string };
export type Purchase = { id: string; book: Book; email: string; price: number; status: string; delivery: string; createdAt: string };
export type Ticket = { id: string; email: string; subject: string; message: string; status: string; reply: string; createdAt: string; orderId: string | null };
export type ChallengeValue = { challengeId?: string; answer?: string; captchaToken?: string };
export const money = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export const dateLabel = (s: string) => new Date(s).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });
export async function request<T>(path: string, body?: unknown, method?: string): Promise<T> {
  const response = await fetch(path, { method: method || (body === undefined ? 'GET' : 'POST'), credentials: 'same-origin', cache:'no-store',
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data as T;
}
