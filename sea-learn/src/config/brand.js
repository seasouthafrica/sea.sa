// Single source of truth for everything that identifies the operator of this
// platform. Defaults are the SEA Learn values, so a build with no VITE_BRAND_*
// variables set is identical to the original SEA build.
//
// A white-label deployment overrides values with environment variables (see
// .env.example). This module is also imported by vite.config.js and
// tailwind.config.js (plain Node), so createBrand() takes the env as an
// argument and must not touch `window` or browser-only APIs.

const DEFAULTS = {
  // Identity
  BRAND_NAME: 'SEA Learn',
  BRAND_SHORT_NAME: 'SEA',
  BRAND_ORG_NAME: 'Social Enterprise Academy',
  BRAND_ORG_NAME_AFRICA: 'Social Enterprise Academy Africa',
  BRAND_ORG_NAME_COUNTRY: 'Social Enterprise Academy South Africa',
  BRAND_PARTNER_NAME: 'Africa Forward',
  BRAND_ADMIN_TEAM_NAME: 'SEA team',
  BRAND_SUPPORT_EMAIL: '',
  BRAND_DOMAIN: 'sea-learn.vercel.app',

  // Logo files live in /public
  BRAND_LOGO_PATH: '/images/sea-logo.png',
  BRAND_LOGO_ALT: 'Social Enterprise Academy — One becomes many',

  // Colour tokens (Tailwind: sea-teal / sea-magenta)
  BRAND_COLOR_PRIMARY: '#2CBCB4',
  BRAND_COLOR_ACCENT: '#C2185B',

  // Certificates
  BRAND_CERT_PROGRAMME_NAME: 'Uplift Digital Accelerator Course',
  BRAND_CERT_POWERED_BY: 'Powered by Africa Forward, One Family Foundation & Mastercard Foundation',
  BRAND_CERT_FILE_PREFIX: 'SEA-Certificate',
  BRAND_CERT_SIGNATORY_1: 'SEA Director',
  BRAND_CERT_SIGNATORY_2: 'AF Representative',
  BRAND_CERT_SIGNATORY_2_ORG: 'Africa Forward',

  // Comma-separated list of staff emails allowed to use the admin login.
  // Role is still granted in the database; this only gates the client check.
  ADMIN_EMAILS: 'lungi09@gmail.com,seasa@gmail.com,ntoyantosabele@gmail.com,sabele@socialenterprise.academy',
};

export function createBrand(env = {}) {
  const read = (key) => {
    const value = env[`VITE_${key}`];
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : DEFAULTS[key];
  };

  const name = read('BRAND_NAME');
  const orgName = read('BRAND_ORG_NAME');
  const partnerName = read('BRAND_PARTNER_NAME');

  return {
    name,
    shortName: read('BRAND_SHORT_NAME'),
    orgName,
    orgNameAfrica: read('BRAND_ORG_NAME_AFRICA'),
    orgNameCountry: read('BRAND_ORG_NAME_COUNTRY'),
    partnerName,
    byline: `By ${orgName} and ${partnerName}`,
    adminTeamName: read('BRAND_ADMIN_TEAM_NAME'),
    supportEmail: read('BRAND_SUPPORT_EMAIL'),
    domain: read('BRAND_DOMAIN'),
    logo: { path: read('BRAND_LOGO_PATH'), alt: read('BRAND_LOGO_ALT') },
    colors: {
      primary: read('BRAND_COLOR_PRIMARY'),
      accent: read('BRAND_COLOR_ACCENT'),
    },
    certificate: {
      programmeName: read('BRAND_CERT_PROGRAMME_NAME'),
      poweredBy: read('BRAND_CERT_POWERED_BY'),
      filePrefix: read('BRAND_CERT_FILE_PREFIX'),
      signatory1: read('BRAND_CERT_SIGNATORY_1'),
      signatory2: read('BRAND_CERT_SIGNATORY_2'),
      signatory2Org: read('BRAND_CERT_SIGNATORY_2_ORG'),
    },
    adminEmails: read('ADMIN_EMAILS')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  };
}

export const brand = createBrand(import.meta.env ?? {});
