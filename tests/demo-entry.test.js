import { readFileSync } from 'node:fs'
import { test } from 'vitest'
import assert from 'node:assert/strict'

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const mount = '/demos/stars-desk'
const endpoint = 'https://kvmadden.com/api/demo?product=stars-desk&path='

test('the library entry with either slash form and its children use the private app', () => {
  // The deployed wildcard does not match an empty path after a trailing slash.
  for (const [source, tail] of [[mount, ''], [mount + '/', ''], [mount + '/:path*', ':path*']]) {
    assert.equal(config.rewrites.find(rule => rule.source === source)?.destination, endpoint + tail, source)
  }
})
