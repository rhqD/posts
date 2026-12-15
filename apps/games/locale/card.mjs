// Optional art export. The checked-in cover keeps npm run build independent of Chrome.
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1200,height:630}})
  await page.goto(new URL('./card.html',import.meta.url).href)
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:fileURLToPath(new URL('./share.jpg',import.meta.url)),quality:92})
}finally{await browser.close()}
