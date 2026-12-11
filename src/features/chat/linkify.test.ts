import assert from 'node:assert/strict'
import { test } from 'node:test'
import { linkify } from './linkify.ts'

const links = (body: string) => linkify(body).filter((part) => part.href)

test('plain text stays one part', () => {
  assert.deepEqual(linkify('no links here'), [{ text: 'no links here' }])
  assert.deepEqual(linkify(''), [])
})

test('a link alone and inside a sentence', () => {
  assert.deepEqual(linkify('https://www.ovhcloud.com/en-ie/'), [
    { text: 'https://www.ovhcloud.com/en-ie/', href: 'https://www.ovhcloud.com/en-ie/' },
  ])
  assert.deepEqual(linkify('see http://a.io/x?y=1#z now'), [
    { text: 'see ' },
    { text: 'http://a.io/x?y=1#z', href: 'http://a.io/x?y=1#z' },
    { text: ' now' },
  ])
})

test('every character is kept', () => {
  const body = 'a https://x.dev, b (https://y.dev/a_(b)) c\nwww.z.com.'
  assert.equal(
    linkify(body)
      .map((part) => part.text)
      .join(''),
    body,
  )
})

test('sentence punctuation and outer brackets stay out of the link', () => {
  assert.equal(links('go to https://x.dev.')[0].text, 'https://x.dev')
  assert.equal(links('really? https://x.dev/a?!')[0].text, 'https://x.dev/a')
  assert.equal(links('(https://x.dev/page)')[0].text, 'https://x.dev/page')
  assert.equal(
    links('https://en.wikipedia.org/wiki/Foo_(bar)')[0].text,
    'https://en.wikipedia.org/wiki/Foo_(bar)',
  )
})

test('www. opens over https', () => {
  assert.deepEqual(links('www.example.com/path'), [
    { text: 'www.example.com/path', href: 'https://www.example.com/path' },
  ])
})

test('only http and https, and no bare names', () => {
  assert.deepEqual(links('javascript:alert(1)'), [])
  assert.deepEqual(links('data:text/html,hi'), [])
  assert.deepEqual(links('ftp://files.example.com'), [])
  assert.deepEqual(links('example.com'), [])
  assert.deepEqual(links('https://'), [])
})

test('several links', () => {
  assert.deepEqual(
    links('https://a.com and https://b.com').map((part) => part.href),
    ['https://a.com/', 'https://b.com/'],
  )
})
