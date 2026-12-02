import argparse,functools,hashlib,json,os,re,subprocess,tempfile,threading
from urllib.parse import urlsplit
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description="Run the documented browser contracts against the built local game")
parser.add_argument("--out",type=Path)
args=parser.parse_args()
if args.out:
 OUT=args.out.resolve();OUT.mkdir(parents=True,exist_ok=False)
else: OUT=Path(tempfile.mkdtemp(prefix="physics-browser-"))
IMAGES=OUT/"images";IMAGES.mkdir()
require_build=[ROOT/"dist/index.html",ROOT/"dist/game.bundle.js"]
assert all(p.is_file() for p in require_build),"Run npm run build first"
fixture=OUT/"fixture.js"
build=dict(entryPoints=[str(ROOT/"scripts/browser_fixture.mjs")],bundle=True,format="iife",outfile=str(fixture))
subprocess.run(["node","--input-type=module"],input="import * as esbuild from 'esbuild'; await esbuild.build("+json.dumps(build)+");",
 cwd=ROOT,text=True,check=True,capture_output=True)
html=(ROOT/"index.html").read_text(encoding="utf-8").replace('<script type="module" src="./src/main.js"></script>','<script src="/__qa__/fixture.js"></script>')
(OUT/"fixture.html").write_text(html,encoding="utf-8")
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def translate_path(self,path):
  route=urlsplit(path).path
  if route=="/__qa__/fixture.html":return str(OUT/"fixture.html")
  if route=="/__qa__/fixture.js":return str(OUT/"fixture.js")
  return super().translate_path(path)
server=ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Handler,directory=str(ROOT)))
worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start()
origin="http://127.0.0.1:"+str(server.server_port)
print(json.dumps(dict(ownedPid=os.getpid(),origin=origin,output=str(OUT))),flush=True)
checks,errors,external=[],[],[]
CAPTURE=r"""
window.labels=[];window.frames=[];window.ghosts=[];window.comAlpha=0;window.icons=[];window.ghostPolygons=[];window.topQuotaWidth=0;
window.audioData={contexts:[],targets:[]};
const p=CanvasRenderingContext2D.prototype,st=p.setTransform,ft=p.fillText,rr=p.roundRect,fill=p.fill,arc=p.arc,fr=p.fillRect,move=p.moveTo,line=p.lineTo;let polygon=[];
function point(ctx,x,y){const p=new DOMPoint(x,y).matrixTransform(ctx.getTransform()),r=ctx.canvas.getBoundingClientRect();return {x:r.left+p.x*r.width/ctx.canvas.width,y:r.top+p.y*r.height/ctx.canvas.height}}
p.setTransform=function(...a){if(this.canvas.id==='stage'){labels=[];frames=[];ghosts=[];comAlpha=0;icons=[];ghostPolygons=[];topQuotaWidth=0;}return st.apply(this,a)};
p.fillText=function(text,x,y,...a){if(this.canvas.id==='stage')labels.push({...point(this,x,y),text:String(text)});return ft.call(this,text,x,y,...a)};
p.fillRect=function(x,y,w,h){if(this.canvas.id==='stage'&&(w===9||w===10)&&h===w)icons.push({size:w,color:this.fillStyle.toLowerCase()});return fr.call(this,x,y,w,h)};
p.moveTo=function(x,y){polygon=[point(this,x,y)];return move.call(this,x,y)};
p.lineTo=function(x,y){polygon.push(point(this,x,y));return line.call(this,x,y)};
p.roundRect=function(x,y,w,h,...a){
 if(this.canvas.id==='stage'&&x===16&&y===14&&h===42)topQuotaWidth=w;
 if(this.canvas.id==='stage'&&w===40&&h===40&&this.fillStyle.toLowerCase()==='#d97706'){
  const t=this.getTransform(),r=this.canvas.getBoundingClientRect();
  frames.push({...point(this,0,0),zoom:Math.hypot(t.a,t.b)*r.width/this.canvas.width});
 }
 return rr.call(this,x,y,w,h,...a);
};
p.fill=function(...a){if(this.canvas.id==='stage'&&Math.abs(this.globalAlpha-0.6)<0.001&&this.getLineDash().join(',')==='4,3'){ghosts.push(this.fillStyle.toLowerCase());ghostPolygons.push(polygon.slice());}return fill.apply(this,a)};
p.arc=function(...a){if(this.canvas.id==='stage'&&a[2]===11&&Math.abs(this.globalAlpha-0.28)<0.001)comAlpha=this.globalAlpha;return arc.apply(this,a)};
const Original=window.AudioContext||window.webkitAudioContext;
if(Original)window.AudioContext=new Proxy(Original,{construct(Target,args){
 const ctx=Reflect.construct(Target,args);audioData.contexts.push(ctx);
 const cg=ctx.createGain.bind(ctx);let id=0;
 ctx.createGain=()=>{const g=cg(),i=id++,set=g.gain.setTargetAtTime.bind(g.gain);g.gain.setTargetAtTime=(v,t,d)=>{audioData.targets.push({id:i,value:v});return set(v,t,d)};return g};
 return ctx;
}});
"""
def at(page,pattern):
 points=page.evaluate("p=>labels.filter(x=>new RegExp(p).test(x.text))",pattern)
 assert len(points)==1,(pattern,points,page.evaluate("labels.map(x=>x.text)"))
 return points[0]
