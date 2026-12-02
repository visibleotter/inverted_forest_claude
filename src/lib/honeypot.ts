/**
 * Name of the hidden anti-bot field in the public forms. Deliberately
 * meaningless: names like `website`, `url` or `company` are filled in by
 * browser autofill and password managers, which made real visitors look
 * like bots.
 */
export const HONEYPOT_FIELD = 'if_hp_field';
