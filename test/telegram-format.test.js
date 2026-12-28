import assert from 'node:assert/strict';
import test from 'node:test';
import { formatTelegramMarkdown } from '../telegram-format.js';

test('converts common Markdown into Telegram-supported formatting', async () => {
  const chunks = await formatTelegramMarkdown(
    '**Machine Learning (ML)** uses *italic* text.\n\n### How it works\n\n- **Data:** examples\n- `model.fit()`',
  );

  assert.equal(chunks.length, 1);
  assert.match(chunks[0], /<b>Machine Learning \(ML\)<\/b>/);
  assert.match(chunks[0], /<i>italic<\/i>/);
  assert.match(chunks[0], /<b>How it works<\/b>/);
  assert.match(chunks[0], /• <b>Data:<\/b> examples/);
  assert.match(chunks[0], /<code>model\.fit\(\)<\/code>/);
});

test('escapes raw HTML and keeps formatting balanced across long replies', async () => {
  const chunks = await formatTelegramMarkdown(
    `<script>alert("no")</script>\n\n**${'A'.repeat(9000)}**`,
  );

  assert.ok(chunks.length > 1);
  assert.match(chunks[0], /&lt;script&gt;/);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 3800);
    assert.equal((chunk.match(/<b>/g) || []).length, (chunk.match(/<\/b>/g) || []).length);
  }
});

test('preserves replies that contain only Markdown separators', async () => {
  assert.deepEqual(await formatTelegramMarkdown('---'), ['---']);
});
