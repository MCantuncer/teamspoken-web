const KEY = 'teamspoken.lastRoom'

export const lastRoomId = () => localStorage.getItem(KEY)
export const rememberRoom = (id: string) => localStorage.setItem(KEY, id)
