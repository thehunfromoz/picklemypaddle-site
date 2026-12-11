/**
 * A paragraph of the privacy policy or terms: plain text, or text followed by the GST sentence
 * (components/GstNote.astro, SCRUM-87), which is never typed into the legal text itself.
 */
export type LegalParagraph = string | { readonly text: string; readonly gstNote: true };

/** The paragraph's own words (the GST sentence excluded), for tests and checks. */
export const paragraphText = (p: LegalParagraph): string => (typeof p === 'string' ? p : p.text);
