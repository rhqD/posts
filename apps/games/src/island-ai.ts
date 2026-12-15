import {beaches} from './geography'
import {catalogue,dist,Person,Point,Settlement,Site} from './settlement'
import {civilian,vessel} from './roster'

// The roads end on clear beaches. Use one as a rendezvous and keep its
// shoreline free of the dock footprint so passengers can actually board.
function beach(town:Point){
 const coasts=beaches.map(({left,right,z})=>({x:town.x<0?left:right,z}))
   .filter(p=>Math.abs(p.x)>70)
 return coasts.sort((a,b)=>dist(a,town)-dist(b,town))[0]
}
export function buildPort(side:Settlement,hall:Site,worker:Person){
 if(side.short(catalogue.dock.cost))return
 const p=beach(hall)
 for(const dz of [9,-9,14,-14,20,-20,26,-26,32,-32]){
   for(let dx=-30;dx<=30;dx++){
     const x=p.x+dx,z=p.z+dz
     if(!side.placement('dock',x,z,0).reason&&side.build('dock',x,z,0,[worker]))return
   }
 }
}
export function trainTransport(side:Settlement,port:Site){
 if(side.units.some(u=>u.role==='transport'))return false
 if(!port.queue&&!port.upgrade)side.recruit(port,'transport')
 return true
}

// All state lives in ordinary orders and garrisons, so reloading or replaying
// a match mid-voyage needs no separate AI timers or hidden transport.
export function expedition(side:Settlement,hall:Site,enemy:Site,size:number){
 const force=side.active.filter(u=>!civilian(u.role)&&!vessel(u.role))
 const arrived=force.filter(u=>!u.boarding&&!u.command&&!u.march&&u.job==='idle'&&!side.paths.across(u,enemy))
 if(arrived.length)side.orders(arrived,enemy,undefined,'advance')
 const ship=side.active.find(u=>u.role==='transport')
 if(!ship||ship.job!=='idle'||force.some(u=>u.boarding===ship.id))return false
 if(side.garrison(ship).length){
   side.orders([ship],beach(enemy))
   return false
 }
 const port=beach(hall)
 if(dist(ship,port)>4){
   side.orders([ship],port)
   return false
 }
 if(size<=0)return false
 const troops=force.filter(u=>!u.boarding&&!u.command&&side.paths.across(u,enemy))
 return side.board(troops.slice(0,Math.min(10,size)),ship)>0
}
