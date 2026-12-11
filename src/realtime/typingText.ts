/** "Maya is typing", "Maya and Leo are typing", "Maya, Leo and Sam are typing", "Several people are typing". */
export function typingText(names: string[]): string | null {
  if (names.length === 0) return null
  if (names.length === 1) return `${names[0]} is typing`
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing`
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]} are typing`
  return 'Several people are typing'
}
