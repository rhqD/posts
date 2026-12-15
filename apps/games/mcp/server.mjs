import {serve} from './protocol.mjs'

await serve(process.argv.slice(2))
