import json,sys
d=json.load(open('deck.json'));css=open('deck.css').read()
secs=[open(f'slides/{s}.html').read() for s in d['order']]
page='''<!doctype html><meta charset="utf-8"><title>Mergeyard pitch</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;700&family=JetBrains+Mono:wght@500;700&display=swap">
<style>'''+css+'''
html,body{margin:0;height:100%;background:#000;overflow:hidden}
#stage{position:absolute;left:50%;top:50%;width:1920px;height:1080px;transform-origin:center center}
#stage section{display:none;position:absolute;inset:0;box-sizing:border-box;overflow:hidden;margin:0}
#stage section.on{display:block}
aside{display:none}
#hud{position:fixed;right:12px;bottom:8px;color:#888;font:14px monospace;z-index:9}
</style>
<div id="stage">'''+''.join(secs)+'''</div><div id="hud"></div>
<script>
const S=[...document.querySelectorAll('#stage section')];let i=+(location.hash.slice(1)||0),st=0;
function fit(){const k=Math.min(innerWidth/1920,innerHeight/1080);stage.style.transform=`translate(-50%,-50%) scale(${k})`}
function show(n){i=Math.max(0,Math.min(S.length-1,n));S.forEach(s=>s.classList.remove('on'));
 const c=S[i].cloneNode(true);S[i].replaceWith(c);S[i]=c;c.classList.add('on');st=0;history.replaceState(null,'','#'+i);hud.textContent=(i+1)+'/'+S.length+'  '+c.id+'  (arrows, space)'}
function step(n){const c=S[i];const cs=[...c.querySelectorAll('.card')];st=n;c.classList.toggle('stepping',n>0);cs.forEach((x,j)=>{x.classList.toggle('hl',j===n-1);x.style.animation='none'})}
function next(){const k=+(S[i].dataset.steps||0);if(st<k)step(st+1);else show(i+1)}
function prev(){if(st>0)step(st-1);else show(i-1)}
addEventListener('keydown',e=>{if(['ArrowRight','ArrowDown',' ','PageDown'].includes(e.key))next();if(['ArrowLeft','ArrowUp','PageUp'].includes(e.key))prev()});
addEventListener('click',e=>{if(e.target.closest('a'))return;e.clientX>innerWidth/2?next():prev()});addEventListener('resize',fit);fit();show(i);
</script>'''
open('preview.html','w').write(page);print(len(secs),'slides')
