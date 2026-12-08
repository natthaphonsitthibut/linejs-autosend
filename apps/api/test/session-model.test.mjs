// Pure rules for the session log: how long a connection lasted, in Thai, and what a stored detail may contain.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDuration, safeDetail } from '../dist/modules/line/model/session.js';

const min = 60_000;
test('durations read in days, hours and minutes; under a minute says so', () => {
  const cases = [
    [0, 'น้อยกว่า 1 นาที'],
    [min - 1, 'น้อยกว่า 1 นาที'],
    [min, '1 นาที'],
    [59 * min + 59_999, '59 นาที'],
    [60 * min, '1 ชม. 0 นาที'],
    [190 * min, '3 ชม. 10 นาที'],
    [24 * 60 * min - 1, '23 ชม. 59 นาที'],
    [24 * 60 * min, '1 วัน 0 ชม. 0 นาที'],
    [(3 * 24 + 4) * 60 * min, '3 วัน 4 ชม. 0 นาที'],
  ];
  for (const [ms, text] of cases) assert.equal(formatDuration(ms), text, String(ms));
});

test('a stored detail never keeps a URL or anything token-like, and stays short', () => {
  assert.equal(
    safeDetail('failed https://gf.line.naver.jp/enc?x=1 token ' + 'A'.repeat(40) + ' end'),
    'failed [url] token […] end',
  );
  assert.equal(safeDetail('x'.repeat(10) + ' ' + 'ab '.repeat(200)).length, 300);
  assert.equal(safeDetail('   '), null);
  assert.equal(safeDetail(null), null);
});
