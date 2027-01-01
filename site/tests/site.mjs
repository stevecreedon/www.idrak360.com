// Helpers for reading the built site in public/.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const SITE = 'https://www.idrak360.com/';
/** The only outside file a page may load. It loads fonts from fonts.gstatic.com. */
export const isGoogleFonts = (address) => address.startsWith('https://fonts.googleapis.com/css2?');
const root = fileURLToPath(new URL('../public/', import.meta.url));

export const files = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => `${entry.parentPath}/${entry.name}`.slice(root.length).replace(/^\//, ''))
  .sort();

export const read = (name) => readFileSync(`${root}/${name}`, 'utf8');

/** The text a visitor sees, without running JavaScript. */
export const visibleText = (html) =>
  html
    .replace(/<!--.*?-->/gs, '')
    .replace(/<(script|style|svg|head)\b.*?<\/\1>/gs, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The text of every element with this tag. */
export const textOf = (html, tag) =>
  [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>(.*?)</${tag}>`, 'gs'))].map((m) => visibleText(m[1]));

/** The addresses of every file a page loads: scripts, styles, images, icons. */
export const loadedFiles = (html) =>
  [...html.matchAll(/<(script|img|iframe|source|video|audio|link)\b([^>]*)>/g)].flatMap(([, tag, attributes]) => {
    if (tag === 'link' && !/\brel="?(stylesheet|icon|apple-touch-icon|preload|modulepreload|manifest)/.test(attributes)) return [];
    const address = attributes.match(/\b(?:src|href)=(?:"([^"]*)"|'([^']*)'|([^\s>]+))/);
    return address ? [address[1] ?? address[2] ?? address[3]] : [];
  });
