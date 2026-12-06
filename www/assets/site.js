'use strict';

// Highlight the text already in the page. Copying always uses the original code.
const grammars = {
  json: /(?<key>"(?:\\.|[^"\\])*")(?=\s*:)|(?<string>"(?:\\.|[^"\\])*")|(?<value>\b(?:true|false|null)\b)|(?<number>-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)/g,
  sh: /(?<string>'[^']*'|"(?:\\.|[^"\\])*")|(?<command>\b(?:curl|git|cd|npm|node)\b)|(?<flag>--?[\w-]+)/g,
  js: /(?<string>'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|(?<comment>\/\/[^\n]*)|(?<command>\b(?:const|if|return|require)\b)|(?<number>\b\d+\b)/g
};

function highlight(code, source) {
  const grammar = grammars[code.dataset.lang];
  if (!grammar) return;
  const fragment = document.createDocumentFragment();
  let end = 0;
  for (const match of source.matchAll(grammar)) {
    fragment.append(source.slice(end, match.index));
    const token = document.createElement('span');
    const type = Object.keys(match.groups).find(name => match.groups[name] !== undefined);
    token.className = 't-' + type;
    token.textContent = match[0];
    fragment.append(token);
    end = match.index + match[0].length;
  }
  fragment.append(source.slice(end));
  code.replaceChildren(fragment);
}

function selectCode(code) {
  const range = document.createRange();
  range.selectNodeContents(code);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

async function copyCode(source, code) {
  try {
    await navigator.clipboard.writeText(source);
    return 'Copied';
  } catch {
    selectCode(code);
    // The selection also gives readers a manual copy action on restricted pages.
    try {
      if (document.execCommand('copy')) {
        window.getSelection().removeAllRanges();
        return 'Copied';
      }
    } catch {
      // The browser can leave the example selected even if it denies clipboard access.
    }
    return 'Selected · copy manually';
  }
}

for (const figure of document.querySelectorAll('.code-block')) {
  const code = figure.querySelector('code');
  const source = code.textContent;
  highlight(code, source);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy';
  button.textContent = 'Copy';
  button.setAttribute('aria-live', 'polite');
  figure.querySelector('figcaption').append(button);
  let reset;
  button.addEventListener('click', async () => {
    clearTimeout(reset);
    button.textContent = await copyCode(source, code);
    reset = setTimeout(() => { button.textContent = 'Copy'; }, 2500);
  });
}

const filter = document.querySelector('.filter');
if (filter) {
  const input = filter.querySelector('input');
  const groups = document.querySelectorAll('[data-directory-group]');
  const status = filter.querySelector('[role="status"]');
  const empty = document.querySelector('.no-matches');
  function filterAccessories() {
    const words = input.value.trim().toLowerCase().split(/\s+/);
    let count = 0;
    for (const group of groups) {
      const category = group.querySelector('h2').textContent.toLowerCase();
      let groupMatches = 0;
      for (const row of group.querySelectorAll('li')) {
        const name = [category, row.textContent, row.dataset.keywords].join(' ').toLowerCase();
        row.hidden = !words.every(word => name.includes(word));
        if (!row.hidden) groupMatches++;
      }
      group.hidden = groupMatches === 0;
      count += groupMatches;
    }
    empty.hidden = count !== 0;
    status.textContent = count + (count === 1 ? ' accessory' : ' accessories');
  }
  filter.hidden = false;
  filterAccessories();
  input.addEventListener('input', filterAccessories);
}

const menu = document.querySelector('.menu');
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.open) {
    menu.open = false;
    menu.querySelector('summary').focus();
  }
});
document.addEventListener('click', event => {
  if (menu.open && !menu.contains(event.target)) menu.open = false;
});
