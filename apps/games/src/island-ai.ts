import {beaches} from './geography'
import {catalogue,dist,Person,Point,Settlement,Site} from './settlement'
import {civilian,vessel,warship,Role,roles,navalCounter,fleetLine} from './roster'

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
 if(side.canSee){
   // Walk a builder to a public shore before searching for dock plots.
   const bank={x:p.x+Math.sign(hall.x)*3,z:p.z+9}
   const scout=side.active.find(u=>u.role==='worker'&&u.job==='move'&&u.destination&&dist(u.destination,bank)<3)
   if(scout)return
   if(!side.canSee(bank)||dist(worker,bank)>6&&!side.active.some(u=>u.role==='worker'&&dist(u,bank)<6)){
     side.orders([worker],bank)
     return
   }
 }
 for(const dz of [9,-9,14,-14,20,-20,26,-26,32,-32]){
   for(let dx=-30;dx<=30;dx++){
     const x=p.x+dx,z=p.z+dz
     if(side.vacant('dock',x,z)&&side.build('dock',x,z,0,[worker]))return
   }
 }
}
export function trainTransport(side:Settlement,port:Site){
 if(side.units.some(u=>u.role==='transport'))return false
 if(!port.queue&&!port.upgrade)side.recruit(port,'transport')
 return true
}

// Only observed ships influence counters. Use a public beach as the fallback
// destination, never an unseen dock. Fleet size grows with the age.
export function navy(side:Settlement,port:Site,hall:Site,victim:Point,contacts:Person[],size:number){
 const ships=side.active.filter(u=>warship(u.role))
 const enemy=contacts.filter(u=>warship(u.role))
 const transport=side.active.find(u=>u.role==='transport'&&side.garrison(u).length)
 const destination=beach(victim)
 for(const ship of ships){
   if(ship.job!=='idle'||ship.command||ship.chasing)continue
   const best=enemy.filter(e=>dist(e,ship)<22).sort((a,b)=>{
     const score=(e:Person)=>dist(e,ship)-(navalCounter(ship.role)===e.role?7:0)
     return score(a)-score(b)
   })[0]
   if(best){side.resetOrders(ship);ship.command=best.id;continue}
   const goal=transport?.moving&&transport.destination?transport.destination:destination
   if(dist(ship,goal)>6)side.orders([ship],goal,undefined,'advance')
 }
 if(port.queue||port.upgrade||side.age<2)return
 const canPay=(r:Role)=>!side.short(side.fee(r))&&side.stock[1]>=side.fee(r)[1]+35
 const count=(r:Role)=>ships.filter(u=>u.role===r).length
 if(ships.length<size&&side.units.length+side.reserved<side.capacity){
   const choices:Role[]=['galley','fireship','demolition','cannonship']
   const score=(r:Role)=> (r==='demolition'?-2:r==='cannonship'?2.5:r==='galley'?1:0)
     +Math.min(5,enemy.filter(t=>t.role===navalCounter(r)).length*3)-count(r)*2
   const choice=choices.filter(r=>roles[r].age<=side.age&&canPay(r)&&
      (r!=='demolition'||enemy.some(e=>e.role==='fireship')||enemy.length>=3))
     .sort((a,b)=>score(b)-score(a))[0]
   if(choice&&side.recruit(port,choice))return
 }
 if(side.age>=3&&side.stock[1]>210&&side.stock[2]>160&&!hall.upgrade){
   for(const ship of ships){
     const id=fleetLine(ship.role)+(side.rank(ship.role)+1)
     if(side.startTopic(port,id))return
   }
 }
}

// All state lives in ordinary orders and garrisons, so reloading or replaying
// a match mid-voyage needs no separate AI timers or hidden transport.
export function expedition(side:Settlement,hall:Site,enemy:Point|Site,size:number){
 const force=side.active.filter(u=>!civilian(u.role)&&!vessel(u.role))
 const arrived=force.filter(u=>!u.boarding&&!u.command&&!u.march&&u.job==='idle'&&!side.paths.across(u,enemy))
 if(arrived.length){
   side.orders(arrived,enemy,undefined,'advance')
   // Keep the formation, but give duel landings the same objective as a
   // land raid, even when no formation slot was reachable. Online bots
   // only have a scout coordinate, never a hidden target ID.
   if(!side.players&&'kind'in enemy)for(const u of arrived)u.command=enemy.id
 }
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
