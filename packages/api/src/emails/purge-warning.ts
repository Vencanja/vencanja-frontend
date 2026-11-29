import { Body, Button, Container, Head, Html, Preview, render, Section, Text } from '@react-email/components';
import type { Language } from '@uspomena/shared';
import { createElement as h } from 'react';

/**
 * SYS-10 (lean scope: one warning, 30 days before): tells the organizer when the
 * event's photos and guests will be deleted and links to the originals download
 * (UC-85). sr/en/ru by the organizer's profile locale.
 */
type Copy = {
  subject: (date: string) => string;
  intro: (names: string) => string;
  body: (months: number, date: string) => string;
  button: string;
  after: string;
};

const COPY: Record<Language, Copy> = {
  sr: {
    subject: (date) => `Fotografije sa vašeg događaja se brišu ${date}`,
    intro: (names) => `Zdravo, ${names},`,
    body: (months, date) =>
      `fotografije, gosti i poruke čuvaju se ${months} mes. posle događaja. Svi ovi podaci biće automatski obrisani ${date}. Preuzmite originale pre toga:`,
    button: 'Preuzmi fotografije',
    after: 'Nalog i pozivnica ostaju; posle brisanja gosti vide da je događaj arhiviran.',
  },
  en: {
    subject: (date) => `Photos from your event will be deleted on ${date}`,
    intro: (names) => `Hello, ${names},`,
    body: (months, date) =>
      `photos, guests and messages are kept for ${months} months after the event. All of this data will be deleted automatically on ${date}. Download the originals before then:`,
    button: 'Download photos',
    after: 'Your account and invitation stay; after the deletion guests see that the event has been archived.',
  },
  ru: {
    subject: (date) => `Фото с вашего события будут удалены ${date}`,
    intro: (names) => `Здравствуйте, ${names},`,
    body: (months, date) =>
      `фото, гости и сообщения хранятся ${months} мес. после события. Все эти данные будут автоматически удалены ${date}. Скачайте оригиналы до этой даты:`,
    button: 'Скачать фото',
    after: 'Аккаунт и приглашение останутся; после удаления гости увидят, что событие архивировано.',
  },
};

export type PurgeWarningInput = {
  locale: Language;
  names: string;
  retentionMonths: number;
  /** Already formatted deletion date in the organizer's language. */
  date: string;
  /** The Photos page, where "Download all" lives. */
  link: string;
};

export const renderPurgeWarning = async (input: PurgeWarningInput) => {
  const copy = COPY[input.locale] ?? COPY.sr;
  const element = h(
    Html,
    { lang: input.locale },
    h(Head, null),
    h(Preview, null, copy.subject(input.date)),
    h(
      Body,
      {
        style: {
          backgroundColor: '#F6F3EE',
          fontFamily: 'Helvetica, Arial, sans-serif',
          color: '#1E2A24',
          padding: '24px 0',
        },
      },
      h(
        Container,
        {
          style: {
            maxWidth: 520,
            backgroundColor: '#FFFFFF',
            border: '1px solid #E4DED3',
            borderRadius: 16,
            padding: '28px',
          },
        },
        h(
          Text,
          { style: { fontSize: 13, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#8A6D2B', margin: 0 } },
          'Uspomena',
        ),
        h(Text, { style: { fontSize: 16, margin: '16px 0 4px' } }, copy.intro(input.names)),
        h(
          Text,
          { style: { fontSize: 16, lineHeight: '1.5', margin: '0 0 20px' } },
          copy.body(input.retentionMonths, input.date),
        ),
        h(
          Section,
          { style: { margin: '0 0 20px' } },
          h(
            Button,
            {
              href: input.link,
              style: {
                backgroundColor: '#2D4A3E',
                color: '#F6F3EE',
                borderRadius: 999,
                padding: '14px 26px',
                fontSize: 16,
                textDecoration: 'none',
              },
            },
            copy.button,
          ),
        ),
        h(Text, { style: { fontSize: 13, color: '#6B6F68', wordBreak: 'break-all', margin: '0 0 16px' } }, input.link),
        h(Text, { style: { fontSize: 12, color: '#6B6F68', margin: 0 } }, copy.after),
      ),
    ),
  );
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  return { subject: copy.subject(input.date), html, text };
};
