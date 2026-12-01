const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const script = readFileSync(require.resolve('../themes/comet-theme/static/js/filter.js'), 'utf8');
const posts = [
  { title: 'Featured article', featured: true, tags: ['Funding statements'], categories: ['Results & Impact'], authors: ['Adam Buttrick'], dateSort: 2 },
  { title: 'Regular article', tags: ['Other'], categories: ['News'], authors: ['Jane Smith'], dateSort: 1 },
];

// Run the listing script with its usual DOM events and a two-post index.
async function openGrid(search = '') {
  const controls = new Map();
  const document = new EventTarget();
  document.getElementById = (id) => {
    if (!controls.has(id)) controls.set(id, new EventTarget());
    return controls.get(id);
  };
  const control = (id) => document.getElementById(id);
  control('filter-controls').dataset = { blogUrl: '/posts/', indexUrl: '/index.json' };
  control('tag-dropdown').querySelector = (selector) =>
    selector === 'option[value="funding-statements"]';
  const location = new URL('/posts/' + search, 'https://example.org');
  const history = { replaceState() {} };
  runInNewContext(script, {
    document, window: { location, history }, URLSearchParams, CSS: { escape: String },
    history, requestAnimationFrame() {},
    fetch: async () => ({ json: async () => structuredClone(posts) }),
  });
  document.dispatchEvent(new Event('DOMContentLoaded'));
  await new Promise(setImmediate);
  return {
    titles: () => Array.from(control('posts-container').innerHTML.matchAll(/<h3><a[^>]*>([^<]+)<\/a>/g), match => match[1]),
    select(id, value) {
      control(id).value = value;
      control(id).dispatchEvent(new Event('change'));
    },
    clear: () => control('clear-filters-btn').dispatchEvent(new Event('click')),
  };
}

for (const [dropdown, value] of [
  ['tag-dropdown', 'funding-statements'],
  ['cat-dropdown', 'results-impact'],
  ['author-dropdown', 'adam-buttrick'],
]) {
  test(`a matching featured post appears when filtering by ${dropdown}`, async () => {
    const grid = await openGrid();
    assert.deepEqual(grid.titles(), ['Regular article']);
    grid.select(dropdown, value);
    assert.deepEqual(grid.titles(), ['Featured article']);
    grid.clear();
    assert.deepEqual(grid.titles(), ['Regular article']);
  });
}

test('sort alone leaves the featured post out of the grid', async () => {
  const grid = await openGrid();
  grid.select('sort-dropdown', 'asc');
  assert.deepEqual(grid.titles(), ['Regular article']);
});

test('a topic link includes the featured post and respects additional filters', async () => {
  const grid = await openGrid('?tag=funding-statements');
  assert.deepEqual(grid.titles(), ['Featured article']);
  grid.select('author-dropdown', 'jane-smith');
  assert.deepEqual(grid.titles(), []);
  grid.select('author-dropdown', 'adam-buttrick');
  assert.deepEqual(grid.titles(), ['Featured article']);
});
