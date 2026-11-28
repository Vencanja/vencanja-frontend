import { Body, Button, Container, Head, Html, Preview, render, Section, Text } from '@react-email/components';
import type { Language } from '@uspomena/shared';
import { createElement as h } from 'react';

/**
 * "Photos are ready" email (UC-43, SYS-13, SPEC D7): React Email, sr/en/ru, wedding
 * and celebration wording ported from the prototype (`notifications` namespace).
 * Guests get their personal gallery link, QR subscribers the event's QR gallery link.
 * Written with `createElement` so the API package needs no JSX transform.
 */
type Copy = {
  subject: (p1: string, p2: string) => string;
  intro: (name: string) => string;
  signature: (p1: string, p2: string) => string;
  button: string;
  guestFallback: string;
  footer: string;
};

const WEDDING: Record<Language, Copy> = {
  sr: {
    subject: (p1, p2) => `Slike sa venčanja ${p1} i ${p2} su spremne`,
    intro: (name) => `Dragi ${name}, slike sa našeg venčanja su spremne! Pogledajte šta su gosti uslikali:`,
    signature: (p1, p2) => `${p1} i ${p2}`,
    button: 'Pogledaj galeriju',
    guestFallback: 'goste',
    footer: 'Ovaj mejl ste dobili jer ste ostavili adresu da vas obavestimo kada slike budu spremne.',
  },
  en: {
    subject: (p1, p2) => `Photos from ${p1} & ${p2}’s wedding are ready`,
    intro: (name) => `Dear ${name}, the photos from our wedding are ready! See what the guests captured:`,
    signature: (p1, p2) => `${p1} & ${p2}`,
    button: 'View gallery',
    guestFallback: 'guest',
    footer: 'You are receiving this email because you left your address to be notified when the photos are ready.',
  },
  ru: {
    subject: (p1, p2) => `Фото со свадьбы ${p1} и ${p2} готовы`,
    intro: (name) => `Дорогие ${name}, фото с нашей свадьбы готовы! Посмотрите, что сняли гости:`,
    signature: (p1, p2) => `${p1} и ${p2}`,
    button: 'Смотреть галерею',
    guestFallback: 'гости',
    footer: 'Вы получили это письмо, потому что оставили адрес, чтобы узнать, когда фото будут готовы.',
  },
};

/** Celebration overlay (SYS-8): only subject, intro and signature differ. */
const CELEBRATION: Record<Language, Pick<Copy, 'subject' | 'intro' | 'signature'>> = {
  sr: {
    subject: (p1) => `${p1}: slike sa proslave su spremne`,
    intro: (name) => `Dragi ${name}, slike sa proslave su spremne! Pogledajte šta su gosti uslikali:`,
    signature: (p1) => p1,
  },
  en: {
    subject: (p1) => `Photos from ${p1}’s celebration are ready`,
    intro: (name) => `Dear ${name}, the photos from the celebration are ready! See what the guests captured:`,
    signature: (p1) => p1,
  },
  ru: {
    subject: (p1) => `Фото с праздника ${p1} готовы`,
    intro: (name) => `Дорогие ${name}, фото с праздника готовы! Посмотрите, что сняли гости:`,
    signature: (p1) => p1,
  },
};

export type PhotosReadyInput = {
  locale: Language;
  eventType: 'wedding' | 'celebration';
  partner1: string;
  partner2: string;
  /** Guest name, or the QR subscriber's name; empty → a neutral greeting. */
  name: string;
  /** Personal gallery link (guest) or the QR gallery link (subscriber). */
  link: string;
};

export const photosReadyCopy = (input: PhotosReadyInput) => {
  const base = WEDDING[input.locale] ?? WEDDING.sr;
  const overlay = input.eventType === 'celebration' ? (CELEBRATION[input.locale] ?? CELEBRATION.sr) : null;
  const copy = { ...base, ...(overlay ?? {}) };
  const name = input.name.trim() || base.guestFallback;
  return {
    subject: copy.subject(input.partner1, input.partner2),
    intro: copy.intro(name),
    signature: copy.signature(input.partner1, input.partner2),
    button: base.button,
    footer: base.footer,
  };
};

const colors = { ink: '#1E2A24', muted: '#6B6F68', green: '#2D4A3E', cream: '#F6F3EE', line: '#E4DED3' };

/** The email as a React Email element (exported for previews and tests). */
export const PhotosReadyEmail = (input: PhotosReadyInput) => {
  const copy = photosReadyCopy(input);
  return h(
    Html,
    { lang: input.locale },
    h(Head, null),
    h(Preview, null, copy.subject),
    h(
      Body,
      {
        style: {
          backgroundColor: colors.cream,
          fontFamily: 'Georgia, serif',
          color: colors.ink,
          margin: 0,
          padding: '24px 0',
        },
      },
      h(
        Container,
        {
          style: {
            maxWidth: 520,
            backgroundColor: '#FFFFFF',
            border: `1px solid ${colors.line}`,
            borderRadius: 16,
            padding: '32px 28px',
          },
        },
        h(
          Text,
          { style: { fontSize: 13, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#8A6D2B', margin: 0 } },
          'Uspomena',
        ),
        h(Text, { style: { fontSize: 18, lineHeight: '1.5', margin: '16px 0 20px' } }, copy.intro),
        h(
          Section,
          { style: { margin: '8px 0 20px' } },
          h(
            Button,
            {
              href: input.link,
              style: {
                backgroundColor: colors.green,
                color: colors.cream,
                borderRadius: 999,
                padding: '14px 26px',
                fontFamily: 'Helvetica, Arial, sans-serif',
                fontSize: 16,
                textDecoration: 'none',
              },
            },
            copy.button,
          ),
        ),
        h(
          Text,
          { style: { fontSize: 13, color: colors.muted, wordBreak: 'break-all', margin: '0 0 24px' } },
          input.link,
        ),
        h(Text, { style: { fontSize: 20, fontStyle: 'italic', margin: '0 0 24px' } }, copy.signature),
        h(
          Text,
          { style: { fontSize: 12, color: colors.muted, margin: 0, fontFamily: 'Helvetica, Arial, sans-serif' } },
          copy.footer,
        ),
      ),
    ),
  );
};

/** Subject, HTML and plain text for `EmailSender`. */
export const renderPhotosReady = async (
  input: PhotosReadyInput,
): Promise<{ subject: string; html: string; text: string }> => {
  const element = PhotosReadyEmail(input);
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  return { subject: photosReadyCopy(input).subject, html, text };
};
