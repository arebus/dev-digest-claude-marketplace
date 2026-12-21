import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';

const ALLOWED = {
  allowedTags: [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'blockquote',
    'pre', 'code', 'em', 'strong', 'del', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  ],
  allowedAttributes: { a: ['href', 'title'], code: ['class'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  transformTags: {
    // The page owns the only <h1>; demote headings from user markdown one level.
    h1: 'h2', h2: 'h3', h3: 'h4', h4: 'h5', h5: 'h6',
    a: (tag, attrs) => ({
      tagName: 'a',
      attribs: { ...attrs, rel: 'noopener noreferrer', target: '_blank' },
    }),
  },
};

export function renderMarkdown(md) {
  const html = marked.parse(md, { async: false, gfm: true });
  return sanitizeHtml(html, {
    ...ALLOWED,
    allowedAttributes: { ...ALLOWED.allowedAttributes, a: ['href', 'title', 'rel', 'target'] },
  });
}

/** Plain-text excerpt without markdown syntax. */
export function excerpt(md, max = 600) {
  const text = sanitizeHtml(marked.parse(md, { async: false }), { allowedTags: [], allowedAttributes: {} })
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e])
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '') + '…' : text;
}
