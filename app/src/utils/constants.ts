/** Default CORS settings used across the entire application. */
export const DEFAULTCORS = Object.freeze({
  /** Tells browsers to cache preflight requests for Access-Control-Max-Age seconds. */
  maxAge: 600,
  /** Set true to dynamically set Access-Control-Allow-Origin based on Origin. */
  origin: true
});

/**
 * The scripts that load the Single Digital Gateway (SDG) header and footer. Browsers run one only if it matches its
 * integrity hash, and SDG never changes either within v1, so a new pair comes only with a new major.
 * @see {@link https://github.com/bcgov/sdg/tree/main/packages/shared-ui}
 */
export const SDG_LOADERS = Object.freeze({
  prod: {
    src: 'https://sdg-prod.apps.gold.devops.gov.bc.ca/shared-ui/v1/loader.js',
    integrity: 'sha384-7VBLmvp83jGO2OKFoY1TLv4wqAN0tfQX3HSPXBZms3qRtAn+q2E4UUgtS2PWPFUQ'
  },
  test: {
    src: 'https://sdg-test.apps.gold.devops.gov.bc.ca/shared-ui/v1/loader.js',
    integrity: 'sha384-08opmvNCBEJi8ifHY93YkcmOstPoCizF9Ug36TvRKAOimMdeG6lnZJwfWBprKreg'
  }
});

/**
 * Minimally valid UUIDv4 for the system ID.
 * @see https://www.rfc-editor.org/rfc/rfc9562#variant_field
 */
export const SYSTEM_ID = '00000000-0000-4000-8000-000000000000';

// Custom patterns only; prefer zod's built-in formats (z.uuidv4(), z.iso.date(), ...) where one exists.
export const Regex = {
  /**
   * Generic email regex requiring a domain of at least 2 chars.
   * @see {@link https://emailregex.com/}
   */
  EMAIL: /^[a-zA-Z0-9.!#$%&’*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]{2,})+$/,
  PHONE_NUMBER: /^(\+\d{1,2}\s?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}$/
} as const;
