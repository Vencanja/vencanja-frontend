/**
 * Server-only entry point for Next.js server components (SPEC §3.3). Importing
 * this module from browser code fails the build, so server components can reuse
 * the API's business rules without exposing database, Storage or email code.
 */
import 'server-only';

export { findEventForOwner, toWeddingPayload, type WeddingPayload } from './services/events.ts';
export {
  eventBySlug,
  getGuestInvitation,
  toPublicWedding,
  type PublicGallery,
  type PublicGuest,
  type PublicWedding,
} from './services/public.ts';
export { listGuests, type GuestRow } from './services/guests.ts';
export { getProfileById, type ProfileRow } from './services/profiles.ts';
