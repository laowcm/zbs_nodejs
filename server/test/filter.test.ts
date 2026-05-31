import { describe, it } from 'node:test';
import assert from 'node:assert';
import { matchesKeywords, parseWords } from '../src/crawler/filter.js';

describe('matchesKeywords', () => {
  it('should return false when includeWords is empty', () => {
    assert.strictEqual(matchesKeywords('消防工程招标', [], ['废标']), false);
  });

  it('should match when title contains any include word', () => {
    assert.strictEqual(matchesKeywords('消防工程招标公告', ['消防', '电梯'], []), true);
  });

  it('should not match when title contains no include words', () => {
    assert.strictEqual(matchesKeywords('空调维修招标公告', ['消防', '电梯'], []), false);
  });

  it('should exclude even if include matches (exclude priority)', () => {
    assert.strictEqual(matchesKeywords('消防工程废标公告', ['消防'], ['废标']), false);
  });

  it('should not exclude when exclude word is empty string', () => {
    assert.strictEqual(matchesKeywords('消防工程招标', ['消防'], ['']), true);
  });
});

describe('parseWords', () => {
  it('should split by comma', () => {
    assert.deepStrictEqual(parseWords('消防,电梯'), ['消防', '电梯']);
  });

  it('should split by Chinese comma', () => {
    assert.deepStrictEqual(parseWords('消防，电梯'), ['消防', '电梯']);
  });

  it('should split by semicolon', () => {
    assert.deepStrictEqual(parseWords('消防;电梯'), ['消防', '电梯']);
  });

  it('should return empty array for empty string', () => {
    assert.deepStrictEqual(parseWords(''), []);
  });

  it('should trim whitespace', () => {
    assert.deepStrictEqual(parseWords(' 消防 , 电梯 '), ['消防', '电梯']);
  });
});
