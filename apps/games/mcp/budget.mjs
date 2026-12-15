import {Tiktoken} from 'js-tiktoken/lite'
import o200k from 'js-tiktoken/ranks/o200k_base'

// Initialize once, before opening any socket. Only observations spend time encoding.
// Treat special-token spellings in player-supplied text as ordinary input.
const encoder=new Tiktoken(o200k)
export const tokens=value=>encoder.encode(JSON.stringify(value),[],[]).length

// Estimate a prefix one item at a time. Always verify the final serialized
// envelope (including pagination metadata), since token boundaries can move.
export function fitRows(rows,wrap,maxTokens){
  const empty=wrap([])
  let cost=tokens(empty)
  if(cost>maxTokens)throw Error('预算不足，请增大 maxTokens')
  let n=0
  for(const row of rows){
    cost+=tokens(row)+1
    if(cost>maxTokens+8)break
    n++
  }
  for(;n>0;n--){
    const page=wrap(rows.slice(0,n))
    if(tokens(page)<=maxTokens)return page
  }
  if(rows.length)throw Error('一条记录超出预算，请增大 maxTokens')
  return empty
}

export function fitPage({items,total},offset,maxTokens,header={}){
  return fitRows(items,rows=>({...header,total,items:rows,
    nextOffset:offset+rows.length<total?offset+rows.length:null}),maxTokens)
}
