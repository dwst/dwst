/*

  Authors: Toni Ruottu, Finland 2010-2026

  This file is part of Dark WebSocket Terminal.

  CC0 1.0 Universal, http://creativecommons.org/publicdomain/zero/1.0/

  To the extent possible under law, Dark WebSocket Terminal developers have waived all
  copyright and related or neighboring rights to Dark WebSocket Terminal.

*/

// Renders the KSS documentation blocks in dwst/styles/*.css as the DWST
// style guide: one static HTML page with no scripts of its own.
//
// A documentation block is a CSS comment ending in a `Styleguide <ref>`
// line. Its first line is the title, the following lines describe the
// component, `--name - text` lines list its modifiers, and the lines after
// `markup:` hold example markup in which `{$modifiers}` is replaced by
// each modifier name in turn.

import fs from 'node:fs';
import path from 'node:path';

const commentPattern = /\/\*([\s\S]*?)\*\//gu;
const referencePattern = /^\s*Styleguide\s+(\S+)\s*$/u;
const modifierPattern = /^((?:--|\.|:)[\w-]+)\s+-\s+(.*)$/u;
const linkPattern = /\[([^\]]+)\]\(\s*([^)\s]+)\s*\)/gu;
const modifierPlaceholder = '{$modifiers}';

const htmlEntities = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(text) {
  return text.replace(/[&<>"']/gu, (character) => htmlEntities[character]);
}

// Joins runs of non-empty lines into paragraphs.
function toParagraphs(lines) {
  const paragraphs = [];
  let current = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === '') {
      if (current.length > 0) {
        paragraphs.push(current.join(' '));
      }
      current = [];
    } else {
      current.push(trimmed);
    }
  }
  if (current.length > 0) {
    paragraphs.push(current.join(' '));
  }
  return paragraphs;
}

// Removes the indentation shared by all non-empty lines.
function dedent(lines) {
  const indents = lines
    .filter((line) => line.trim() !== '')
    .map((line) => line.length - line.trimStart().length);
  const shared = Math.min(...indents);
  return lines.map((line) => line.slice(shared));
}

function parseBlock(comment) {
  const lines = comment.split('\n');
  const referenceIndex = lines.findIndex((line) => referencePattern.test(line));
  if (referenceIndex === -1) {
    return null;
  }
  const [, reference] = lines[referenceIndex].match(referencePattern);
  let markupIndex = lines.findIndex((line) => line.trim() === 'markup:');
  let markup = null;
  if (markupIndex === -1) {
    markupIndex = referenceIndex;
  } else {
    markup = dedent(lines.slice(markupIndex + 1, referenceIndex))
      .join('\n')
      .trim();
  }
  const textLines = lines.slice(0, markupIndex);
  const titleIndex = textLines.findIndex((line) => line.trim() !== '');
  const title = textLines[titleIndex].trim();
  const modifiers = [];
  const descriptionLines = [];
  for (const line of textLines.slice(titleIndex + 1)) {
    const modifier = line.trim().match(modifierPattern);
    if (modifier === null) {
      descriptionLines.push(line);
    } else {
      const [, name, description] = modifier;
      modifiers.push({ name, description });
    }
  }
  return {
    reference,
    title,
    description: toParagraphs(descriptionLines),
    modifiers,
    markup,
  };
}

function compareReferences(a, b) {
  const aParts = a.reference.split('.').map(Number);
  const bParts = b.reference.split('.').map(Number);
  for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
    const difference = (aParts[i] ?? -1) - (bParts[i] ?? -1);
    if (difference !== 0) {
      return difference;
    }
  }
  return 0;
}

// Returns the documented sections of the given CSS sources, in reference
// order.
export function parseSections(cssSources) {
  return cssSources
    .flatMap((css) => [...css.matchAll(commentPattern)])
    .map(([, comment]) => parseBlock(comment))
    .filter((section) => section !== null)
    .sort(compareReferences);
}

// Renders the small Markdown subset overview.md uses: paragraphs and links.
export function renderOverview(markdown) {
  return toParagraphs(markdown.split('\n'))
    .map((paragraph) => {
      const html = escapeHtml(paragraph).replace(
        linkPattern,
        (match, text, url) => `<a href="${url}">${text}</a>`,
      );
      return `<p>${html}</p>`;
    })
    .join('\n');
}

function sectionId(section) {
  return `section-${section.reference}`;
}

function renderExample(markup, modifier) {
  if (modifier === null) {
    return `<div class="sg-example">${markup.replaceAll(modifierPlaceholder, '')}</div>`;
  }
  const label = `<p class="sg-modifier"><code>${escapeHtml(modifier.name)}</code> ${escapeHtml(modifier.description)}</p>`;
  const example = markup.replaceAll(modifierPlaceholder, modifier.name);
  return `${label}\n<div class="sg-example">${example}</div>`;
}

