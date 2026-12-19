// 仅供本机浏览器测试。邮箱代表测试身份，不保存密码、不发送邮件。
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHmac,randomUUID} from 'node:crypto';
import {once} from 'node:events';

const assets=/^((index|play)\.html|game\.css|(audio|equipment|battle|render|runner|assets|menus|controls|sw|cloud|cloud-menu|vendor\/supabase)\.js|art\/[\w-]+\.webp)$/;
const types={html:'text/html',js:'application/javascript',css:'text/css',webp:'image/webp'};
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');

export async function startMock(){
  const users=new Map(),tokens=new Map(),refresh=new Map(),saves=new Map();
  function session(user){
    const iat=Math.floor(Date.now()/1000),exp=iat+3600,refresh_token=randomUUID();
    const claims={sub:user.id,email:user.email,aud:user.aud,role:user.role,session_id:randomUUID(),iat,exp};
    const payload=encode({typ:'JWT',alg:'HS256'})+'.'+encode(claims);
    const access_token=payload+'.'+createHmac('sha256','rift85-test-only').update(payload).digest('base64url');
    tokens.set(access_token,user);
    refresh.set(refresh_token,user);
    return {user,access_token,refresh_token,token_type:'bearer',expires_in:3600,expires_at:exp};
  }
  const server=createServer(async(req,res)=>{
    function json(value,status=200){
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(value));
    }
    try{
      const {pathname,searchParams}=new URL(req.url,origin);
      if(req.method==='GET' && pathname.startsWith('/rift85/')){
        const file=pathname.slice('/rift85/'.length)||'index.html';
        const config='window.RIFT85_CLOUD='+JSON.stringify({url:origin,publishableKey:'sb_publishable_test'})+';';
        if(file==='cloud-config.js'){
          res.writeHead(200,{'Content-Type':types.js});
          return res.end(config);
        }
        if(!assets.test(file)) return json({},404);
        let content=await readFile(new URL('../'+file,import.meta.url));
        if(file==='play.html'){
          const html=content.toString().replace(/window\.RIFT85_CLOUD=\{[^}]+\};/,()=>config);
          if(!html.includes(config)) return json({},500);
          content=Buffer.from(html);
        }
        res.writeHead(200,{'Content-Type':types[file.split('.').pop()],'Content-Length':content.length});
        return res.end(content);
      }
      let raw='';
      req.setEncoding('utf8');
      for await(const part of req){
        raw+=part;
        if(raw.length>100000) return json({},413);
      }
      const body=JSON.parse(raw||'{}');
      const token=req.headers.authorization?.replace(/^Bearer /,'');
      if(pathname==='/auth/v1/recover') return json({});
      if(pathname==='/auth/v1/token' && searchParams.get('grant_type')==='refresh_token'){
        const user=refresh.get(body.refresh_token);
        return user?json(session(user)):json({message:'Invalid refresh token'},400);
      }
      if(pathname==='/auth/v1/signup' || pathname==='/auth/v1/token'){
        const email=body.email?.trim().toLowerCase();
        if(!email || !body.password) return json({message:'Invalid login credentials'},400);
        if(!users.has(email)) users.set(email,{id:randomUUID(),email,aud:'authenticated',role:'authenticated',
          user_metadata:{},app_metadata:{provider:'email'},identities:[]});
        const user=users.get(email);
        if(pathname==='/auth/v1/signup') return json(user);
        return json(session(user));
      }
      const user=tokens.get(token);
      if(!user) return json({message:'Unauthorized'},401);
      if(pathname==='/auth/v1/user') return json(user);
      if(pathname==='/auth/v1/logout'){
        tokens.delete(token);
        res.writeHead(204);
        return res.end();
      }
      if(body.p_account!==user.id) return json({code:'42501',message:'Account mismatch'},403);
      const current=saves.get(user.id)??{revision:0,profile:null,updated_at:null};
      if(pathname==='/rest/v1/rpc/rift85_read') return json(current);
      if(pathname==='/rest/v1/rpc/rift85_write'){
        if(body.p_expected!==current.revision) return json({...current,conflict:true});
        const next={revision:current.revision+1,profile:body.p_profile,updated_at:new Date().toISOString()};
        saves.set(user.id,next);
        return json(next);
      }
      json({},404);
    }catch(error){
      json({},error.code==='ENOENT'?404:400);
    }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  return {url:origin+'/rift85/',close:()=>new Promise(resolve=>{
    server.close(resolve);
    server.closeAllConnections();
  })};
}
