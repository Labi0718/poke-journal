/* Poké Journal: GitHub Gist storage (used when config.js PJ_SERVER is empty).
   Trainer name = display name, password field = GitHub token with Gist read/write. */
(function(){
  const API='https://api.github.com', DESC='Poke Journal data (do not edit)', PREFIX='poke-journal-', SHARD=700000;
  let token='', gistId='', files=[], data=null, timer=null, waiters=[], dirty=false, running=Promise.resolve();
  async function gh(path,opt={}){
    const r=await fetch(API+path,{...opt,cache:'no-store',headers:{'Accept':'application/vnd.github+json','Authorization':'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28',...(opt.body?{'Content-Type':'application/json'}:{})}});
    if(!r.ok)throw Error(String(r.status));
    return r.status===204?null:r.json();
  }
  async function findGist(){
    const cached=localStorage.getItem('pjGistId');
    if(cached){try{const g=await gh('/gists/'+cached);if(g.description===DESC)return g}catch(e){if(e.message==='401')throw e}}
    for(let page=1;page<=10;page++){
      const list=await gh('/gists?per_page=100&page='+page);
      const hit=list.find(g=>g.description===DESC);
      if(hit)return gh('/gists/'+hit.id);
      if(list.length<100)break;
    }
    return gh('/gists',{method:'POST',body:JSON.stringify({description:DESC,public:false,files:{[PREFIX+'0.json']:{content:'{}'}}})});
  }
  async function readFile(f){
    if(!f.truncated&&typeof f.content==='string')return f.content;
    const r=await fetch(f.raw_url,{cache:'no-store'});if(!r.ok)throw Error(String(r.status));return r.text();
  }
  async function load(){
    const g=await findGist();gistId=g.id;localStorage.setItem('pjGistId',gistId);
    files=Object.keys(g.files).filter(n=>n.startsWith(PREFIX)).sort();
    data={};
    for(const n of files){const t=await readFile(g.files[n]);Object.assign(data,JSON.parse(t||'{}'))}
    return g;
  }
  function shards(){
    const out=[];let cur={},size=0;
    for(const [k,v] of Object.entries(data)){
      const len=k.length+v.length+8;
      if(size&&size+len>SHARD){out.push(cur);cur={};size=0}
      cur[k]=v;size+=len;
    }
    out.push(cur);return out;
  }
  async function flush(){
    timer=null;if(!dirty){waiters.splice(0).forEach(w=>w.ok());return}
    dirty=false;const mine=waiters.splice(0);
    try{
      const parts=shards(),body={};
      parts.forEach((p,i)=>body[PREFIX+i+'.json']={content:JSON.stringify(p)});
      for(const n of files)if(!(n in body))body[n]=null;
      await gh('/gists/'+gistId,{method:'PATCH',body:JSON.stringify({files:body})});
      files=Object.keys(body).filter(n=>body[n]);
      mine.forEach(w=>w.ok());
    }catch(e){dirty=true;mine.forEach(w=>w.fail(e))}
  }
  function schedule(){return new Promise((ok,fail)=>{waiters.push({ok,fail});clearTimeout(timer);timer=setTimeout(()=>{running=running.then(flush)},1500)})}
  async function me(){
    const u=await gh('/user');
    return {uid:u.id,name:localStorage.getItem('pjTrainerName')||u.login};
  }
  window.addEventListener('pagehide',()=>{if(dirty&&timer){clearTimeout(timer);running=running.then(flush)}});
  window.PJGist={
    async request(path,body,tok){
      token=tok;
      if(path==='/auth/login'||path==='/auth/register'){
        token=body.password.trim();const u=await me();
        localStorage.setItem('pjTrainerName',body.name);
        return {token,user:{uid:u.uid,name:body.name}};
      }
      if(path==='/me')return me();
      if(path==='/logout'){data=null;gistId='';localStorage.removeItem('pjGistId');return {ok:true}}
      if(path==='/journal'&&body===undefined){await load();return {...data}}
      if(path==='/journal'){
        if(!data)await load();
        for(const k of body.deletes)delete data[k];
        Object.assign(data,body.changes);dirty=true;
        await schedule();return {ok:true};
      }
      throw Error('404');
    }
  };
})();
