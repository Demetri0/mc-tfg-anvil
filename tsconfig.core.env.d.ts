// The one host global src/lib/core may use (md5.ts); everything else in core is plain ES2023.
// It lives outside src/ so it never meets lib.dom in tsconfig.app.json.
declare class TextEncoder {
  encode(input?: string): Uint8Array
}
