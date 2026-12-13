import type { APIRequestContext } from '@playwright/test';
import type { ContactMessageDto } from '@portfolio/contracts/contact';
import { ADMIN, API_ORIGIN } from './env';

const API = `${API_ORIGIN}/api/v1`;

/** The admin inbox of the contact form, read through the API with the admin's session. */
export async function contactMessages(request: APIRequestContext): Promise<ContactMessageDto[]> {
  const signIn = await request.post(`${API}/auth/sign-in`, { data: ADMIN });
  if (!signIn.ok()) throw new Error(`Admin sign-in failed: ${signIn.status()}`);
  const response = await request.get(`${API}/contact/messages`);
  if (!response.ok()) throw new Error(`Reading the messages failed: ${response.status()}`);
  const { messages } = (await response.json()) as { messages: ContactMessageDto[] };
  return messages;
}
