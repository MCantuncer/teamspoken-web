import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describePath } from './connectionPath.ts'

const report = (type: string, id: string, fields: Record<string, unknown> = {}) => ({ type, id, ...fields })

test('a direct UDP call', () => {
  const stats = [
    report('transport', 'T1', { selectedCandidatePairId: 'P1' }),
    report('candidate-pair', 'P1', { localCandidateId: 'L1', currentRoundTripTime: 0.052 }),
    report('local-candidate', 'L1', { candidateType: 'srflx', protocol: 'udp' }),
  ]
  assert.deepEqual(describePath(stats), {
    path: 'direct, UDP',
    localType: 'srflx',
    protocol: 'udp',
    relayProtocol: null,
    roundTripMs: 52,
  })
})

test('a call through the relay over TLS', () => {
  const stats = new Map(
    [
      report('candidate-pair', 'P0', { localCandidateId: 'L0', nominated: false, state: 'failed' }),
      report('candidate-pair', 'P1', { localCandidateId: 'L1', nominated: true, state: 'succeeded' }),
      report('local-candidate', 'L0', { candidateType: 'host', protocol: 'udp' }),
      report('local-candidate', 'L1', { candidateType: 'relay', protocol: 'udp', relayProtocol: 'tls' }),
    ].map((r) => [r.id, r]),
  )
  const path = describePath(stats)
  assert.equal(path?.path, 'relay, TLS on 443')
  assert.equal(path?.roundTripMs, null)
})

test('the relay over UDP', () => {
  const stats = [
    report('transport', 'T1', { selectedCandidatePairId: 'P1' }),
    report('candidate-pair', 'P1', { localCandidateId: 'L1' }),
    report('local-candidate', 'L1', { candidateType: 'relay', protocol: 'udp', relayProtocol: 'udp' }),
  ]
  assert.equal(describePath(stats)?.path, 'relay, UDP')
})

test('no pair chosen yet', () => {
  assert.equal(describePath([report('candidate-pair', 'P1', { state: 'in-progress' })]), null)
})
