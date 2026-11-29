import type { Language } from '@uspomena/shared';

/**
 * DRAFT – pending legal review (UC-87, SPEC D: Q3 is a public-launch gate).
 * Written from the SPEC template; the controller's identity and contact are
 * placeholders the owner fills in. Do not present this text as reviewed.
 * Versions are recorded at signup (`LEGAL_VERSIONS` in lib/auth/actions.ts).
 */
export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalDocument = { title: string; updated: string; sections: LegalSection[] };

const CONTROLLER = {
  sr: '[Rukovalac: ime i prezime ili naziv firme, adresa, matični broj/PIB – popunjava vlasnik]',
  en: '[Controller: full name or company name, address, registration/tax number – to be filled in by the owner]',
  ru: '[Оператор: имя или название компании, адрес, регистрационный/налоговый номер – заполняет владелец]',
};
const CONTACT = {
  sr: '[kontakt email za privatnost – popunjava vlasnik]',
  en: '[privacy contact email – to be filled in by the owner]',
  ru: '[контактный email по вопросам данных – заполняет владелец]',
};

export const PRIVACY: Record<Language, LegalDocument> = {
  sr: {
    title: 'Politika privatnosti',
    updated: 'Verzija 2026-11-22 (nacrt)',
    sections: [
      {
        heading: 'Ko obrađuje podatke',
        paragraphs: [`Rukovalac podacima je ${CONTROLLER.sr}. Za sva pitanja o podacima pišite na ${CONTACT.sr}.`],
      },
      {
        heading: 'Koje podatke obrađujemo',
        paragraphs: [
          'Organizatori (mladenci, slavljenici): email, lozinka (čuva je Supabase Auth u šifrovanom obliku), ime, broj telefona, jezik, podaci o događaju i pozivnici.',
          'Gosti: ime i pratioci koje upiše organizator, broj telefona i email ako ih organizator ili gost unese, odgovor na pozivnicu, email za obaveštenje o slikama, poslate fotografije i poruke uz njih, ime pošiljaoca.',
          'Tehnički podaci: IP adresa se ne čuva u izvornom obliku – za zaštitu od zloupotrebe koristimo jednosmerno šifrovan (heš) ključ koji se briše najkasnije posle jednog dana. Iz fotografija se brišu EXIF i GPS podaci u verzijama koje se prikazuju.',
        ],
      },
      {
        heading: 'Zašto',
        paragraphs: [
          'Da organizator napravi pozivnicu, prati odgovore gostiju i prikupi fotografije sa događaja; da gosti potvrde dolazak, pošalju i pogledaju slike i dobiju obaveštenje kad su slike spremne. Osnov je ugovor sa organizatorom (korišćenje usluge) i legitimni interes da usluga radi bezbedno.',
        ],
      },
      {
        heading: 'Koliko dugo',
        paragraphs: [
          'Fotografije, gosti, odgovori i poruke automatski se brišu posle roka čuvanja: podrazumevano 3 meseca od datuma događaja (rok može biti drugačiji ako je tako dogovoreno sa organizatorom). Organizator 30 dana ranije dobija email i može da preuzme originale. Nalog i pozivnica ostaju dok organizator ne obriše nalog.',
          'Organizator u svakom trenutku može da obriše nalog u Podešavanjima; tada se odmah brišu svi podaci i fotografije.',
        ],
      },
      {
        heading: 'Ko još ima pristup',
        paragraphs: [
          'Obrađivači koje koristimo: Supabase (baza podataka, prijava, skladište fotografija), Vercel (hosting aplikacije), Resend (slanje emailova). Podatke ne prodajemo i ne delimo u marketinške svrhe.',
        ],
      },
      {
        heading: 'Analitika i kolačići',
        paragraphs: [
          'Koristimo Vercel Web Analytics — anonimnu, bez-kolačiće analitiku posete (zbirni pregled poseta i pregleda stranica), bez kolačića za praćenje i bez profila posetioca. Koristimo samo neophodne kolačiće: prijavu (sesija) i izabrani jezik.',
        ],
      },
      {
        heading: 'Vaša prava',
        paragraphs: [
          'Imate pravo na pristup, ispravku i brisanje podataka, na ograničenje obrade, prenosivost i prigovor, u skladu sa Zakonom o zaštiti podataka o ličnosti (ZZPL) i GDPR-om. Gost koji želi da se njegova fotografija ili podatak ukloni može se obratiti organizatoru ili nama na gornji kontakt. Imate pravo i na pritužbu Povereniku za informacije od javnog značaja i zaštitu podataka o ličnosti.',
        ],
      },
    ],
  },
  en: {
    title: 'Privacy policy',
    updated: 'Version 2026-11-22 (draft)',
    sections: [
      {
        heading: 'Who processes the data',
        paragraphs: [`The controller is ${CONTROLLER.en}. For any question about your data, write to ${CONTACT.en}.`],
      },
      {
        heading: 'What we process',
        paragraphs: [
          'Organizers (couples, people celebrating): email, password (stored encrypted by Supabase Auth), name, phone number, language, event and invitation details.',
          'Guests: the name and companions entered by the organizer, phone and email if the organizer or the guest enters them, the RSVP answer, the email for the photo notification, uploaded photos with their messages and the sender name.',
          'Technical data: IP addresses are not stored as such – abuse protection uses a one-way hashed key that is deleted within one day. EXIF and GPS data are removed from the photo versions that are shown.',
        ],
      },
      {
        heading: 'Why',
        paragraphs: [
          'So the organizer can create the invitation, follow the guests’ answers and collect photos from the event, and so guests can RSVP, send and view photos and be notified when they are ready. The legal basis is the contract with the organizer (use of the service) and our legitimate interest in running the service securely.',
        ],
      },
      {
        heading: 'How long',
        paragraphs: [
          'Photos, guests, answers and messages are deleted automatically after the retention period: by default 3 months after the event date (it can differ if agreed with the organizer). The organizer receives an email 30 days before and can download the originals. The account and the invitation stay until the organizer deletes the account.',
          'The organizer can delete the account in Settings at any time; all data and photos are then deleted immediately.',
        ],
      },
      {
        heading: 'Who else has access',
        paragraphs: [
          'Processors we use: Supabase (database, sign-in, photo storage), Vercel (application hosting), Resend (sending emails). We do not sell data or share it for marketing.',
        ],
      },
      {
        heading: 'Analytics and cookies',
        paragraphs: [
          'We use Vercel Web Analytics — anonymous, cookieless visit analytics (aggregated visits and page views), with no tracking cookies and no visitor profiles. We use only necessary cookies: sign-in (session) and the chosen language.',
        ],
      },
      {
        heading: 'Your rights',
        paragraphs: [
          'You have the right to access, rectify and erase your data, to restrict processing, to data portability and to object, under the Serbian Personal Data Protection Act (ZZPL) and the GDPR. A guest who wants a photo or detail removed can contact the organizer or us at the contact above. You may also complain to the Commissioner for Information of Public Importance and Personal Data Protection.',
        ],
      },
    ],
  },
  ru: {
    title: 'Политика конфиденциальности',
    updated: 'Версия 2026-11-22 (черновик)',
    sections: [
      {
        heading: 'Кто обрабатывает данные',
        paragraphs: [`Оператор данных – ${CONTROLLER.ru}. По любым вопросам о данных пишите на ${CONTACT.ru}.`],
      },
      {
        heading: 'Какие данные мы обрабатываем',
        paragraphs: [
          'Организаторы (пары, именинники): email, пароль (хранится в зашифрованном виде в Supabase Auth), имя, номер телефона, язык, данные о событии и приглашении.',
          'Гости: имя и спутники, указанные организатором, телефон и email, если их ввёл организатор или гость, ответ на приглашение, email для уведомления о фото, отправленные фото с сообщениями и имя отправителя.',
          'Технические данные: IP-адреса не хранятся в исходном виде – для защиты от злоупотреблений используется необратимо хешированный ключ, который удаляется не позднее чем через сутки. Из показываемых версий фото удаляются данные EXIF и GPS.',
        ],
      },
      {
        heading: 'Зачем',
        paragraphs: [
          'Чтобы организатор мог создать приглашение, видеть ответы гостей и собрать фото с события, а гости – подтвердить участие, отправить и посмотреть фото и получить уведомление, когда они готовы. Основание – договор с организатором (использование сервиса) и законный интерес в безопасной работе сервиса.',
        ],
      },
      {
        heading: 'Как долго',
        paragraphs: [
          'Фото, гости, ответы и сообщения автоматически удаляются после срока хранения: по умолчанию через 3 месяца после даты события (срок может отличаться по договорённости с организатором). За 30 дней организатор получает письмо и может скачать оригиналы. Аккаунт и приглашение сохраняются, пока организатор не удалит аккаунт.',
          'Организатор может в любой момент удалить аккаунт в Настройках; тогда все данные и фото удаляются сразу.',
        ],
      },
      {
        heading: 'У кого ещё есть доступ',
        paragraphs: [
          'Обработчики: Supabase (база данных, вход, хранение фото), Vercel (хостинг приложения), Resend (отправка писем). Мы не продаём данные и не передаём их для маркетинга.',
        ],
      },
      {
        heading: 'Аналитика и cookies',
        paragraphs: [
          'Мы используем Vercel Web Analytics — анонимную аналитику посещений без cookies (агрегированные визиты и просмотры страниц), без отслеживающих cookies и профилей посетителей. Используются только необходимые cookies: вход (сессия) и выбранный язык.',
        ],
      },
      {
        heading: 'Ваши права',
        paragraphs: [
          'Вы имеете право на доступ, исправление и удаление данных, ограничение обработки, переносимость и возражение в соответствии с Законом Сербии о защите персональных данных (ZZPL) и GDPR. Гость, который хочет удалить своё фото или данные, может обратиться к организатору или к нам по контакту выше. Вы также можете подать жалобу Уполномоченному по информации общественного значения и защите персональных данных.',
        ],
      },
    ],
  },
};

