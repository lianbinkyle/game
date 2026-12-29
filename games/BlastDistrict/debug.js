window.requestAnimationFrame=()=>{}
window.advance=(t,render=true)=>{while(t>0){let dt=Math.min(t,1/60);step(dt);t-=dt};if(render){dirty=true;draw(last)};return [clock,targets.map(b=>b.gone?'*':b.falling?'...':b.health),obstructions.length,cars.map(c=>[c.car.position.x,c.car.position.z]),win,blocks.length,fx.length]}
window.aimWorld=(x,y,z)=>{let p=V(x,y,z).project(camera);return [(1+p.x)*W/2,(1-p.y)*H/2]}
window.blockedPoints=()=>obstructions.map(ob=>aimWorld(...ob.pos.toArray()))
window.cam=(angle,up,d)=>{yawGoal=angle;elGoal=up;zoomGoal=d;positionCamera(0,true);dirty=true;draw(last)}
window.dbg={targets,cans,cars,blocks,reset,shoot,updateAim,hitTest,renderer,world}
