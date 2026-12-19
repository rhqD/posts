// All seats trade against the same book. Gold (stock slot 2) is currency only.
export const lot=100
export const feePercent=(level:number)=>30-5*(Math.max(1,Math.min(4,level))-1)
const slot=(i:number)=>i===3?2:i
export class Market {
 readonly base=[115,100,130]
 restore(prices:number[]){
   if(!Array.isArray(prices)||prices.length!==3||!prices.every(n=>Number.isSafeInteger(n)&&n>=20&&n<=9999))throw new Error('Invalid market')
   this.base.splice(0,3,...prices)
 }
 quote(i:number,level:number){
   const base=this.base[slot(i)],fee=feePercent(level)
   // Apply the spread before rounding, including half-gold prices.
   return {buy:Math.round(base*(100+fee)/100),sell:Math.round(base*(100-fee)/100)}
 }
 prices(level:number){
   return {lot,feePercent:feePercent(level),food:this.quote(0,level),wood:this.quote(1,level),stone:this.quote(3,level)}
 }
 settle(i:number,buy:boolean){
   const k=slot(i)
   this.base[k]=Math.max(20,Math.min(9999,this.base[k]+(buy?2:-2)))
 }
}
