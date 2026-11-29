import type { Locale } from '../../db/schema/locales';

export const OTP_EMAIL_KINDS = [
  'verify-email',
  'reset-password',
  'delete-account',
] as const;
export type OtpEmailKind = (typeof OTP_EMAIL_KINDS)[number];

export type OtpEmailInput = {
  kind: OtpEmailKind;
  locale: Locale;
  code: string;
  expiresInMinutes: number;
};

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
};

type Copy = {
  subject: (code: string) => string;
  heading: string;
  intro: string;
  validity: (minutes: number) => string;
  ignore: string;
};

const COPY: Record<Locale, Record<OtpEmailKind, Copy>> = {
  uk: {
    'verify-email': {
      subject: (code) => `${code} — код підтвердження пошти onemore`,
      heading: 'Підтвердіть пошту',
      intro: 'Введіть цей код у застосунку onemore, щоб завершити реєстрацію:',
      validity: (minutes) => `Код діє ${minutes} ${ukMinutes(minutes)}.`,
      ignore:
        'Якщо Ви не реєструвалися в onemore, просто проігноруйте цей лист.',
    },
    'reset-password': {
      subject: (code) => `${code} — код для скидання пароля onemore`,
      heading: 'Скидання пароля',
      intro: 'Введіть цей код у застосунку onemore, щоб задати новий пароль:',
      validity: (minutes) => `Код діє ${minutes} ${ukMinutes(minutes)}.`,
      ignore:
        'Якщо Ви не просили скинути пароль, проігноруйте цей лист: пароль не зміниться.',
    },
    'delete-account': {
      subject: (code) => `${code} — код для видалення акаунту onemore`,
      heading: 'Видалення акаунту',
      intro:
        'Введіть цей код у застосунку onemore, щоб назавжди видалити акаунт і всі Ваші дані:',
      validity: (minutes) => `Код діє ${minutes} ${ukMinutes(minutes)}.`,
      ignore:
        'Якщо Ви не просили видалити акаунт, проігноруйте цей лист і змініть пароль: без цього коду акаунт не буде видалено.',
    },
  },
  en: {
    'verify-email': {
      subject: (code) => `${code} is your onemore email confirmation code`,
      heading: 'Confirm your email',
      intro: 'Enter this code in the onemore app to finish signing up:',
      validity: (minutes) =>
        `The code is valid for ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
      ignore: 'If you did not sign up for onemore, just ignore this email.',
    },
    'reset-password': {
      subject: (code) => `${code} is your onemore password reset code`,
      heading: 'Reset your password',
      intro: 'Enter this code in the onemore app to set a new password:',
      validity: (minutes) =>
        `The code is valid for ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
      ignore:
        'If you did not ask to reset your password, ignore this email: your password stays the same.',
    },
    'delete-account': {
      subject: (code) => `${code} is your onemore account deletion code`,
      heading: 'Delete your account',
      intro:
        'Enter this code in the onemore app to permanently delete your account and all your data:',
      validity: (minutes) =>
        `The code is valid for ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
      ignore:
        'If you did not ask to delete your account, ignore this email and change your password: the account cannot be deleted without this code.',
    },
  },
};

function ukMinutes(count: number): string {
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) {
    return 'хвилин';
  }
  if (last === 1) {
    return 'хвилина';
  }
  if (last >= 2 && last <= 4) {
    return 'хвилини';
  }
  return 'хвилин';
}

export function renderOtpEmail(input: OtpEmailInput): RenderedEmail {
  const copy = COPY[input.locale][input.kind];
  const validity = copy.validity(input.expiresInMinutes);
  const spacedCode = input.code.split('').join(' ');

  const text = [
    copy.heading,
    '',
    copy.intro,
    '',
    input.code,
    '',
    validity,
    copy.ignore,
  ].join('\n');

  const html = `<!doctype html>
<html lang="${input.locale}">
  <body style="margin:0;padding:0;background:#f4f4f5;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:420px;background:#ffffff;border-radius:16px;padding:32px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
            <tr>
              <td style="font-size:20px;font-weight:700;padding-bottom:8px;">${copy.heading}</td>
            </tr>
            <tr>
              <td style="font-size:15px;line-height:22px;color:#52525b;padding-bottom:20px;">${copy.intro}</td>
            </tr>
            <tr>
              <td align="center" style="background:#f4f4f5;border-radius:12px;padding:18px 8px;font-size:32px;font-weight:700;letter-spacing:4px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;">${spacedCode}</td>
            </tr>
            <tr>
              <td style="font-size:14px;line-height:20px;color:#52525b;padding-top:20px;">${validity}</td>
            </tr>
            <tr>
              <td style="font-size:13px;line-height:19px;color:#a1a1aa;padding-top:12px;">${copy.ignore}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject: copy.subject(input.code), html, text };
}
