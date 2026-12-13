import { progress, setTopicConf } from './store.js';

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const KEYWORDS = new Set([
  'package', 'import', 'fun', 'val', 'var', 'class', 'interface', 'object', 'data',
  'sealed', 'enum', 'override', 'open', 'abstract', 'private', 'protected', 'public',
  'internal', 'companion', 'init', 'return', 'if', 'else', 'when', 'for', 'while',
  'do', 'break', 'continue', 'in', 'is', 'as', 'try', 'catch', 'finally', 'throw',
  'suspend', 'inline', 'reified', 'crossinline', 'noinline', 'lateinit', 'by', 'typealias',
  'true', 'false', 'null', 'this', 'super', 'void', 'static', 'final', 'extends',
  'implements', 'new', 'throws', 'synchronized', 'volatile', 'async', 'await', 'const',
  'let', 'def', 'yield', 'switch', 'case', 'default', 'get', 'set'
]);

const TYPES = new Set([
  'Int', 'Long', 'Double', 'Float', 'Boolean', 'Char', 'String', 'Unit', 'Any', 'Nothing',
  'IntArray', 'LongArray', 'CharArray', 'BooleanArray', 'Array', 'List', 'MutableList',
  'Set', 'MutableSet', 'HashSet', 'Map', 'MutableMap', 'HashMap', 'ArrayDeque',
  'PriorityQueue', 'Pair', 'Triple', 'ListNode', 'TreeNode', 'DListNode', 'Node',
  'double', 'Exception',
  'ViewModel', 'LiveData', 'StateFlow', 'MutableStateFlow', 'Flow', 'CoroutineScope',
  'Job', 'Deferred', 'Bundle', 'Context', 'Activity', 'Fragment', 'Composable', 'Modifier'
]);

export function highlightCode(code, lang = 'kotlin') {
  const l = (lang || '').toLowerCase();
  const isCode = ['kotlin', 'kt', 'java', 'dart', 'js', 'ts', 'swift'].includes(l);
  if (!isCode) return escapeHtml(code);

  // Tokenize comments, strings, annotations, words safely without overlapping replacements
  const tokenRegex = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|@[A-Za-z_][A-Za-z0-9_]*|\b\d+(?:\.\d+)?[LfFuU]?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let out = '';
  let last = 0;
  for (const m of code.matchAll(tokenRegex)) {
    out += escapeHtml(code.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('//') || tok.startsWith('/*')) {
      out += `<span class="tok-com">${escapeHtml(tok)}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      out += `<span class="tok-str">${escapeHtml(tok)}</span>`;
    } else if (tok.startsWith('@')) {
      out += `<span class="tok-ann">${escapeHtml(tok)}</span>`;
    } else if (/^\d/.test(tok)) {
      out += `<span class="tok-num">${escapeHtml(tok)}</span>`;
    } else if (KEYWORDS.has(tok)) {
      out += `<span class="tok-kw">${escapeHtml(tok)}</span>`;
    } else if (TYPES.has(tok)) {
      out += `<span class="tok-type">${escapeHtml(tok)}</span>`;
    } else {
      out += escapeHtml(tok);
    }
    last = m.index + tok.length;
  }
  out += escapeHtml(code.slice(last));
  return out;
}

function resolveLinkHref(href, contextPath = '') {
  if (!href) return '#';
  if (/^(https?:|mailto:)/i.test(href)) return href;
  if (href.startsWith('#')) return href;

  // Resolve relative repo paths cleanly against contextPath
  let resolved = href;
  try {
    const base = 'https://repo.local/' + (contextPath || '').replace(/^\/+/, '');
    const u = new URL(href, base);
    resolved = u.pathname.replace(/^\/+/, '');
    if (u.hash) resolved += u.hash;
  } catch {
    resolved = href.replace(/^\.\//, '');
  }

  const pathOnly = resolved.split('#')[0];
  if (/\.(kt|java|md)$/i.test(pathOnly) || pathOnly.endsWith('/')) {
    return `#/resolve-path?path=${encodeURIComponent(pathOnly)}&ctx=${encodeURIComponent(contextPath)}`;
  }
  return href;
}

function renderInline(text, contextPath = '') {
  // Handle inline code first by splitting
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (idx % 2 === 1) {
      return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
    }
    let s = escapeHtml(part);
    // Links [label](url)
    s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
      const resolved = resolveLinkHref(url.trim(), contextPath);
      const isExt = /^https?:/i.test(resolved);
      const attrs = isExt ? 'target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${escapeHtml(resolved)}" ${attrs}>${label}</a>`;
    });
    // Bold **...**
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // Italic *...*
    s = s.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
    // Strikethrough ~~...~~
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    return s;
  }).join('');
}

