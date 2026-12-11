/**
 * Which way a call's media actually travels, and a switch that forces the last resort.
 *
 * Browsers try, best first: straight to the server over UDP, over TCP 7881, then through the
 * server's TURN relay on port 443 (UDP, then TLS). On launch day that last path has to be proven
 * from a normal network, which never needs it, so `teamspoken.relayOnly(true)` in the console
 * makes the next join use the relay alone. It is stored per browser until turned off.
 */

const RELAY_ONLY_KEY = 'teamspoken.relayOnly'

export function relayOnly(): boolean {
  try {
    return localStorage.getItem(RELAY_ONLY_KEY) === 'true'
  } catch {
    return false
  }
}

export function setRelayOnly(on: boolean) {
  try {
    if (on) localStorage.setItem(RELAY_ONLY_KEY, 'true')
    else localStorage.removeItem(RELAY_ONLY_KEY)
  } catch {
    // Storage blocked (private mode in some browsers): the switch just does not stick.
  }
}

export interface ConnectionPath {
  /** In plain words, e.g. "direct, UDP" or "relay, TLS on 443". */
  path: string
  /** ICE candidate type on this side: host, srflx, prflx or relay. */
  localType: string
  /** Transport between this browser and the server (or the relay). */
  protocol: string
  /** For a relay: how this browser reaches it (udp, tcp or tls). */
  relayProtocol: string | null
  /** Round trip to the server, as the browser last measured it. */
  roundTripMs: number | null
}

type Report = Record<string, unknown> & { type: string; id: string }

/** Reads the path in use from a sender's (or a peer connection's) stats: an RTCStatsReport. */
export function describePath(stats: {
  forEach(callback: (report: Report) => void): void
}): ConnectionPath | null {
  const reports: Report[] = []
  stats.forEach((report) => {
    reports.push(report)
  })
  const byId = new Map(reports.map((report) => [report.id, report]))

  // The pair in use: the transport names it; failing that, the nominated pair that succeeded.
  const transport = reports.find((report) => report.type === 'transport' && report.selectedCandidatePairId)
  const pair =
    (transport && byId.get(String(transport.selectedCandidatePairId))) ||
    reports.find(
      (report) => report.type === 'candidate-pair' && report.nominated && report.state === 'succeeded',
    )
  if (!pair) return null

  const local = byId.get(String(pair.localCandidateId))
  if (!local) return null
  const localType = String(local.candidateType ?? 'unknown')
  const protocol = String(local.protocol ?? 'unknown')
  const relayProtocol = local.relayProtocol ? String(local.relayProtocol) : null
  const seconds = typeof pair.currentRoundTripTime === 'number' ? pair.currentRoundTripTime : null

  let path: string
  if (localType === 'relay') {
    path =
      relayProtocol === 'tls' ? 'relay, TLS on 443' : `relay, ${(relayProtocol ?? protocol).toUpperCase()}`
  } else {
    path = `direct, ${protocol.toUpperCase()}`
  }
  return {
    path,
    localType,
    protocol,
    relayProtocol,
    roundTripMs: seconds === null ? null : Math.round(seconds * 1000),
  }
}
