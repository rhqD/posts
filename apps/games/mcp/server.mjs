import {serve} from './protocol.mjs'

import {options} from './hot.mjs'

const opts=options(process.argv.slice(2))
await serve(opts.flags,opts)