function renderBlocks(md, contextPath = '') {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  let html = '';
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_+\-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // consume closing ```
      const rawCode = codeLines.join('\n');
      const highlighted = highlightCode(rawCode, lang);
      html += `<div class="code-block-wrap"><button class="copy-code-btn" data-copy>Copy</button><pre><code class="lang-${escapeHtml(lang)}">${highlighted}</code></pre></div>`;
      continue;
    }

    // HTML <details> block
    if (trimmed.startsWith('<details')) {
      const block = [];
      while (i < lines.length) {
        block.push(lines[i]);
        if (lines[i].includes('</details>')) {
          i++;
          break;
        }
        i++;
      }
      const joined = block.join('\n');
      const sm = joined.match(/<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/i);
      if (sm) {
        html += `<details class="hint-item"><summary>${renderInline(sm[1].trim(), contextPath)}</summary><div>${renderBlocks(sm[2].trim(), contextPath)}</div></details>`;
        continue;
      }
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      html += '<hr />';
      i++;
      continue;
    }

    // Headings
    const hm = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hm) {
      const lvl = hm[1].length;
      const slug = hm[2].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      html += `<h${lvl} id="${slug}">${renderInline(hm[2], contextPath)}</h${lvl}>`;
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      html += `<blockquote>${renderBlocks(qLines.join('\n'), contextPath)}</blockquote>`;
      continue;
    }

    // Table
    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?\s*[:\-| ]+\s*\|?\s*$/.test(lines[i + 1])) {
      const parseRow = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const headers = parseRow(lines[i]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().includes('|') && !lines[i].trim().startsWith('```')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      html += `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${renderInline(h, contextPath)}</th>`).join('')}</tr></thead><tbody>`;
      for (const r of rows) {
        html += `<tr>${headers.map((_, idx) => `<td>${renderInline(r[idx] ?? '', contextPath)}</td>`).join('')}</tr>`;
      }
      html += '</tbody></table></div>';
      continue;
    }

    // Unordered or Task List
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const content = lines[i].replace(/^\s*[-*+]\s+/, '');
        const task = content.match(/^\[( |x|X)\]\s+(.*)$/);
        if (task) {
          const checked = task[1].toLowerCase() === 'x';
          items.push(`<li style="list-style:none;margin-left:-14px;"><label style="display:flex;gap:8px;align-items:flex-start;"><input type="checkbox" ${checked ? 'checked' : ''} disabled /><span>${renderInline(task[2], contextPath)}</span></label></li>`);
        } else {
          items.push(`<li>${renderInline(content, contextPath)}</li>`);
        }
        i++;
      }
      html += `<ul>${items.join('')}</ul>`;
      continue;
    }

    // Ordered List
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const content = lines[i].replace(/^\s*\d+\.\s+/, '');
        items.push(`<li>${renderInline(content, contextPath)}</li>`);
        i++;
      }
      html += `<ol>${items.join('')}</ol>`;
      continue;
    }

    // Paragraph
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !lines[i].trim().startsWith('<details') &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim()) &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      if (lines[i].trim().includes('|') && i + 1 < lines.length && /^\s*\|?\s*[:\-| ]+\s*\|?\s*$/.test(lines[i + 1])) {
        break;
      }
      pLines.push(lines[i].trim());
      i++;
    }
    html += `<p>${renderInline(pLines.join(' '), contextPath)}</p>`;
  }

  return html;
}

export function renderMarkdown(md, options = {}) {
  const { contextPath = '', recallMode = false, docId = '' } = options;
  if (!md) return '<p class="muted">No markdown content available.</p>';

  if (!recallMode) {
    return `<div class="md-body">${renderBlocks(md, contextPath)}</div>`;
  }

  // Split by question/scenario headings outside code blocks
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const sections = [];
  let current = { heading: null, body: [] };
  let inCode = false;

  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('```')) inCode = !inCode;
    if (!inCode && /^#{2,3}\s+(Q\d+|Scenario\s+\d+|Step\s+\d+|Question\s+\d+)\b/i.test(t)) {
      sections.push(current);
      current = { heading: t.replace(/^#{2,3}\s+/, ''), body: [] };
    } else {
      current.body.push(line);
    }
  }
  sections.push(current);

  if (sections.length <= 1) {
    return `<div class="md-body">${renderBlocks(md, contextPath)}</div>`;
  }

  let out = '<div class="md-body">';
  if (sections[0].body.join('\n').trim()) {
    out += renderBlocks(sections[0].body.join('\n'), contextPath);
  }
  sections.slice(1).forEach((sec, idx) => {
    const qKey = `${docId}::q${idx}`;
    const conf = progress.topicConf[qKey] || '';
    out += `
      <div class="recall-card" data-qkey="${escapeHtml(qKey)}">
        <div class="recall-head">
          <h3>${renderInline(sec.heading, contextPath)}</h3>
          <div class="recall-controls">
            <button class="status-btn ${conf === 'known' ? 'active' : ''}" data-conf="known" data-qkey="${escapeHtml(qKey)}" title="Known (<30s)">🔵 Known</button>
            <button class="status-btn ${conf === 'fuzzy' ? 'active' : ''}" data-conf="fuzzy" data-qkey="${escapeHtml(qKey)}" title="Fuzzy">🟡 Fuzzy</button>
            <button class="status-btn ${conf === 'unknown' ? 'active' : ''}" data-conf="unknown" data-qkey="${escapeHtml(qKey)}" title="Unknown">❓ Unknown</button>
            <button class="btn btn-secondary btn-sm" data-toggle-answer>Reveal Answer</button>
          </div>
        </div>
        <div class="recall-body hidden-answer">
          ${renderBlocks(sec.body.join('\n'), contextPath)}
        </div>
      </div>
    `;
  });
  out += '</div>';
  return out;
}

