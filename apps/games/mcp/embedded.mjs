// Source-tree tools stay on the local rules. The distribution build replaces
// this adapter with a compressed fallback and a pinned public key.
import {createRuntime} from './runtime.mjs'
export const fallback=createRuntime
export const embedded=null
export const publicKey=null
