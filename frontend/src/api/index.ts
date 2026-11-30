import { liveClient } from './client'

/** PokeSurfers requires an account; there is no offline fallback. */
export const api = liveClient
export { liveClient }
