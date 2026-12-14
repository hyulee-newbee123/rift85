// 离线回归测试。把本文件和 setup.sql 复制到空目录，在那里执行
// npm install --no-save @electric-sql/pglite@0.6.3 && node check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const sql=readFileSync(new URL('setup.sql',import.meta.url),'utf8');
const db=new PGlite();
const a='11111111-1111-1111-1111-111111111111', b='22222222-2222-2222-2222-222222222222';
const empty={revision:0,profile:null,updated_at:null};
const profile={gold:12800,runs:0,shards:0,book:{},talents:[0,0,0],gear:Array.from({length:12},(_,i)=>173+i)};
const login=id=>db.query("select set_config('request.jwt.claim.sub', $1, false)",[id]);
const read=async id=>(await db.query('select public.rift85_read($1) as data',[id])).rows[0].data;
const write=async (id,rev,p)=>(await db.query('select public.rift85_write($1,$2,$3) as data',[id,rev,p])).rows[0].data;
try{
  // 只在内存数据库中模拟 Supabase 身份。包含旧项目可能存在的默认授权。
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth to authenticated;
    grant usage on schema public to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    insert into auth.users values ('${a}'),('${b}');
  `);
  await db.exec(sql);
  await db.exec('set role anon');
  await assert.rejects(read(a),{code:'42501'});
  await assert.rejects(write(a,0,profile),{code:'42501'});
  await db.exec('set role authenticated');
  await assert.rejects(read(a),{code:'42501'});
  await login(a);
  assert.deepEqual(await read(a),empty);
  assert.deepEqual(await write(a,1,profile),{...empty,conflict:true});
  const first=await write(a,0,profile);
  assert.ok(Number.isFinite(Date.parse(first.updated_at)));
  assert.deepEqual(first,{profile,revision:1,updated_at:first.updated_at});
  assert.deepEqual(await write(a,0,profile),{...first,conflict:true});
  const latest=await write(a,1,{...profile,runs:1});
  assert.equal(latest.revision,2);
  assert.equal(latest.profile.runs,1);
  assert.deepEqual(await write(a,1,profile),{...latest,conflict:true});
  await assert.rejects(write(a,-1,profile),{code:'22023'});
  for(const bad of [{},{...profile,runs:-1},{...profile,gear:[]},{...profile,x:'x'.repeat(65536)}]){
    await assert.rejects(write(a,2,bad),{code:'23514'});
  }
  await db.exec('reset role');
  await db.exec(sql);
  await db.exec('set role authenticated');
  assert.deepEqual(await read(a),latest);
  await login(b);
  await assert.rejects(read(a),{code:'42501'});
  await assert.rejects(write(a,2,profile),{code:'42501'});
  assert.deepEqual(await read(b),empty);
  assert.equal((await db.query('select * from rift85_private.saves')).rows.length,0);
  assert.equal((await db.query('update rift85_private.saves set revision=3')).affectedRows,0);
  await assert.rejects(db.query('delete from rift85_private.saves'),{code:'42501'});
  const other=await write(b,0,profile);
  await db.exec(`reset role; delete from auth.users where id='${b}';`);
  assert.equal(other.revision,1);
  assert.deepEqual((await db.query('select account_id from rift85_private.saves')).rows,[{account_id:a}]);
  console.log('通过：重复安装、匿名拒绝、身份隔离、版本冲突、格式和大小限制、账号删除。');
}finally{
  await db.close();
}
