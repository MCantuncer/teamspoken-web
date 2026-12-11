/** True in `vite --mode demo` (pnpm dev:demo): the call is played by src/dev/demoCall.ts. */
declare const __DEMO_CALL__: boolean

/**
 * Document Picture-in-Picture: a small window of the page's own that stays above other windows
 * (Chrome, Edge, Opera, Firefox). TypeScript's DOM library does not describe it yet.
 */
interface DocumentPictureInPicture {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>
}

interface Window {
  documentPictureInPicture?: DocumentPictureInPicture
}
