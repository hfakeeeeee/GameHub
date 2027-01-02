// One small file with every model: pictures as WebP, shapes packed with meshopt.
import {NodeIO,Document} from "@gltf-transform/core";import {ALL_EXTENSIONS} from "@gltf-transform/extensions";
import {mergeDocuments,meshopt,textureCompress,unpartition,prune,dedup,weld} from "@gltf-transform/functions";import {MeshoptEncoder} from "meshoptimizer";import sharp from "sharp";import fs from "fs";
await MeshoptEncoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({"meshopt.encoder":MeshoptEncoder});
const skip=new Set((process.argv[4]||"").split(","));
const d=new Document();const scene=d.createScene("all");
for(const f of fs.readdirSync(process.argv[2]).filter(f=>f.endsWith(".glb")&&!skip.has(f.slice(0,-4)))){const s=await io.read(process.argv[2]+"/"+f);const before=new Set(d.getRoot().listNodes());mergeDocuments(d,s);
  for(const n of d.getRoot().listNodes())if(!before.has(n)&&n.getMesh()){n.setName(f.slice(0,-4));scene.addChild(n)}}
for(const s of d.getRoot().listScenes())if(s!==scene)s.dispose();
for(const m of d.getRoot().listMeshes())for(const p of m.listPrimitives()){const u=p.getAttribute("TEXCOORD_0"),a=u.getArray();for(let i=0;i<a.length;i++)a[i]=Math.min(1,Math.max(0,a[i]))}
await d.transform(prune(),weld(),textureCompress({encoder:sharp,targetFormat:"webp",quality:80,effort:6}),meshopt({encoder:MeshoptEncoder,level:"high",quantizePosition:13,quantizeNormal:8,quantizeTexcoord:11}),unpartition());
await io.write(process.argv[3],d);
let t=0;for(const x of d.getRoot().listTextures())t+=x.getImage().byteLength;
console.log(d.getRoot().listMeshes().length,"models",fs.statSync(process.argv[3]).size>>10,"KB, pictures",t>>10,"KB");
