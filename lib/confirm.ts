import 'server-only';
import { createHmac } from 'crypto';

// Signs the "confirm this is your email" link so only the person holding the signed-copy email can use it.
export const confirmToken = (authId: string, email: string) =>
  createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(`confirm|${authId}|${email.trim().toLowerCase()}`).digest('hex').slice(0, 40);
