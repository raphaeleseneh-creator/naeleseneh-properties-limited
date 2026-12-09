// Which delivery providers Rent Management can use, read from the deployment's
// environment variables. Credentials are never stored in the database, never
// sent to the browser and never committed: this is the only place they are read.
//
// Each reader returns null when anything needed is missing, so callers can show
// "not configured" and record that nothing was sent.

export type EmailConfig = { apiKey: string; from: string };
export type WhatsappConfig = { token: string; phoneId: string; version: string };
export type SheetsConfig = { account: string; privateKey: string };

const clean = (value: string | undefined) => value?.trim() || undefined;

/**
 * Rent email uses its own Resend variables when they are set, otherwise the
 * deployment's existing sign-in email sender. Resend's shared test address
 * (@resend.dev) can only deliver to the account owner, so it does not count.
 */
export function emailConfig(): EmailConfig | null {
  const apiKey = clean(process.env.RENT_RESEND_API_KEY) ?? clean(process.env.RESEND_API_KEY);
  const sender = clean(process.env.RENT_SENDER_EMAIL) ?? clean(process.env.SENDER_EMAIL);
  if (!apiKey?.startsWith('re_') || !sender || /@resend\.dev>?$/i.test(sender)) return null;
  const from = sender.includes('<') ? sender : `${clean(process.env.SENDER_NAME) ?? 'Naeleseneh Properties'} <${sender}>`;
  return { apiKey, from };
}

export function whatsappConfig(): WhatsappConfig | null {
  const token = clean(process.env.RENT_WHATSAPP_TOKEN);
  const phoneId = clean(process.env.RENT_WHATSAPP_PHONE_ID);
  const version = clean(process.env.RENT_WHATSAPP_API_VERSION);
  if (!token || !phoneId || !/^\d+$/.test(phoneId) || !version || !/^v\d+\.\d+$/.test(version)) return null;
  return { token, phoneId, version };
}

export function sheetsConfig(): SheetsConfig | null {
  const account = clean(process.env.RENT_GOOGLE_SERVICE_ACCOUNT_EMAIL);
  const privateKey = clean(process.env.RENT_GOOGLE_PRIVATE_KEY)?.replace(/\\n/g, '\n');
  return account && privateKey ? { account, privateKey } : null;
}

const isSet = (...names: string[]) => names.some((name) => clean(process.env[name]));

/**
 * What the staff screen shows: whether each provider is ready and what is still
 * missing. Variable names only, never values.
 */
export function integrationStatus() {
  const email = emailConfig();
  const whatsapp = whatsappConfig();
  const sheets = sheetsConfig();
  const emailMissing = [
    ...(isSet('RENT_RESEND_API_KEY', 'RESEND_API_KEY') ? [] : ['RENT_RESEND_API_KEY']),
    ...(isSet('RENT_SENDER_EMAIL', 'SENDER_EMAIL') ? [] : ['RENT_SENDER_EMAIL']),
  ];
  const whatsappMissing = ['RENT_WHATSAPP_TOKEN', 'RENT_WHATSAPP_PHONE_ID', 'RENT_WHATSAPP_API_VERSION'].filter((name) => !isSet(name));
  const sheetsMissing = ['RENT_GOOGLE_SERVICE_ACCOUNT_EMAIL', 'RENT_GOOGLE_PRIVATE_KEY'].filter((name) => !isSet(name));
  return {
    email: {
      configured: Boolean(email),
      missing: email ? [] : emailMissing,
      problem: email || emailMissing.length ? undefined : 'The Resend key must start with re_, and the sender must be a verified company address (not an @resend.dev test address).',
    },
    whatsapp: {
      configured: Boolean(whatsapp),
      missing: whatsapp ? [] : whatsappMissing,
      problem: whatsapp || whatsappMissing.length ? undefined : 'The phone number ID must be digits only and the API version must look like v23.0.',
    },
    sheets: {
      configured: Boolean(sheets),
      missing: sheets ? [] : sheetsMissing,
      problem: undefined as string | undefined,
    },
  };
}
