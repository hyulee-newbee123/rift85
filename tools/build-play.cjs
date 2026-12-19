'use strict';
// 发布时在仓库根目录运行 npm install --no-save sharp@0.34.5 和 node tools/build-play.cjs。
// 兼容入口与普通版使用相同脚本和存档，只把现有图片压缩并内嵌，避免在内置浏览器中逐张下载。
const fs=require('node:fs');
const path=require('node:path');
const sharp=require('sharp');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8').replace(/\r\n/g,'\n');
const script=code=>'<script>'+code.replace(/<\/script/gi,'<\\/script')+'</script>';

async function packArt(){
  const files=fs.readdirSync(path.join(root,'art')).filter(name=>name.endsWith('.webp')).sort();
  const images=[];
  for(const file of files){
    const name=path.basename(file,'.webp');
    if(['title','mage','gunner'].includes(name)) continue;
    const image=sharp(path.join(root,'art',file));
    let quality=29;
    // 人物、怪物和技能图集使用固定像素坐标。只有按比例取图的背景和装备表可缩放。
    if(['court','hall','stars','throne','lobby','eclipse'].includes(name)){
      image.resize({width:960});
      quality=50;
    }else if(name.startsWith('suits') || ['arsenal','grimoire'].includes(name)){
      image.resize({width:640});
      quality=48;
    }
    const bytes=await image.webp({quality,alphaQuality:55,effort:5}).toBuffer();
    images.push([name,bytes.toString('base64')]);
  }
  // 逐段解析，进度按已读图片字节更新，最后 10% 留给启动图集的解码。
  const total=images.reduce((sum,[,data])=>sum+data.length,0);
  let loaded=0;
  return images.map(([name,data])=>{
    loaded+=data.length;
    const percent=Math.floor(90*loaded/total);
    return script(`RIFT85_ART[${JSON.stringify(name)}]="data:image/webp;base64,${data}";
document.querySelector(".loadInfo b").textContent="${percent}%";
document.querySelector(".loadTrack div").style.transform="scaleX(${percent/100})";
document.currentScript.remove();`);
  }).join('\n');
}

async function build(){
  const art=await packArt();
  // 在图片数据之前安装恢复逻辑。即使连接提前结束，也能跳过残缺的 HTTP 缓存重试一次。
  const launch=script(`window.RIFT85_ART=Object.create(null);
window.addEventListener('load',()=>{
  if(typeof startGame==='function') return;
  const url=new URL(location.href);
  const retry=()=>{
    url.searchParams.set('retry',Date.now());
    location.replace(url.href);
  };
  if(navigator.onLine && !url.searchParams.has('retry')) return retry();
  document.querySelector('.loadInfo small').textContent='下载中断';
  const button=document.getElementById('retry');
  button.hidden=false;
  button.onclick=retry;
},{once:true});`);
  const html=read('index.html')
    .replace(/<script id="web-launch">[\s\S]*?<\/script>\n/,'')
    .replace(/ *<a id="compat".*?<\/a>\n/,'')
    .replace(/<link rel="stylesheet" href="([^"?]+)\?v=\d+">/,(_,file)=>'<style>'+read(file)+'</style>')
    .replace('正在开启深渊','正在读取兼容版')
    .replace(/<script defer src="([^"?]+)\?v=\d+"><\/script>/g,(_,file)=>{
      const license=file==='vendor/supabase.js'?'/*\n'+read('vendor/supabase.LICENSE.txt')+'*/\n':'';
      return script(license+read(file)+'\n');
    })
    .replace('</section>\n<script>',()=>'</section>\n'+launch+'\n'+art+'\n<script>');
  if(!html.includes(launch) || /<script [^>]*src=|<link rel="stylesheet"|id="web-launch"/.test(html)){
    throw new Error('兼容入口打包失败，请检查 index.html 的入口标签');
  }
  if(process.argv.includes('--check')){
    if(html!==read('play.html')) throw new Error('兼容入口过期，请运行 node tools/build-play.cjs');
  }else fs.writeFileSync(path.join(root,'play.html'),html);
  console.log('play.html '+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB');
}
build().catch(error=>{console.error(error);process.exitCode=1;});