export function attachMarkdownHandlers(container, onConfidenceChange) {
  container.querySelectorAll('a[href^="#"]:not([href^="#/"])').forEach((a) => {
    a.addEventListener('click', (e) => {
      const slug = a.getAttribute('href').slice(1);
      if (!slug) return;
      const target = document.getElementById(slug);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  container.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pre = btn.parentElement.querySelector('pre');
      if (!pre) return;
      try {
        await navigator.clipboard.writeText(pre.textContent);
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1400);
      } catch {
        btn.textContent = 'Failed';
      }
    });
  });

  container.querySelectorAll('[data-toggle-answer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const card = btn.closest('.recall-card');
      const body = card.querySelector('.recall-body');
      const hidden = body.classList.toggle('hidden-answer');
      btn.textContent = hidden ? 'Reveal Answer' : 'Hide Answer';
    });
  });

  container.querySelectorAll('[data-conf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qKey = btn.dataset.qkey;
      const conf = btn.dataset.conf;
      setTopicConf(qKey, conf);
      const controls = btn.parentElement;
      controls.querySelectorAll('[data-conf]').forEach((b) => {
        b.classList.toggle('active', progress.topicConf[qKey] === b.dataset.conf);
      });
      if (onConfidenceChange) onConfidenceChange();
    });
  });
}