def click(page,pattern):
 q=at(page,pattern);page.mouse.click(q["x"],q["y"]);page.clock.run_for(90)
def world_point(page,x,y,first_x=136):
 f=page.evaluate("frames[0]");assert f
 return f["x"]+(x-first_x)*f["zoom"],f["y"]+(y-366)*f["zoom"]
def drop(page,x,y,first_x=136,touch=False):
 sx,sy=world_point(page,x,y,first_x)
 assert 0<sx<page.viewport_size["width"] and 60<sy<page.viewport_size["height"]-90,(sx,sy)
 (page.touchscreen.tap if touch else page.mouse.click)(sx,sy);page.clock.run_for(60)
def snapshot(page,name):
 page.screenshot(path=str(IMAGES/(name+".png")))
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch()
  def open_page(touch=False,fixture=False):
   context=browser.new_context(viewport=dict(width=844 if touch else 1280,height=390 if touch else 720),has_touch=touch,is_mobile=touch,device_scale_factor=1)
   context.add_init_script(CAPTURE)
   def route(req):
    if req.request.url.startswith(origin+"/"):req.continue_()
    else:external.append(req.request.url);req.abort()
   context.route("**/*",route)
   page=context.new_page();page.on("pageerror",lambda error:errors.append(str(error)))
   page.clock.install();page.goto(origin+("/__qa__/fixture.html" if fixture else "/dist/"),wait_until="domcontentloaded");page.clock.run_for(400)
   return context,page
  context,page=open_page()
  at(page,r"^方块 0 / 保底 3$")
  page.keyboard.press("KeyC");page.clock.run_for(80)
  assert page.evaluate("icons.some(x=>x.size===9&&x.color==='#f97316')&&icons.some(x=>x.size===10&&x.color==='#a855f7')")
  sx,sy=world_point(page,199,200);page.mouse.move(sx,sy);page.clock.run_for(60)
  bounds="(()=>{const a=ghostPolygons.flat(),xs=a.map(p=>p.x),ys=a.map(p=>p.y);return {w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)}})()"
  before=page.evaluate(bounds)
  page.keyboard.press("KeyR");page.clock.run_for(60);after=page.evaluate(bounds)
  assert before["w"]>before["h"] and after["h"]>after["w"]
  page.keyboard.press("KeyQ");page.clock.run_for(60);back=page.evaluate(bounds)
  assert abs(back["w"]/back["h"]-before["w"]/before["h"])<1e-6,(before,back)
  page.keyboard.press("KeyC");page.clock.run_for(60)
  checks.append("keyboard Hold and clockwise/counterclockwise rotation update the visible compound")
  frame=page.evaluate("frames[0]")
  page.mouse.move(frame["x"],frame["y"]);page.clock.run_for(60)
  assert page.evaluate("ghosts.length===4 && ghosts.every(c=>c==='#ef4444')")
  page.mouse.click(frame["x"],frame["y"]);page.clock.run_for(60)
  at(page,r"^方块 0 / 保底 3$")
  at(page,r"^装够3块发车$")
  snapshot(page,"blocked-placement")
  checks.append("overlapping frame placement is red, rejected, and cannot unlock departure")
  for x in [119,199,279]:drop(page,x,232)
  at(page,r"^▶ 发车 \[空格\]$")
  click(page,r"^▶ 发车 \[空格\]$")
  page.clock.run_for(850)
  page.keyboard.down("KeyS");page.clock.run_for(220)
  charge=at(page,r"^蓄力 [0-9]+%$")
  assert page.evaluate("Math.abs(comAlpha-0.28)<0.001")
  snapshot(page,"charge-indicator")
  page.keyboard.up("KeyS");page.clock.run_for(20);at(page,r"^回弹$")
  checks.append("safe compound loading departs, S fills the visible gauge, release shows rebound, running CoM stays faint")
  page.keyboard.press("KeyR");page.clock.run_for(100)
  assert page.evaluate("icons.some(x=>x.size===9&&x.color==='#a855f7')&&icons.some(x=>x.size===10&&x.color==='#ef4444')")
  checks.append("retry restores the visible Hold and next block after a Hold-modified departure")
  click(page,r"^第 1 关 · 方块打包$")
  at(page,r"^第 2 关 · 跷跷板拖挂$")
  for x in [159,239]:drop(page,x,232,first_x=94)
  click(page,r"^🪢 绑绳\(2\)$");click(page,r"^🪢 绑绳\(1\)$")
  at(page,r"^🪢 绑绳\(0\)$")
  click(page,r"^🔧 改车$")
  sx,sy=world_point(page,178,324,94);page.mouse.click(sx,sy);page.clock.run_for(90)
  click(page,r"^← 放方块$")
  at(page,r"^🪢 绑绳\(2\)$")
  click(page,r"^🪢 绑绳\(2\)$");click(page,r"^🪢 绑绳\(1\)$")
  checks.append("editing the articulated frame refunds and reuses both visible tether allowances")
  click(page,r"^第 2 关 · 跷跷板拖挂$");at(page,r"^第 3 关 · 悬索冰桥$")
  click(page,r"^第 3 关 · 悬索冰桥$");at(page,r"^第 4 关 · 火箭断桥$")
  for x,y in [(119,230),(199,230),(279,230),(199,150)]:drop(page,x,y)
  click(page,r"^▶ 发车 \[空格\]$")
  page.keyboard.down("Shift");page.clock.run_for(160);page.keyboard.up("Shift")
  audio=page.evaluate("({states:audioData.contexts.map(c=>c.state),finite:audioData.targets.every(x=>Number.isFinite(x.value)),engine:audioData.targets.some(x=>x.id===0&&x.value>0),rocket:audioData.targets.some(x=>x.id===1&&x.value>0)})")
  assert audio["states"]==["running"] and audio["finite"] and audio["engine"] and audio["rocket"],audio
  checks.append("all four entries render; engine and rocket audio routes remain running and finite")
  # Exercise the real SoundFX implementation with a real OfflineAudioContext.
  impacts=page.evaluate("""async()=>{
   const {SoundFX}=await import('/src/audio.js');
   const results=[];
   for(const kind of ['I','O','T','L','J','S','Z','frame']){
    const context=new OfflineAudioContext(1,4800,48000),fx=new SoundFX();
    fx.ctx=context;fx.lastImpactAt=-Infinity;fx.impact(6,kind);
    const rendered=await context.startRendering(),data=rendered.getChannelData(0);
    let peak=0,energy=0,tail=0;for(let i=0;i<data.length;i++){if(!Number.isFinite(data[i]))throw Error('Nonfinite audio');peak=Math.max(peak,Math.abs(data[i]));energy+=data[i]*data[i];if(i>=4400)tail+=data[i]*data[i];}
    results.push({kind,peak,rms:Math.sqrt(energy/data.length),tail:Math.sqrt(tail/400)});
   }return results;
  }""")
  assert all(0.005<r["peak"]<0.2 and r["rms"]>0 and r["tail"]<1e-7 for r in impacts),impacts
  checks.append("seven Tetromino collision sounds render audible finite short transients and decay to silence")
  muted=page.evaluate('''async()=>{
   const {SoundFX}=await import('/src/audio.js'),{createGameConfig}=await import('/src/config.js');
   const config=createGameConfig({audio:{blockImpact:{volume:0,clickVolume:0}}});
   const ctx=new OfflineAudioContext(1,4800,48000),fx=new SoundFX({config});
   fx.ctx=ctx;fx.lastImpactAt=-Infinity;fx.impact(6,'T');
   const buffer=await ctx.startRendering();
   return Math.max(...buffer.getChannelData(0).map(Math.abs));
  }''')
  assert muted==0,("zero impact gains must stay silent",muted)
  checks.append("zero-valued audio configuration produces exact silence")
  context.close()
  custom_context,custom=open_page(fixture=True)
  assert custom.evaluate("topQuotaWidth")==200
  custom.keyboard.press("KeyF");custom.clock.run_for(60)
  assert custom.evaluate("qaApplication.world.holdBlock")== "L"
  custom.keyboard.press("KeyC");custom.clock.run_for(60)
  assert custom.evaluate("qaApplication.world.holdBlock")== "L"
  at(custom,r"^暂存 \[F\]$")
  custom.keyboard.press("KeyF");custom.clock.run_for(60)
  assert custom.evaluate("qaApplication.world.wheelEntries[0].wheel.bounds.max.x-qaApplication.world.wheelEntries[0].wheel.bounds.min.x")>58
  for x in [119,199,279]:drop(custom,x,232)
  click(custom,r"^▶ 发车 \[空格\]$");custom.clock.run_for(700)
  at(custom,r"^L 油门 · J 刹车")
  custom.keyboard.down("KeyD");custom.clock.run_for(60)
  assert custom.evaluate("qaApplication.input.readControls().drive")==0
  custom.keyboard.up("KeyD")
  x0=custom.evaluate("qaApplication.world.vehicleCenter().x")
  custom.keyboard.down("KeyL");custom.clock.run_for(500);custom.keyboard.up("KeyL")
  assert custom.evaluate("qaApplication.world.vehicleCenter().x")>x0+10
  custom.evaluate("qaApplication.stop()")
  stopped=custom.evaluate("qaApplication.world.time");custom.clock.run_for(120)
  assert custom.evaluate("qaApplication.world.time")==stopped
  custom.keyboard.press("KeyF")
  assert custom.evaluate("qaApplication.input.readControls().drive")==0
  custom.evaluate("qaApplication.start()");custom.clock.run_for(60)
  click(custom,r"^第 1 关 · 方块打包$")
  assert custom.evaluate("qaApplication.world.trackIndex")==1
  custom.evaluate("qaApplication.stop()")
  checks.append("injected keys, labels, wheel geometry, HUD drawing/hitboxes and application stop/restart work together")
  custom_context.close()
  touch_context,touch=open_page(True)
  for x in [119,199,279]:drop(touch,x,232,touch=True)
  q=at(touch,r"^▶ 发车 \[空格\]$");touch.touchscreen.tap(q["x"],q["y"]);touch.clock.run_for(150)
  at(touch,r"^D 油门")
  checks.append("touch safely places three separated blocks and departs")
  touch_context.close();browser.close()
except Exception as error:
 errors.append(repr(error))
 raise
finally:
 server.shutdown();server.server_close();worker.join(timeout=3)
 result=dict(checks=checks,errors=errors,externalRequests=external,ownedServerClosed=not worker.is_alive(),
             browserAudio=locals().get("audio"),offlineImpacts=locals().get("impacts"),mutedImpactPeak=locals().get("muted"),
             artifacts={p.name:dict(bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest()) for p in (ROOT/"dist").iterdir() if p.is_file()})
 result["images"]=[dict(path=p.name,bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest()) for p in IMAGES.glob("*.png")]
 (OUT/"result.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
 print(json.dumps(result,ensure_ascii=False),flush=True)
