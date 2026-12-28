import { Marked, Renderer } from 'marked';

const MAX_TELEGRAM_MESSAGE_LENGTH = 3800;

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeHref(href) {
  try {
    const url = new URL(href);
    return ['http:', 'https:', 'mailto:', 'tg:'].includes(url.protocol) ? href : null;
  } catch {
    return null;
  }
}

const renderer = new Renderer();
renderer.space = () => '';
renderer.heading = function ({ tokens }) {
  return `<b>${this.parser.parseInline(tokens)}</b>\n\n`;
};
renderer.paragraph = function ({ tokens }) {
  return `${this.parser.parseInline(tokens)}\n\n`;
};
renderer.strong = function ({ tokens }) {
  return `<b>${this.parser.parseInline(tokens)}</b>`;
};
renderer.em = function ({ tokens }) {
  return `<i>${this.parser.parseInline(tokens)}</i>`;
};
renderer.del = function ({ tokens }) {
  return `<s>${this.parser.parseInline(tokens)}</s>`;
};
renderer.codespan = ({ text }) => `<code>${escapeHtml(text)}</code>`;
renderer.code = ({ text }) => `<pre><code>${escapeHtml(text)}</code></pre>\n\n`;
renderer.blockquote = function ({ tokens }) {
  return `<blockquote>${this.parser.parse(tokens).trim()}</blockquote>\n\n`;
};
renderer.hr = () => '\n';
renderer.br = () => '\n';
renderer.html = ({ text }) => escapeHtml(text);
renderer.image = ({ text }) => escapeHtml(text ? `[Image: ${text}]` : '[Image]');
renderer.link = function ({ href, tokens }) {
  const label = this.parser.parseInline(tokens);
  const target = safeHref(href);
  return target ? `<a href="${escapeHtml(target)}">${label}</a>` : label;
};
renderer.list = function ({ items, ordered, start }) {
  const firstNumber = typeof start === 'number' ? start : 1;
  return items
    .map((item, index) => {
      const marker = item.task
        ? item.checked ? '[x]' : '[ ]'
        : ordered ? `${firstNumber + index}.` : '•';
      return `${marker} ${this.parser.parse(item.tokens).trim()}\n`;
    })
    .join('') + '\n';
};
renderer.table = function ({ header, rows }) {
  const renderRow = (cells) => cells
    .map((cell) => this.parser.parseInline(cell.tokens))
    .join(' | ');
  return `<b>${renderRow(header)}</b>\n${rows.map(renderRow).join('\n')}\n\n`;
};

const markdown = new Marked({ renderer, gfm: true });

function splitTelegramHtml(html) {
  const parts = html.match(
    /<\/?(?:b|i|s|code|pre|a|blockquote)\b[^>]*>|&(?:#\d+|#x[\da-f]+|[a-z][a-z0-9]+);|[\s\S]/gi,
  ) || [];
  const chunks = [];
  const openTags = [];
  let current = '';

  const closingTags = () => openTags
    .slice()
    .reverse()
    .map(({ name }) => `</${name}>`)
    .join('');
  const openingTags = () => openTags.map(({ opening }) => opening).join('');
  const flush = () => {
    if (current.length > openingTags().length) {
      chunks.push(`${current}${closingTags()}`);
    }
    current = openingTags();
  };

  for (const part of parts) {
    const tag = part.match(/^<(\/)?(b|i|s|code|pre|a|blockquote)\b[^>]*>$/i);
    const projectedLength = current.length + part.length + closingTags().length;

    if (projectedLength > MAX_TELEGRAM_MESSAGE_LENGTH) {
      flush();
    }
    current += part;

    if (tag) {
      const name = tag[2].toLowerCase();
      if (tag[1]) {
        for (let index = openTags.length - 1; index >= 0; index -= 1) {
          if (openTags[index].name === name) {
            openTags.splice(index, 1);
            break;
          }
        }
      } else {
        openTags.push({ name, opening: part });
      }
    }
  }

  if (current.length > openingTags().length) {
    chunks.push(`${current}${closingTags()}`);
  }
  return chunks;
}

export async function formatTelegramMarkdown(text) {
  const html = (await markdown.parse(text)).trim();
  return html ? splitTelegramHtml(html) : [escapeHtml(text)];
}