export const TERMS: Record<Language, LegalDocument> = {
  sr: {
    title: 'Uslovi korišćenja',
    updated: 'Verzija 2026-11-22 (nacrt)',
    sections: [
      {
        heading: 'Usluga',
        paragraphs: [
          `Uspomena (${CONTROLLER.sr}) omogućava digitalne pozivnice, potvrdu dolaska i zajednički album fotografija za venčanja i proslave. Usluga je besplatna u ovoj verziji.`,
        ],
      },
      {
        heading: 'Nalog organizatora',
        paragraphs: [
          'Organizator je odgovoran za tačnost podataka o gostima koje unosi i za to da ima osnov da ih unese. Lozinku čuva u tajnosti. Jedan nalog ima jedan događaj.',
        ],
      },
      {
        heading: 'Fotografije i poruke',
        paragraphs: [
          'Slanjem fotografije potvrđujete da imate pravo da je podelite i da osobe na njoj nemaju ništa protiv. Fotografije vide organizator i, kada on otvori galeriju, gosti sa linkom. Zabranjeno je slanje nezakonitog, uvredljivog ili tuđeg sadržaja bez dozvole; organizator i mi možemo takav sadržaj ukloniti.',
          'Slanjem dajete organizatoru pravo da fotografije prikazuje gostima i preuzme ih za lične potrebe. Mi ih koristimo samo za pružanje usluge.',
        ],
      },
      {
        heading: 'Ograničenja',
        paragraphs: [
          'Prostor za fotografije po događaju je ograničen (podrazumevano 50 MB u ovoj fazi). Pojedinačna slika može imati najviše 30 MB.',
        ],
      },
      {
        heading: 'Čuvanje i brisanje',
        paragraphs: [
          'Podaci i fotografije se automatski brišu po isteku roka čuvanja opisanog u Politici privatnosti. Preuzmite originale na vreme – posle brisanja ne mogu se vratiti.',
        ],
      },
      {
        heading: 'Odgovornost',
        paragraphs: [
          'Usluga se pruža „kakva jeste”. Trudimo se da radi pouzdano, ali ne garantujemo neprekidan rad. Ne odgovaramo za sadržaj koji su poslali korisnici.',
        ],
      },
      {
        heading: 'Izmene i kontakt',
        paragraphs: [`O bitnim izmenama uslova obaveštavamo organizatore emailom. Kontakt: ${CONTACT.sr}.`],
      },
    ],
  },
  en: {
    title: 'Terms of use',
    updated: 'Version 2026-11-22 (draft)',
    sections: [
      {
        heading: 'The service',
        paragraphs: [
          `Uspomena (${CONTROLLER.en}) provides digital invitations, RSVPs and a shared photo album for weddings and celebrations. The service is free in this version.`,
        ],
      },
      {
        heading: 'Organizer account',
        paragraphs: [
          'The organizer is responsible for the accuracy of the guest details they enter and for having a basis to enter them, and keeps the password secret. One account has one event.',
        ],
      },
      {
        heading: 'Photos and messages',
        paragraphs: [
          'By sending a photo you confirm that you may share it and that the people in it do not object. Photos are seen by the organizer and, once the organizer opens the gallery, by guests with the link. Illegal, offensive or other people’s content without permission is not allowed; the organizer and we may remove it.',
          'By sending, you allow the organizer to show the photos to guests and download them for personal use. We use them only to provide the service.',
        ],
      },
      {
        heading: 'Limits',
        paragraphs: [
          'Photo storage per event is limited (50 MB by default at this stage). A single photo may be at most 30 MB.',
        ],
      },
      {
        heading: 'Retention and deletion',
        paragraphs: [
          'Data and photos are deleted automatically after the retention period described in the Privacy policy. Download the originals in time – they cannot be restored after deletion.',
        ],
      },
      {
        heading: 'Liability',
        paragraphs: [
          'The service is provided “as is”. We aim for it to be reliable but do not guarantee uninterrupted operation. We are not responsible for content uploaded by users.',
        ],
      },
      {
        heading: 'Changes and contact',
        paragraphs: [`We notify organizers of material changes by email. Contact: ${CONTACT.en}.`],
      },
    ],
  },
  ru: {
    title: 'Условия использования',
    updated: 'Версия 2026-11-22 (черновик)',
    sections: [
      {
        heading: 'Сервис',
        paragraphs: [
          `Uspomena (${CONTROLLER.ru}) предоставляет цифровые приглашения, подтверждение участия и общий фотоальбом для свадеб и праздников. В этой версии сервис бесплатный.`,
        ],
      },
      {
        heading: 'Аккаунт организатора',
        paragraphs: [
          'Организатор отвечает за точность данных гостей, которые вводит, и за наличие оснований их вводить, а также хранит пароль в тайне. Один аккаунт – одно событие.',
        ],
      },
      {
        heading: 'Фото и сообщения',
        paragraphs: [
          'Отправляя фото, вы подтверждаете, что вправе им делиться и что люди на нём не возражают. Фото видит организатор и, когда он откроет галерею, гости со ссылкой. Запрещено отправлять незаконный, оскорбительный или чужой контент без разрешения; организатор и мы можем его удалить.',
          'Отправляя фото, вы разрешаете организатору показывать их гостям и скачивать для личных целей. Мы используем их только для работы сервиса.',
        ],
      },
      {
        heading: 'Ограничения',
        paragraphs: [
          'Место для фото на одно событие ограничено (по умолчанию 50 МБ на этом этапе). Одно фото – не более 30 МБ.',
        ],
      },
      {
        heading: 'Хранение и удаление',
        paragraphs: [
          'Данные и фото автоматически удаляются по истечении срока хранения, описанного в Политике конфиденциальности. Скачайте оригиналы вовремя – после удаления их нельзя восстановить.',
        ],
      },
      {
        heading: 'Ответственность',
        paragraphs: [
          'Сервис предоставляется «как есть». Мы стремимся к надёжной работе, но не гарантируем её непрерывность. Мы не отвечаем за контент, загруженный пользователями.',
        ],
      },
      {
        heading: 'Изменения и контакт',
        paragraphs: [`О существенных изменениях мы сообщаем организаторам по email. Контакт: ${CONTACT.ru}.`],
      },
    ],
  },
};
