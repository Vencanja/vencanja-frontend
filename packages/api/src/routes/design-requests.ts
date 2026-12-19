import { Hono, type Context } from 'hono';
import { desc, eq } from 'drizzle-orm';

import {
  isDesignRequestStatus,
  MAX_DESIGN_REQUEST_COLORS_LENGTH,
  MAX_DESIGN_REQUEST_DESCRIPTION_LENGTH,
  MAX_DESIGN_REQUEST_NOTE_LENGTH,
  RuleViolation,
} from '@uspomena/shared';

import { getDb } from '../db/client.ts';
import { designRequests, events, profiles } from '../db/schema.ts';
import { errorBody, type AppEnv } from '../http.ts';
import { findEventForOwner } from '../services/events.ts';

const requestPayload = (row: typeof designRequests.$inferSelect) => ({
  id: row.id,
  eventId: row.eventId,
  style: row.style,
  budget: row.budget,
  likedTemplateIds: row.likedTemplateIds,
  colors: row.colors,
  deadline: row.deadline,
  description: row.description,
  contactPhone: row.contactPhone,
  status: row.status,
  designerNote: row.designerNote,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const body = async (c: Context<AppEnv>): Promise<Record<string, unknown>> =>
  (((await c.req.json().catch(() => ({}))) as Record<string, unknown>) ?? {});

const textField = (value: unknown, max: number): string => {
  if (typeof value !== 'string') throw new RuleViolation('badRequest');
  const text = value.trim();
  if (!text || text.length > max) throw new RuleViolation('textTooLong', { max });
  return text;
};

export const designRequestRoutes = new Hono<AppEnv>()
  .get('/weddings/:id/design-requests', async (c) => {
    const profile = c.get('profile');
    if (!profile) return c.json(errorBody(c, 'unauthorized'), 401);
    const event = await findEventForOwner(profile.id);
    if (!event || event.id !== c.req.param('id')) {
      return c.json(errorBody(c, 'weddingNotFound'), 404);
    }
    const rows = await getDb()
      .select()
      .from(designRequests)
      .where(eq(designRequests.eventId, event.id))
      .orderBy(desc(designRequests.createdAt));
    return c.json({ requests: rows.map(requestPayload) });
  })
  .post('/weddings/:id/design-requests', async (c) => {
    const profile = c.get('profile');
    if (!profile) return c.json(errorBody(c, 'unauthorized'), 401);
    const event = await findEventForOwner(profile.id);
    if (!event || event.id !== c.req.param('id')) {
      return c.json(errorBody(c, 'weddingNotFound'), 404);
    }
    if (!profile.phone.trim()) return c.json(errorBody(c, 'phoneRequiredForCustomDesign'), 422);

    const input = await body(c);
    const description =
      typeof input.description === 'string' && input.description.trim().length > 0
        ? textField(input.description, MAX_DESIGN_REQUEST_DESCRIPTION_LENGTH)
        : (() => {
            throw new RuleViolation('designDescriptionRequired');
          })();
    const style = textField(input.style, 100);
    const budget = textField(input.budget, 100);
    const colors = typeof input.colors === 'string'
      ? input.colors.trim().slice(0, MAX_DESIGN_REQUEST_COLORS_LENGTH)
      : '';
    const likedTemplateIds = Array.isArray(input.likedTemplateIds)
      ? input.likedTemplateIds.filter((value): value is string =>
          typeof value === 'string' && value.length > 0 && value.length <= 64,
        ).slice(0, 11)
      : [];
    const deadline = typeof input.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.deadline)
      ? input.deadline
      : null;

    const [created] = await getDb()
      .insert(designRequests)
      .values({
        eventId: event.id,
        style,
        budget,
        likedTemplateIds,
        colors,
        deadline,
        description,
        contactPhone: profile.phone,
      })
      .returning();
    if (!created) return c.json(errorBody(c, 'internalError'), 500);
    return c.json({ request: requestPayload(created) }, 201);
  })
  .get('/admin/design-requests', async (c) => {
    const rows = await getDb()
      .select({
        request: designRequests,
        event: events,
        profile: profiles,
      })
      .from(designRequests)
      .innerJoin(events, eq(designRequests.eventId, events.id))
      .innerJoin(profiles, eq(events.ownerId, profiles.id))
      .orderBy(desc(designRequests.createdAt));
    return c.json({
      requests: rows.map(({ request, event, profile }) => ({
        ...requestPayload(request),
        event: {
          id: event.id,
          type: event.type,
          partner1: event.partner1,
          partner2: event.partner2,
          occasion: event.occasion,
          slug: event.slug,
        },
        organizer: {
          id: profile.id,
          email: profile.email,
          name: profile.name,
          phone: profile.phone,
          contactPhone: request.contactPhone,
        },
      })),
    });
  })
  .patch('/admin/design-requests/:id', async (c) => {
    const input = await body(c);
    if (input.status !== undefined && !isDesignRequestStatus(input.status)) {
      throw new RuleViolation('badStatus');
    }
    const designerNote =
      input.designerNote === undefined
        ? undefined
        : typeof input.designerNote === 'string'
          ? input.designerNote.trim().slice(0, MAX_DESIGN_REQUEST_NOTE_LENGTH)
          : null;
    if (designerNote === null) throw new RuleViolation('badRequest');

    const [updated] = await getDb()
      .update(designRequests)
      .set({
        ...(input.status !== undefined ? { status: input.status as 'received' | 'in_progress' | 'review' | 'done' } : {}),
        ...(designerNote !== undefined ? { designerNote } : {}),
        updatedAt: new Date(),
      })
      .where(eq(designRequests.id, c.req.param('id')))
      .returning();
    if (!updated) return c.json(errorBody(c, 'designRequestNotFound'), 404);
    return c.json({ request: requestPayload(updated) });
  });
