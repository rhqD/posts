import * as T from 'three';

// Draw opaque units after scenery (stencil 0), then the hidden parts of
// people on foot before those of larger units. Each pixel can be tinted
// once, even if many bodies overlap behind one tree.
export const largeUnit=1,footUnit=2;
export type Priority=typeof largeUnit|typeof footUnit;

export function markUnit<M extends T.Material>(mat:M,priority:Priority){
 mat.stencilWrite=true;
 mat.stencilRef=priority;
 mat.stencilZPass=T.ReplaceStencilOp;
 return mat
}

export const veilColors=[0xffcc61,0x67ebbb,0xff6354] as const;
export function silhouette(color:number,priority:Priority){
 return markUnit(new T.MeshBasicMaterial({
   color,transparent:true,opacity:.32,fog:false,depthWrite:false,
   depthFunc:T.GreaterDepth,stencilFunc:T.GreaterStencilFunc
 }),priority)
}

// The overlay borrows all geometry, pose and per-instance data from its
// parent. It never casts a second shadow or runs a second animation update.
export function overlay(source:T.InstancedMesh,paint:T.MeshBasicMaterial){
 const layer=new T.InstancedMesh(source.geometry,paint,0);
 layer.instanceMatrix=source.instanceMatrix;
 layer.frustumCulled=false;
 layer.renderOrder=5-paint.stencilRef;
 source.renderOrder=1;
 source.add(layer);
 return layer
}
