import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import postcss from 'postcss';
import { THEME_VARIABLES } from './shared.js';

const VIEWPORT_HEIGHT = /(?<![\w.#-])[+-]?(?:\d+\.?\d*|\.\d+)(?:[sld]?v(?:h|b|max))\b/i;
const NAMED_COLORS = 'white|black|red|green|blue|navy|teal|orange|yellow|purple|pink|brown|gold|cyan|magenta|lime|indigo|violet|crimson|tomato|coral|salmon|maroon|olive|silver|gr[ae]y|(?:dark|light|medium|deep|royal|steel|slate|dodger|sky|forest|sea|hot|alice|ghost|antique|floral|midnight|cornflower)(?:slate|sky|sea|steel|forest)?(?:gr[ae]y|blue|green|red|pink|orange|yellow|cyan|white|violet|coral|salmon)|white ?smoke|snow|ivory|beige|lavender';
const COLOR = new RegExp(`#[0-9a-f]{3,8}\\b|\\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\\((?!\\s*from\\s+var\\()[^)]*\\)?|(?<![\\w-])(?:${NAMED_COLORS})(?![\\w-])`, 'i');
// Shadows and masks need plain black or white to work in both appearances.
const COLOR_PROPERTY = /^(?!mask|box-shadow|text-shadow|filter|backdrop-filter)(?:--|.*color|background|border|outline|fill|stroke|column-rule|text-decoration|text-emphasis)/i;
const FONT_FAMILY = /^(?:var\(--[\w-]+\)|inherit|initial|unset|revert|system-ui|ui-(?:sans-serif|monospace)|-apple-system|sans-serif|monospace)$/i;
const FONT_KEYWORD = /^(?:[\d./].*|normal|italic|oblique|bold|bolder|lighter|small-caps|(?:(?:ultra|extra|semi)-)?(?:condensed|expanded)|(?:x{1,2}-|xxx-)?(?:small|large)|smaller|larger|medium)$/i;
const COLOR_ATTRIBUTES = new Set(['fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color', 'color', 'bgcolor']);
// A longer script is a library, whose built-in defaults say nothing about how the page looks.
const MAX_CHECKED_SCRIPT = 50_000;

/** Removes the fallback from theme variables: they are always set, so it never shows. */
function withoutFallbacks(value: string): string {
  let result = '';
  let at = 0;
  for (const match of value.matchAll(/var\(\s*(--[\w-]+)\s*,/g)) {
    if (match.index < at || !THEME_VARIABLES.has(match[1]!)) continue;
    let depth = 1;
    let end = match.index + match[0].length;
    while (end < value.length && depth > 0) {
      if (value[end] === '(') depth++;
      else if (value[end] === ')') depth--;
      end++;
    }
    result += `${value.slice(at, match.index)}var(${match[1]})`;
    at = end;
  }
  return result + value.slice(at);
}

function usesOwnFont(property: string, value: string): boolean {
  if (property === 'font-family') return value.split(',').some((family) => !FONT_FAMILY.test(family.trim()));
  if (property.startsWith('--')) return /["'][^"']*["']\s*,|,\s*(?:sans-|ui-)?serif\s*$|,\s*(?:ui-)?monospace\s*$/i.test(value);
  if (property !== 'font') return false;
  let rest = value;
  for (let previous = ''; previous !== rest;) { previous = rest; rest = rest.replace(/[\w-]*\([^()]*\)/g, ' '); }
  return rest.split(/[\s,]+/).some((word) => word !== '' && word !== '/' && !FONT_KEYWORD.test(word) && !FONT_FAMILY.test(word));
}

function checkDeclaration(property: string, authored: string, ownColors: boolean, problem: (text: string) => void): void {
  const value = withoutFallbacks(authored);
  const shown = `${property}: ${authored.length > 60 ? `${authored.slice(0, 60)}...` : authored}`;
  const plain = value.replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/gi, ' ');
  const unquoted = plain.replace(/"[^"]*"|'[^']*'/g, ' ');
  if (VIEWPORT_HEIGHT.test(unquoted)) problem(`\`${shown}\` sizes from the viewport height. The frame follows the content, so use px or let content set the height.`);
  if (ownColors) return;
  if (THEME_VARIABLES.has(property)) { problem(`\`${shown}\` replaces a bb theme variable. Remove it.`); return; }
  if (COLOR_PROPERTY.test(property) && COLOR.test(unquoted)) problem(`\`${shown}\` is a fixed color. Use a theme variable, or color-mix() of theme variables.`);
  if (usesOwnFont(property, plain)) problem(`\`${shown}\` sets its own font. Use var(--font-sans) or var(--font-mono).`);
}

/** Lists what would make a page look or size unlike the thread around it. */
export function pageProblems(html: string, ownColors: boolean): string[] {
  const problems = new Set<string>();
  const add = (text: string) => { problems.add(text); };
  const css = (source: string) => {
    try {
      postcss.parse(source).walkDecls((declaration) => checkDeclaration(declaration.prop.toLowerCase(), declaration.value, ownColors, add));
    } catch (error) {
      add(`The CSS does not parse: ${error instanceof Error ? error.message : 'unknown error'}.`);
    }
  };
  const visit = (node: DefaultTreeAdapterTypes.Node): void => {
    if ('attrs' in node) {
      for (const { name, value } of node.attrs) {
        if (name === 'style') css(`a{${value}}`);
        else if (!ownColors && COLOR_ATTRIBUTES.has(name) && COLOR.test(withoutFallbacks(value).replace(/url\([^)]*\)/g, ' '))) add(`\`${name}="${value}"\` is a fixed color. Use a theme variable, such as \`${name}="var(--chart-1)"\`.`);
        else if (!ownColors && name === 'font-family' && usesOwnFont(name, withoutFallbacks(value))) add(`\`font-family="${value}"\` sets its own font. Use var(--font-sans) or var(--font-mono).`);
      }
      const text = node.childNodes.map((child) => 'value' in child ? child.value : '').join('');
      if (node.tagName === 'style') css(text);
      if (node.tagName === 'script' && !ownColors && text.length <= MAX_CHECKED_SCRIPT) {
        const color = /(?<![&\w/])#(?:[0-9a-f]{8}|[0-9a-f]{6})\b|\b(?:rgba?|hsla?)\(\s*\d[^)]*\)/i.exec(withoutFallbacks(text));
        if (color) add(`The script uses the fixed color \`${color[0]}\`. Use a theme variable, such as \`var(--chart-1)\`. For canvas, read it with getComputedStyle.`);
      }
    }
    if ('content' in node) visit(node.content);
    if ('childNodes' in node) node.childNodes.forEach(visit);
  };
  visit(parse(html));
  return [...problems];
}
