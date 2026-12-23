import { english } from './bidi';

/** What a partner is called until they tell us their name. The pretend partner never does. */
export const PARTNER = 'Partner';
/** Whoever is playing the demo. */
export const YOU = 'You';

const nameless = (name?: string | null) => !name || name === PARTNER;

/** Inside a sentence: "6 more to pass your partner". */
export const theirName = (name?: string | null) => (nameless(name) ? 'your partner' : String(name));
/** At the start of a sentence: "Your partner fed Mishmish". */
export const TheirName = (name?: string | null) => (nameless(name) ? 'Your partner' : String(name));
/** On a small tag: "Partner 17". */
export const tagName = (name?: string | null) => english(name || PARTNER);
/** The letter on somebody's button, or null when there is no name to take it from. */
export const initialOf = (name?: string | null) => (nameless(name) || name === YOU ? null : (Array.from(String(name))[0] ?? '?').toUpperCase());
