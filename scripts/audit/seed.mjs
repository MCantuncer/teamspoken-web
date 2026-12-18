// Seeds the brief's scenario through the public API: Friday crew with Lounge, Game night, Study and
// Movies; the people in each call (signed LiveKit webhooks); the brief's chat verbatim; and a
// second channel with the edge cases (a long room name, a long nickname, a long history, a message
// with no spaces, a multi-line message).
import { createHash, createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export class Client {
  constructor(api, cookie = '') {
    this.api = api
    this.cookie = cookie
  }

  async request(method, path, body) {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(`${this.api}${path}`, {
        method,
        headers: {
          ...(method !== 'GET' ? { 'content-type': 'application/json' } : {}),
          ...(this.cookie ? { cookie: this.cookie } : {}),
        },
        body: method !== 'GET' ? JSON.stringify(body ?? {}) : undefined,
      })
      if (response.status === 429 && attempt < 6) {
        await sleep(Number(response.headers.get('retry-after') ?? 5) * 1000 + 250)
        continue
      }
      const setCookie = response.headers.get('set-cookie')
      if (setCookie) this.cookie = setCookie.split(';')[0]
      const text = await response.text()
      const data = text ? JSON.parse(text) : {}
      if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`)
      return data
    }
  }

  /** Uploads a fixture file's bytes to a room (`POST /rooms/:id/files`), returning its id. */
  async upload(roomId, fixture, type, query) {
    const response = await fetch(`${this.api}/rooms/${roomId}/files?${new URLSearchParams(query)}`, {
      method: 'POST',
      headers: { 'content-type': type, cookie: this.cookie },
      body: readFileSync(new URL(`./fixtures/${fixture}`, import.meta.url)),
    })
    const text = await response.text()
    if (!response.ok) throw new Error(`upload ${fixture}: ${response.status} ${text}`)
    return JSON.parse(text).file.id
  }

  /** Sets a fixture picture as this person's profile photo (`PUT /me/avatar`). */
  async photo(fixture) {
    const response = await fetch(`${this.api}/me/avatar`, {
      method: 'PUT',
      headers: { 'content-type': 'image/webp', cookie: this.cookie },
      body: readFileSync(new URL(`./fixtures/${fixture}`, import.meta.url)),
    })
    if (!response.ok) throw new Error(`photo ${fixture}: ${response.status} ${await response.text()}`)
  }

  get = (path) => this.request('GET', path)
  post = (path, body = {}) => this.request('POST', path, body)
  patch = (path, body) => this.request('PATCH', path, body)
  put = (path, body = {}) => this.request('PUT', path, body)
  del = (path) => this.request('DELETE', path)

  /** The session cookie, for a Playwright context. */
  cookieFor(url) {
    const [name, value] = this.cookie.split('=')
    return { name, value, url }
  }
}

/** Set by seed(): confirms a new account's email with the link the API logged. */
let confirm = async () => {}

async function join(api, code, nickname) {
  const client = new Client(api)
  const email = `${nickname.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@example.com`
  const { user, channel } = await client.post('/auth/join', {
    code,
    nickname,
    email,
    password: 'a strong password',
  })
  client.user = user
  client.channel = channel
  await confirm(client, email)
  return client
}

async function invite(owner, channelId, maxUses = 10) {
  const { code } = await owner.post(`/channels/${channelId}/invites`, { maxUses })
  return code
}

const b64url = (value) => Buffer.from(value).toString('base64url')

/** A LiveKit webhook signed like LiveKit signs them (HS256, sha256 of the body). */
export async function voiceEvent(api, { key, secret }, event, roomId, userId) {
  const body = JSON.stringify({
    event,
    room: { name: `room_${roomId}` },
    participant: { identity: userId, sid: `PA_${userId}` },
    createdAt: Math.floor(Date.now() / 1000),
  })
  const now = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const claims = b64url(
    JSON.stringify({
      iss: key,
      nbf: now - 10,
      exp: now + 600,
      sha256: createHash('sha256').update(body).digest('base64'),
    }),
  )
  const signature = createHmac('sha256', secret).update(`${header}.${claims}`).digest('base64url')
  const response = await fetch(`${api}/livekit/webhook`, {
    method: 'POST',
    headers: {
      'content-type': 'application/webhook+json',
      authorization: `${header}.${claims}.${signature}`,
    },
    body,
  })
  if (!response.ok) throw new Error(`webhook ${event}: ${response.status} ${await response.text()}`)
}

export async function seed({ api, ownerInviteCode, webhook, emailToken }) {
  confirm = async (client, email) => {
    await client.post('/auth/verify-email', { token: await emailToken(email) })
  }
  // Alex is "you" and owns Friday crew.
  const alex = await join(api, ownerInviteCode, 'Alex')
  const friday = alex.channel.id
  await alex.patch(`/channels/${friday}`, { name: 'Friday crew' })
  const { rooms: initial } = await alex.get(`/channels/${friday}/rooms`)
  const lounge = initial[0]
  const gameNight = (await alex.post(`/channels/${friday}/rooms`, { name: 'Game night' })).room
  const study = (await alex.post(`/channels/${friday}/rooms`, { name: 'Study' })).room
  const movies = (await alex.post(`/channels/${friday}/rooms`, { name: 'Movies' })).room
  const news = (await alex.post(`/channels/${friday}/rooms`, { name: 'announcements', voiceEnabled: false }))
    .room

  const fridayCode = await invite(alex, friday, 20)
  const maya = await join(api, fridayCode, 'Maya')
  const leo = await join(api, fridayCode, 'Leo')
  const sam = await join(api, fridayCode, 'Sam')
  const priya = await join(api, fridayCode, 'Priya')
  const jon = await join(api, fridayCode, 'Jon')
  const noor = await join(api, fridayCode, 'Noor')
  await alex.patch(`/channels/${friday}/members/${maya.user.id}`, { role: 'admin' })
  await alex.patch(`/channels/${friday}/members/${sam.user.id}`, { role: 'manager' })

  // The brief's chat, verbatim.
  const chat = [
    [sam, 'anyone up for one more round?'],
    [maya, 'yes, after this map'],
    [leo, 'sharing now, tell me if it lags'],
    [alex, 'looks crisp here'],
    [maya, 'Leo, left side 👀'],
    [leo, 'got it'],
  ]
  for (const [who, body] of chat) await who.post(`/rooms/${gameNight.id}/messages`, { body })
  await maya.post(`/rooms/${lounge.id}/messages`, { body: 'who is around tonight?' })
  await alex.patch(`/rooms/${movies.id}`, { chatEnabled: false })
  // Announcements: a message with reactions (one of them mine), a reply to it, a message that
  // names me, and one I edited.
  const moved = (
    await alex.post(`/rooms/${news.id}/messages`, { body: 'Game night moves to Saturday this week.' })
  ).message
  const react = (who, emoji) => who.put(`/messages/${moved.id}/reactions/${encodeURIComponent(emoji)}`)
  for (const who of [maya, leo, alex]) await react(who, '👍')
  await react(sam, '🎉')
  await maya.post(`/rooms/${news.id}/messages`, {
    body: 'Noted, I will bring the extra controller.',
    replyToId: moved.id,
  })
  await leo.post(`/rooms/${news.id}/messages`, { body: `<@${alex.user.id}> can we start at nine?` })
  const nine = (await alex.post(`/rooms/${news.id}/messages`, { body: 'Nine works' })).message
  await alex.patch(`/messages/${nine.id}`, { body: `Nine works for me, <@${leo.user.id}>.` })
  // An image and a voice message, when the API keeps files (the audit runs it with FILES_STORE=memory).
  if ((await alex.get('/features')).files) {
    const board = await alex.upload(news.id, 'board.webp', 'image/webp', { width: 960, height: 600 })
    await alex.post(`/rooms/${news.id}/messages`, { body: 'The bracket for Saturday.', fileId: board })
    const voice = await maya.upload(news.id, 'voice.webm', 'audio/webm', { durationMs: 4000 })
    await maya.post(`/rooms/${news.id}/messages`, { fileId: voice })
    // Study's chat: two photos with no words, one near square and one wide (a phone's call).
    for (const size of [
      { width: 600, height: 560 },
      { width: 1600, height: 1060 },
    ]) {
      const photo = await alex.upload(study.id, 'board.webp', 'image/webp', size)
      await alex.post(`/rooms/${study.id}/messages`, { fileId: photo })
    }
  }

  // Profile photos beside Aurora tiles: Maya (a cat) and Leo (a coffee) have photos, Sam shuffled.
  if ((await alex.get('/features')).files) {
    await maya.photo('photo-cat.webp')
    await leo.photo('photo-coffee.webp')
  }
  await sam.patch('/me', { avatarSeed: 7 })

  // Who is in each call (the brief: Game night 3 before you join, Lounge 2, Study 1, Movies empty).
  for (const [room, people] of [
    [gameNight, [maya, leo, sam]],
    [lounge, [priya, jon]],
    [study, [noor]],
  ]) {
    for (const person of people) await voiceEvent(api, webhook, 'participant_joined', room.id, person.user.id)
  }

  // A removed message in the Lounge: Jon's spam, answered by Noor, then removed by Sam (a manager).
  const spam = (
    await jon.post(`/rooms/${lounge.id}/messages`, { body: 'Cheap game keys at example.com/deals' })
  ).message
  await noor.post(`/rooms/${lounge.id}/messages`, { body: 'is that legit?', replyToId: spam.id })
  await sam.del(`/messages/${spam.id}`)
  // Rex joined Friday crew and was banned (Channel settings lists him).
  const rex = await join(api, fridayCode, 'Rex')
  await maya.post(`/channels/${friday}/members/${rex.user.id}/ban`)

  // Moderation: Priya is muted in Friday crew's calls, Jon is timed out (after their messages).
  await sam.post(`/channels/${friday}/members/${priya.user.id}/mute`, { muted: true })
  await sam.post(`/channels/${friday}/members/${jon.user.id}/time-out`, { minutes: 60 })

  // Weekend crew: Maya's channel, for the dock, the signed-in invite and the edge cases.
  const weekendChannel = (await maya.post('/channels', { name: 'Weekend crew' })).channel
  const weekend = weekendChannel.id
  const { rooms: weekendRooms } = await maya.get(`/channels/${weekend}/rooms`)
  const history = weekendRooms[0]
  const longRoom = (
    await maya.post(`/channels/${weekend}/rooms`, { name: 'Saturday tournament planning and strategy talk' })
  ).room
  // Calendar and Tasks are on here only, so their rows and screens are checked beside rooms.
  await maya.patch(`/channels/${weekend}`, { calendarEnabled: true, tasksEnabled: true })
  const weekendCode = await invite(maya, weekend, 20)
  const bart = await join(api, weekendCode, 'Bartholomew Featherstonehaugh')
  await leo.post(`/invites/${weekendCode}/accept`)
  // A report on Bart, who has a photo: the Admin page's Reports show "Remove photo".
  if ((await alex.get('/features')).files) await bart.photo('photo-cat.webp')
  await leo.post(`/channels/${weekend}/members/${bart.user.id}/report`, { reason: 'spam' })

  // Atlas team: Maya's Work channel. Work channels show real names and roles: Maya, Leo and Sam
  // gave their work profiles; Alex has none yet, so the Work join asks for it.
  await maya.put('/me/work-profile', {
    firstName: 'Maya',
    lastName: 'Collins',
    role: 'Product designer',
    timeZone: 'Europe/Istanbul',
  })
  await leo.put('/me/work-profile', {
    firstName: 'Leo',
    lastName: 'Martins',
    role: 'Engineer',
    timeZone: 'Europe/Lisbon',
  })
  await sam.put('/me/work-profile', { firstName: 'Sam', lastName: 'Reyes', timeZone: 'America/New_York' })
  // Their confirmed sign-in emails become their work emails at once; Sam shows none.
  for (const person of [maya, leo]) {
    await person.put('/me/work-email', { email: (await person.get('/me')).account.email })
  }
  const atlas = (await maya.post('/channels', { name: 'Atlas team', kind: 'work' })).channel.id
  const atlasRoom = (await maya.post(`/channels/${atlas}/rooms`, { name: 'general', voiceEnabled: false }))
    .room
  const atlasCode = await invite(maya, atlas, 20)
  await leo.post(`/invites/${atlasCode}/accept`)
  await sam.post(`/invites/${atlasCode}/accept`)
  await leo.post(`/rooms/${atlasRoom.id}/messages`, {
    body: 'Release 2.4 is on staging. Shout if anything looks off.',
  })
  await maya.post(`/rooms/${atlasRoom.id}/messages`, {
    body: 'Looks good from here. The invite card is much sharper.',
  })
  await sam.post(`/rooms/${atlasRoom.id}/messages`, {
    body: 'Same. I will do the phone pass in the morning.',
  })

  const longBodies = [
    'https://example.com/a/very/long/link/without/any/spaces/at/all/that/keeps/going/and/going/0123456789abcdef0123456789abcdef',
    'Plan for Saturday:\n1. Warm-up at 7\n2. Bracket at 8\n3. Finals around 10\n\nBring snacks.',
    'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    'This is a longer message that wraps across several lines so the reading measure and the line height of the chat column can be checked properly, at every width.',
  ]
  await bart.post(`/rooms/${longRoom.id}/messages`, { body: longBodies[0] })
  await maya.post(`/rooms/${longRoom.id}/messages`, { body: longBodies[1] })
  await bart.post(`/rooms/${longRoom.id}/messages`, { body: longBodies[2] })
  await leo.post(`/rooms/${longRoom.id}/messages`, { body: longBodies[3] })
  await maya.post(`/rooms/${longRoom.id}/messages`, {
    body: 'Rules are at https://example.com/rules (read them before Saturday).',
  })
  await voiceEvent(api, webhook, 'participant_joined', longRoom.id, bart.user.id)
  await voiceEvent(api, webhook, 'participant_joined', longRoom.id, maya.user.id)

  // Calendar meetings in Weekend crew, around now: one live, one next, one over, two side by side
  // tomorrow, one short. Alex joins the channel later and sees them all.
  const minutes = (n) => new Date(Date.now() + n * 60_000)
  const tomorrowAt = (days, hour, minute = 0) => {
    const day = new Date()
    day.setDate(day.getDate() + days)
    day.setHours(hour, minute, 0, 0)
    return day
  }
  const meeting = (who, title, start, end, invited) =>
    who.post(`/channels/${weekend}/meetings`, {
      title,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      invited,
    })
  const { meeting: draw } = await meeting(maya, 'Bracket draw', minutes(-20), minutes(25), [
    leo.user.id,
    bart.user.id,
  ])
  // Its one-time room is open: Leo is in its call (Alex, not invited, sees it locked).
  const { rooms: withMeetings } = await maya.get(`/channels/${weekend}/rooms`)
  const drawRoom = withMeetings.find((room) => room.meeting?.id === draw.id)
  if (drawRoom) await voiceEvent(api, webhook, 'participant_joined', drawRoom.id, leo.user.id)
  // Starts in 25 minutes (still before its call opens late in a full run): its room is up, its call not open yet.
  await meeting(leo, 'Warm-up games', minutes(25), minutes(85), [maya.user.id])
  await meeting(maya, 'Snack plan', minutes(-240), minutes(-195), [leo.user.id])
  await meeting(maya, 'Map vote', tomorrowAt(1, 10), tomorrowAt(1, 11), [leo.user.id, bart.user.id])
  await meeting(
    bart,
    'Saturday tournament final rehearsal with everyone',
    tomorrowAt(1, 10, 30),
    tomorrowAt(1, 11, 30),
    [maya.user.id],
  )
  // Check-in repeats every weekday.
  await leo.post(`/channels/${weekend}/meetings`, {
    title: 'Check-in',
    startsAt: tomorrowAt(2, 9).toISOString(),
    endsAt: tomorrowAt(2, 9, 15).toISOString(),
    invited: [],
    repeat: { every: 'weekday', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' },
  })

  // A long history (more than one page of 50) in Weekend crew's Lounge.
  const writers = [maya, leo, bart]
  for (let index = 1; index <= 64; index++) {
    const who = writers[index % writers.length]
    await who.post(`/rooms/${history.id}/messages`, {
      body:
        index % 5 === 0
          ? `Message ${index}: a slightly longer line about the plan for the evening.`
          : `Message ${index}`,
    })
  }

  // Book club: Leo's channel with no rooms left (the "no rooms yet" state).
  const bookClub = (await leo.post('/channels', { name: 'Book club' })).channel.id
  const { rooms: bookRooms } = await leo.get(`/channels/${bookClub}/rooms`)
  for (const room of bookRooms) await leo.del(`/rooms/${room.id}`)

  // Jo is only in Friday crew, to be removed from it (the "kicked" state).
  const jo = await join(api, fridayCode, 'Jo')

  // Robin signed up without an invite and has not confirmed the email: no channel, none to create.
  const robin = new Client(api)
  robin.user = (
    await robin.post('/auth/sign-up', {
      nickname: 'Robin',
      email: 'robin@example.com',
      password: 'a strong password',
    })
  ).user

  return {
    alex,
    maya,
    leo,
    sam,
    jo,
    robin,
    jon,
    priya,
    noor,
    bart,
    friday,
    fridayCode,
    weekend,
    weekendCode,
    atlas,
    atlasCode,
    bookClub,
    rooms: { lounge, gameNight, study, movies, news, history, longRoom, atlasRoom },
  }
}
