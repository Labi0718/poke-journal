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

const formCache=new Map();
async function formData(id){
 if(!formCache.has(id))formCache.set(id,(async()=>{
 const get=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('FORM_API');return r.json()};
 const species=await get('https://pokeapi.co/api/v2/pokemon-species/'+id);
 const groups=await Promise.allSettled(species.varieties.map(async v=>{
 const p=await get(v.pokemon.url), a=p.sprites?.other?.['official-artwork']||{};
 return [['front_default',false,false],['front_shiny',true,false],['front_female',false,true],['front_shiny_female',true,true]].filter(([k])=>a[k]).map(([k,shiny,female])=>({id,formId:p.id,shiny,female,image:a[k],name:p.name}));
 }));
 return groups.flatMap(g=>g.status==='fulfilled'?g.value:[]);
 })().catch(e=>{formCache.delete(id);throw e}));
 return formCache.get(id);
}
function descriptor(source){
 const c=document.createElement('canvas');c.width=c.height=96;
 const ctx=c.getContext('2d',{willReadFrequently:true});
 const w=source.naturalWidth||source.videoWidth||source.width,h=source.naturalHeight||source.videoHeight||source.height;
 ctx.drawImage(source,0,0,w,h,0,0,96,96);
 const p=ctx.getImageData(0,0,96,96).data, mask=new Uint8Array(9216), corners=[0,95,9120,9215].map(i=>[p[i*4],p[i*4+1],p[i*4+2]]);
 let x0=96,y0=96,x1=-1,y1=-1;
 for(let i=0;i<9216;i++){let j=i*4,r=p[j],g=p[j+1],b=p[j+2];if(p[j+3]<100||corners.some(a=>Math.hypot(r-a[0],g-a[1],b-a[2])<32)&&p[3]>200)continue;mask[i]=1;let x=i%96,y=i/96|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
 if(x1-x0<5||y1-y0<5)return null;
 const hist=new Float32Array(64), shape=new Float32Array(36), color=new Float32Array(108), counts=new Float32Array(36);let n=0;
 for(let i=0;i<9216;i++)if(mask[i]){let j=i*4,r=p[j]/255,g=p[j+1]/255,b=p[j+2]/255;let x=Math.min(5,Math.floor((i%96-x0)*6/(x1-x0+1))),y=Math.min(5,Math.floor(((i/96|0)-y0)*6/(y1-y0+1))),k=y*6+x;hist[(Math.min(3,r*4|0)*4+Math.min(3,g*4|0))*4+Math.min(3,b*4|0)]++;shape[k]++;counts[k]++;color[k*3]+=r;color[k*3+1]+=g;color[k*3+2]+=b;n++}
 if(n<80)return null;
 for(let i=0;i<64;i++)hist[i]/=n;
 for(let k=0;k<36;k++){shape[k]=Math.min(1,shape[k]*36/((x1-x0+1)*(y1-y0+1)));for(let j=0;j<3;j++)color[k*3+j]/=counts[k]||1}
 return {hist,shape,color};
}
function similarity(a,b){
 let h=0,s=0,c=0,n=0;for(let i=0;i<64;i++)h+=Math.min(a.hist[i],b.hist[i]);
 for(let i=0;i<36;i++){s+=Math.abs(a.shape[i]-b.shape[i]);let w=Math.min(a.shape[i],b.shape[i]);n+=w;for(let j=0;j<3;j++)c+=w*Math.abs(a.color[i*3+j]-b.color[i*3+j])}
 return .45*h+.25*(1-s/36)+.30*(1-c/(3*(n||1)));
}
async function identifyForm(source,best){
 const a=descriptor(source);if(!a)return {...best,formUncertain:true};
 try{
 const forms=await formData(best.id);
 const ranked=(await Promise.all(forms.map(async f=>{try{const im=new Image();im.crossOrigin='anonymous';im.src=f.image;await im.decode();const b=descriptor(im);return b?{...f,formScore:similarity(a,b)}:null}catch{return null}}))).filter(Boolean).sort((a,b)=>b.formScore-a.formScore);
 const top=ranked[0],next=ranked[1];
 if(!top||top.formScore<.65||(next&&top.formScore-next.formScore<.045))return {...best,formUncertain:true};
 return {...best,...top};
 }catch{return {...best,formUncertain:true}}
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
 return [await identifyForm(source,best)];
 }finally{busy=false}
}
return {load,match};
})();
