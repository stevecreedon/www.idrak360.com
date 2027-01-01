// The text under the homepage's main heading, read from its content file, so that
// editing it there does not need a change to any test. The title, the heading, the
// statement and the photo's description are not read from there: the homepage's
// specification fixes them, so the tests hold their exact wording.
import { readFileSync } from 'node:fs';
import { decodeHTMLStrict } from 'entities';
import { Marked } from 'marked';
import { parse } from 'yaml';

const [, frontMatter] = readFileSync(new URL('../content/_index.md', import.meta.url), 'utf8').split(/^---$/m);
export const { content } = parse(frontMatter).sections.find((section) => section.block === 'story');

/**
 * Only the letters and digits. Spaces and punctuation are left out because Hugo
 * changes them: it turns ' into ’, and Markdown marks into elements.
 */
export const lettersOf = (text) => decodeHTMLStrict(text ?? '').replace(/[^\p{L}\p{M}\p{N}]/gu, '');

// Hugo leaves HTML and, in this text, pictures' descriptions out of what is read.
const markdown = new Marked({ renderer: { html: () => '', image: () => '' } });

/** The same for Markdown, as it reads on the page. */
export const lettersOfMarkdown = (text) => lettersOf(markdown.parse(text).replace(/<[^>]+>/g, ' '));

/** How many paragraphs, list items, subheadings, quotes and dividers there are. */
export const blocksIn = (html) => (html.match(/<(p|li|h[2-6]|blockquote|hr)\b/g) ?? []).length;

/** The two sentences under the main heading. The page shows them as they are, without Markdown. */
export const { lead: LEAD, turn: TURN } = content;

/** Everything under the main heading, in order. */
export const STORY = lettersOf(LEAD) + lettersOf(TURN) + lettersOfMarkdown(content.text);

/** The same count for the story, where the two sentences are a paragraph each. */
export const STORY_BLOCKS = 2 + blocksIn(markdown.parse(content.text));