function renderSection(section) {
  const level = section.reference.split('.').length + 1;
  const heading = `<h${level}>${escapeHtml(section.reference)} ${escapeHtml(section.title)}</h${level}>`;
  const description = section.description
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join('\n');
  const parts = [heading, description];
  if (section.markup !== null) {
    // One example per modifier, or a single plain one without modifiers.
    let variants = [null];
    if (section.modifiers.length > 0) {
      variants = section.modifiers;
    }
    parts.push(
      ...variants.map((modifier) => renderExample(section.markup, modifier)),
      `<pre class="sg-markup"><code>${escapeHtml(section.markup)}</code></pre>`,
    );
  }
  return `<section id="${escapeHtml(sectionId(section))}">\n${parts.join('\n')}\n</section>`;
}

function renderIndex(sections) {
  const items = sections.map(
    (section) =>
      `<li class="sg-index__level-${section.reference.split('.').length}"><a href="#${escapeHtml(sectionId(section))}">${escapeHtml(section.reference)} ${escapeHtml(section.title)}</a></li>`,
  );
  return `<nav aria-label="Sections">\n<ul class="sg-index">\n${items.join('\n')}\n</ul>\n</nav>`;
}

// The page's own styling: a light theme that looks nothing like the dark
// app, so page chrome and showcased components are easy to tell apart.
// Each example sits on a framed checkerboard canvas (which also shows
// transparent colours). The canvas is the containing block for the
// example's absolutely and fixed positioned content and clips it
// (contain: layout paint), so components cannot spill over the page.
// The app's global ::-webkit-scrollbar rules would also restyle the page's
// scrollbars; Chrome ignores them wherever the standard scrollbar-color is
// set, so the page sets it and examples reset it to auto.
const pageCss = `
.sg-root { scrollbar-color: #a3a39e #f3f3f1; }
.sg-page { color-scheme: light; margin: 0; padding: 2em 1em 4em; background: #f3f3f1; color: #1c1c1c; font: 16px/1.5 system-ui, sans-serif; }
.sg-page > header, .sg-page > nav, .sg-page > main { max-width: 60em; margin: 0 auto; }
.sg-page h1 { font-size: 2em; margin: 0 0 0.5em; }
.sg-page h2, .sg-page h3 { margin: 0 0 0.5em; }
.sg-page a { color: #0b57d0; }
.sg-page section { margin: 1.5em 0; padding: 1.5em; background: #fff; border: 1px solid #d6d6d2; border-radius: 6px; }
.sg-index { columns: 2; list-style: none; margin: 1em 0 2em; padding: 0; }
.sg-index__level-1 { font-weight: bold; margin-top: 0.5em; }
.sg-index__level-2 { padding-left: 1em; }
.sg-modifier { margin: 1.25em 0 0.4em; font-size: 0.9em; color: #555; }
.sg-modifier code, .sg-markup { font-family: ui-monospace, monospace; background: #eeeeeb; color: #1c1c1c; }
.sg-modifier code { padding: 0.1em 0.35em; border-radius: 3px; }
.sg-example { scrollbar-color: auto; position: relative; overflow: hidden; contain: layout paint; isolation: isolate; margin: 0.4em 0 1em; padding: 12px; border: 1px solid #b9b9b4; border-radius: 4px; background: repeating-conic-gradient(#e6e6e3 0 25%, #fdfdfc 0 50%) 0 0 / 16px 16px; }
.sg-markup { overflow-x: auto; margin: 1em 0 0; padding: 1em; border-radius: 4px; font-size: 0.85em; }
`.trim();

// The page has no scripts and fetches nothing but its stylesheet, its
// icon and the sprites the stylesheet references, so its policy is
// stricter than the app's.
// 'unsafe-inline' styles cover the page's <style> block and the style
// attributes in example markup. The dev server's page additionally runs
// Vite's client script, which connects back to the server for reloads.
export const contentSecurityPolicy =
  "default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'";
export const devContentSecurityPolicy = `${contentSecurityPolicy}; script-src 'self'; connect-src 'self'`;

// Renders the whole style guide page. `assetBase` is the absolute path
// the app's files are served under: /<version>/ in a build, / on the dev
// server. Absolute, because the site root also serves this page at
// /styleguide/.
export function renderStyleguide({ sections, overview, assetBase, policy }) {
  return `<!doctype html>
<html lang="en" class="sg-root">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="${escapeHtml(policy)}" />
<title>DWST Style Guide</title>
<link rel="icon" type="image/x-icon" href="${escapeHtml(assetBase)}styleguide/favicon.ico" />
<link rel="stylesheet" href="${escapeHtml(assetBase)}styles/dwst.css" />
<style>
${pageCss}
</style>
</head>
<body class="sg-page">
<header>
<h1>DWST Style Guide</h1>
${renderOverview(overview)}
</header>
${renderIndex(sections)}
<main>
${sections.map(renderSection).join('\n')}
</main>
</body>
</html>
`;
}

// Reads dwst/styles/ and renders the style guide from it.
export function buildStyleguide(stylesDir, assetBase, policy) {
  const cssSources = fs
    .readdirSync(stylesDir)
    .filter((name) => name.endsWith('.css'))
    .sort()
    .map((name) => fs.readFileSync(path.join(stylesDir, name), 'utf8'));
  const overview = fs.readFileSync(path.join(stylesDir, 'overview.md'), 'utf8');
  return renderStyleguide({
    sections: parseSections(cssSources),
    overview,
    assetBase,
    policy,
  });
}
