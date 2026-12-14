// Pin the foot of the flag to the destination in both minimap projections.
export function drawRally(c:CanvasRenderingContext2D,x:number,y:number,diamond=false){
 c.save();c.translate(x,y);
 if(diamond)c.transform(1,-1,1,1,0,0);
 c.lineJoin='round';c.lineCap='round';
 c.beginPath();c.moveTo(0,1);c.lineTo(0,-26);c.lineTo(19,-20);c.lineTo(0,-12);
 c.strokeStyle='#172332';c.lineWidth=8;c.stroke();
 c.fillStyle='#ffce4b';c.fill();c.strokeStyle='#fff2bd';c.lineWidth=3;c.stroke();
 c.restore()
}
