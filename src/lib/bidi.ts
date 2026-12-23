// Hebrew, Arabic and the like, when they come before the first Latin letter
const STARTS_RTL = /^[^A-Za-z\u00C0-\u024F]*[\u0590-\u08FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;

/** Keeps an English sentence in English order, even when it begins with a name written in Arabic or Hebrew. */
export const english = (text: string) => (STARTS_RTL.test(text) ? `\u200E${text}` : text);
