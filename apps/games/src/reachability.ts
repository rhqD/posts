import {gridWidth as width} from './scale'

// Only expensive searches ask for a component. Start inside the destination:
// a walled town normally takes a few hundred cells to rule out. A legal
// diagonal always has both orthogonal neighbours, so four-way connectivity
// is exact. The map has a blocked border on every side.
class Regions {
 private readonly labels=new Uint8Array(width*width)
 private count=0
 private revision=-1
 private readonly stack:number[]=[]
 private readonly runs:number[]=[]

 // A completed label also proves that every unlabelled cell is outside it.
 separate(grid:Uint8Array,rev:number,start:number,goal:number,budget:number){
   if(this.revision!==rev){
     if(!budget)return false
     if(this.count)this.labels.fill(0)
     this.count=0
     this.revision=rev
   }
   const labels=this.labels
   if(labels[start]||labels[goal])return labels[start]!==labels[goal]
   if(!budget)return false
   if(this.count===255){labels.fill(0);this.count=0}
   const tag=this.count+1,stack=this.stack,runs=this.runs
   runs.length=0
   stack.push(goal)
   while(stack.length){
     const k=stack.pop()!
     if(labels[k])continue
     let left=k,right=k+1
     while(!grid[left-1])left--
     while(!grid[right])right++
     // In open country the real path is usually found long before a
     // flood would finish. Discard partial marks and keep searching.
     budget-=right-left
     if(budget<0||start>=left&&start<right){
       for(let i=0;i<runs.length;i+=2)labels.fill(0,runs[i],runs[i+1])
       stack.length=0
       return false
     }
     labels.fill(tag,left,right)
     runs.push(left,right)
     // Only enqueue the beginning of each open run in the adjacent rows.
     for(let dy=-width;dy<=width;dy+=width*2){
       let open=false
       for(let i=left+dy;i<right+dy;i++){
         if(grid[i]||labels[i]){open=false;continue}
         if(!open)stack.push(i)
         open=true
       }
     }
   }
   this.count=tag
   return true
 }
}

// Gate permissions are specific to a movement grid. This memo only rejects
// impossible paths and never chooses a route, so no snapshot state is needed.
const regions=new WeakMap<Uint8Array,Regions>()
export function disconnected(grid:Uint8Array,rev:number,start:number,goal:number,budget=0){
 if(grid[start]!==0||grid[goal]!==0)return true
 let index=regions.get(grid)
 if(!index&&budget){index=new Regions();regions.set(grid,index)}
 return index?.separate(grid,rev,start,goal,budget)??false
}
