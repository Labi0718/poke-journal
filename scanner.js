// Pokemon species classifiers. No reference image matching or image uploads.
window.PJScanner=(()=>{
let ready, busy=false;
const base=new URL('./models/',document.baseURI);
const json=async f=>{const r=await fetch(new URL(f,base));if(!r.ok)throw Error(f);return r.json()};
async function load(progress=()=>{}){
 if(!ready)ready=(async()=>{
 const ort=await import('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/ort.wasm.min.mjs');
 ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/';
 ort.env.wasm.numThreads=1;
 const [v,d]=await Promise.all([json('vit.json'),json('pokemon_labels.json')]);
 const opts={executionProviders:['wasm'],graphOptimizationLevel:'all'};
 progress(0,2);
 const main=await ort.InferenceSession.create(new URL('vit.onnx',base).href,opts);
 progress(1,2);
 const aux=await ort.InferenceSession.create(new URL('pokemon_classifier.onnx',base).href,opts);
 progress(2,2);
 return {ort,main,aux,v,d};
 })().catch(e=>{ready=null;throw e});
 return ready;
}
function pixels(source,zoom){
 const w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height;
 if(!w||!h)throw Error('EMPTY_IMAGE');
 const c=document.createElement('canvas');c.width=c.height=224;
 const ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,224,224);
 const sw=w*zoom,sh=h*zoom;
 ctx.drawImage(source,(w-sw)/2,(h-sh)/2,sw,sh,0,0,224,224);
 return ctx.getImageData(0,0,224,224).data;
}
async function predict(ort,s,p,mean,std){
 const n=224*224,a=new Float32Array(n*3);
 for(let k=0;k<3;k++)for(let i=0;i<n;i++)a[k*n+i]=(p[4*i+k]/255-mean[k])/std[k];
 const out=await s.run({[s.inputNames[0]]:new ort.Tensor('float32',a,[1,3,224,224])});
 const x=Array.from(out[s.outputNames[0]].data);
 const max=Math.max(...x),sum=x.reduce((a,b)=>a+Math.exp(b-max),0);
 return x.map(v=>Math.exp(v-max)/sum);
}
async function match(source){
 if(busy)return null;busy=true;
 try{
 const {ort,main,aux,v,d}=await load();
 const scores=new Float32Array(1025),extra=new Float32Array(151),views=[];
 for(const zoom of [1,.65]){
 const p=pixels(source,zoom);
 const a=await predict(ort,main,p,v.processor.image_mean,v.processor.image_std);
 const b=await predict(ort,aux,p,[.485,.456,.406],[.229,.224,.225]);
 views.push(a); a.forEach((s,i)=>{scores[i]=Math.max(scores[i],s)});
 b.forEach((s,i)=>{const id=d[i]?.id;if(id>=1&&id<=151)extra[id-1]=Math.max(extra[id-1],s)});
 }
 // Auxiliary model only reranks species already supported by the full model.
 const ranked=Array.from(scores,(s,i)=>({id:i+1,score:i<151?s*(.8+.4*extra[i]):s}));
 ranked.sort((a,b)=>b.score-a.score);
 const best=ranked[0], second=ranked[1], i=best.id-1;
 const peak=scores[i], support=views.filter(a=>a[i]>=.20 && a[i]>=Math.max(...a)*.8).length;
 // Conservative rejection of unknown inputs; thresholds require real-world calibration.
 if(peak<.70 || best.score-second.score<.25 || support<2) return null;
 if(i<151 && extra[i]<.35 && peak<.90) return null;
 return [best];
 }finally{busy=false}
}
return {load,match};
})();
