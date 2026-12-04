import { join } from 'node:path'

/** In screenshot mode (see ../screenshotmode.ts), a path inside the demo that stands in for one of the user's own folders. */
export function demoDir(...parts: string[]): string | null {
  return process.env.RD_SCREENSHOTS && process.env.RD_DEMO ? join(process.env.RD_DEMO, ...parts) : null
}
