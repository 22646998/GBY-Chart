function gbyPixel(n){return Math.round(Number(n)*2)/2}
// GBY-Chart. Only groups created by this plugin can be explicitly updated.
var sk=require('sketch/dom'),ui=require('sketch/ui'),store=require('sketch/settings');
var sessionKey='local.gby.sketch.chart.shelf',dataKey='gbyPie.v1';
// Plugin preferences are shared across Sketch documents. Only ordered
// swatches and the preset's shading mode belong in the library.
function paletteLibrary(settings,key){
 var removed=null;
 function checkColors(list){
  if(!Array.isArray(list)||list.length<2||list.length>24)throw Error('配色数量有误');
  return list.map(function(c){
   if(typeof c!=='string'||!/^#[a-f0-9]{6}$/i.test(c))throw Error('请检查配色中的颜色值');
   return c.toUpperCase()
  })
 }
 function read(){
  var raw=settings.settingForKey(key);
  if(raw==null)return {next:1,items:[]};
  var db=JSON.parse(String(raw));
  if(!db||!Array.isArray(db.items)||!Number.isSafeInteger(db.next)||db.next<1)throw Error('无法读取本机配色');
  db.items.forEach(function(item){
   if(!Number.isSafeInteger(item.id)||item.id<1||item.id>=db.next)throw Error('无法读取配色编号');
   item.colors=checkColors(item.colors)
  });
  return db
 }
 return function(msg){
  var db=read(),list=db.items,undo=removed,action=msg.action,id=msg.id;
  if(action==='save'){
   var colors=checkColors(msg.colors);
   var same=list.find(function(p){return p.colors.join()===colors.join()});
   if(same)return {action:'exists',items:list,id:same.id};
   id=db.next++;
   list.unshift({id:id,colors:colors,scheme:/^(coral|sky|mint|peach|lilac|apricot)$/.test(msg.scheme)?msg.scheme:''})
  }else if(action==='remove'){
   var index=list.findIndex(function(p){return p.id===id});
   if(index<0)throw Error('这组配色已被删除');
   undo={index:index,item:list.splice(index,1)[0]}
  }else if(action==='undo'){
   if(!undo||undo.item.id!==id||list.some(function(p){return p.id===id}))throw Error('无法撤销此次删除');
   list.splice(undo.index,0,undo.item);undo=null
  }else if(action==='load')return {action:action,items:list};
  else throw Error('未知配色操作');
  var raw=JSON.stringify(db);
  settings.setSettingForKey(key,raw);
  if(String(settings.settingForKey(key))!==raw)throw Error('未能写入本机配色，请重试');
  removed=undo;
  return {action:action,items:list,id:id}
 }
}

function currentPie(doc){
 if(!doc)return null;
 var layers=doc.selectedLayers.layers;
 if(layers.length!==1||layers[0].type!=='Group'||layers[0].isFrame)return null;
 var g=layers[0],data;
 try{data=store.layerSettingForKey(g,dataKey);if(!data)return null;data=chartData(data)}catch(e){return null}
 return {group:g,data:data,key:doc.id+'/'+g.id}
}
function makeChart(raw){
 var data=chartData(raw),scene=chartScene(data);
 var group=new sk.Group({name:data.hole?'GBY-Chart / 环形图':'GBY-Chart / 立体饼图'});
 function node(item){
  var shape=sk.ShapePath.fromSVGPath(item.path);
  shape=sk.fromNative(shape.sketchObject);
  shape.name=item.name;shape.style.borders=[];shape.style.fills=[item.color];shape.parent=group
 }
 scene.sides.forEach(node);scene.tops.forEach(node);
 scene.texts.forEach(function(t){
  var text=new sk.Text({parent:group,name:t.name,text:t.value,style:{fontFamily:'Helvetica Neue',fontWeight:9,fontSize:t.size,textColor:t.color}});
  if(typeof text.adjustToFit==='function')text.adjustToFit();
  text.frame.x=t.x-text.frame.width/2;text.frame.y=t.y-text.frame.height/2
 });
 group.adjustToFit();
 if(Math.abs(group.frame.width-scene.w)>scene.w*.01||Math.abs(group.frame.height-scene.h)>scene.h*.01)throw Error('饼图尺寸异常，请检查数据');
 return group
}
function placeChart(doc,raw,updateKey){
 if(!doc)throw Error('请先打开一个 Sketch 文档');
 var data=chartData(raw),made=makeChart(data),page=doc.selectedPage,sel=doc.selectedLayers.layers;
 var item=sel.length===1?sel[0]:null,target=updateKey?currentPie(doc):null;
 var parent=page,x=0,y=0,zoom=false,index=-1;
 if(updateKey&&(!target||target.key!==updateKey))throw Error('选区已变化，请重新选择要更新的饼图');
 if(item){
  for(var a=item;a&&a.type!=='Page';a=a.parent)if(a.locked)throw Error('请先解锁图层和父级');
 }
 if(target){
  parent=item.parent;index=item.index;
  x=item.frame.x+(item.frame.width-made.frame.width)/2;y=item.frame.y+(item.frame.height-made.frame.height)/2;
  if(item.name!=='GBY-Chart / 立体饼图'&&item.name!=='GBY-Chart / 环形图')made.name=item.name;made.transform=item.transform
 }else if(item&&item.isFrame&&!item.isGraphicFrame){
  parent=item;x=(item.frame.width-made.frame.width)/2;y=(item.frame.height-made.frame.height)/2;
 }else if(item&&item.parent&&['Page','Group','Artboard','SymbolMaster'].indexOf(item.parent.type)>=0){
  parent=item.parent;x=item.frame.x+item.frame.width+24;y=item.frame.y+(item.frame.height-made.frame.height)/2;
 }else{
  zoom=true;
  page.layers.forEach(function(l){x=Math.max(x,l.frame.x+l.frame.width+24)})
 }
 if(!parent||parent.stackLayout)throw Error('请在普通画框或页面上插入饼图');
 made.frame.x=Math.round(x);made.frame.y=Math.round(y);
 var undo=doc.sketchObject.undoManager();
 if(undo)undo.beginUndoGrouping();
 try{
  made.parent=parent;
  if(!made.parent||made.parent.id!==parent.id)throw Error('无法加入目标图层');
  store.setLayerSettingForKey(made,dataKey,data);
  if(target)made.index=index+1;
  doc.selectedLayers.layers=[made];
  if(undo)undo.setActionName((target?'更新':'生成')+(data.hole?'环形图':'饼图'));
  if(target)item.remove()
 }catch(e){
  if(made.parent)made.remove();
  try{doc.selectedLayers.layers=sel}catch(ignore){}
  throw e
 }finally{if(undo)undo.endUndoGrouping()}
 if(zoom){try{doc.centerOnLayer(made)}catch(ignore){}}
 return made
}
function chartDefaults(){
 return {rows:[{name:'项目 1',value:25,color:'#CD1B1C'},{name:'项目 2',value:25,color:'#7B6450'},{name:'项目 3',value:25,color:'#B6A390'},{name:'项目 4',value:25,color:'#FCEAD9'}],width:320,depth:22,ratio:88,hole:0,gradient:true,names:false,labels:true}
}
function chartData(raw){
 function ensure(ok,text){if(!ok)throw Error(text)}
 ensure(raw&&Array.isArray(raw.rows)&&raw.rows.length>=2&&raw.rows.length<=24,'请保留 2 至 24 条数据');
 var w=Number(raw.width),h=Number(raw.depth),ratio=Number(raw.ratio),sum=0;
 var hole=raw.hole==null?0:Number(raw.hole);
 ensure(isFinite(hole)&&hole>=0&&hole<=80,'内径范围为 0% 至 80%');
 ensure(isFinite(w)&&w>=80&&w<=4096,'宽度范围为 80–4096 px');
 ensure(isFinite(h)&&h>=0&&h<=Math.round(w*.35),'请调低厚度，最大为宽度的 35%');
 ensure(isFinite(ratio)&&ratio>=50&&ratio<=100,'顶面高宽比应在 50% 至 100% 之间');
 var rows=raw.rows.map(function(d,i){
  var val=Number(d.value);
  ensure(isFinite(val)&&val>=0&&val<=1e12&&String(d.value).trim().length,'请输入非负数，第 '+(i+1)+' 项需检查');
  ensure(/^#[0-9a-f]{6}$/i.test(d.color),'请使用六位颜色值');
  sum+=val;
  return {name:String(d.name||'').trim().slice(0,40)||'项目 '+(i+1),value:val,color:String(d.color).toUpperCase()}
 });
 ensure(sum>0,'至少需要一个大于 0 的数值');
 return {rows:rows,scheme:typeof raw.scheme==='string'&&/^[a-z]{1,16}$/.test(raw.scheme)?raw.scheme:'',width:gbyPixel(w),depth:Math.min(Math.round(gbyPixel(w)*.35),gbyPixel(h)),ratio:ratio,hole:Math.round(hole),gradient:raw.gradient!==false,names:raw.names===true,labels:raw.labels===true}
}
function chartScene(config){
 var data=chartData(config),rx=data.width/2,ry=rx*data.ratio/100,z=data.depth,r=data.hole/100;
 var airy=/^(coral|sky|mint|peach|lilac|apricot)$/.test(data.scheme);
 var total=data.rows.reduce(function(n,row){return n+row.value},0);
 var pi=Math.PI,before=0,scene={sides:[],tops:[],texts:[],w:2*rx,h:2*ry+z};
 function point(t,d,scale){return [rx+rx*scale*Math.sin(t),ry-ry*scale*Math.cos(t)+d]}
 function xy(p){return p.map(function(v){return Math.round(v*1e6)/1e6}).join(',')}
 function arc(from,to,d,scale){
  var count=Math.max(1,Math.ceil(Math.abs(to-from)/(pi/2)-1e-9)),str='';
  for(var n=0;n<count;n++){
   var a=from+(to-from)*n/count,b=from+(to-from)*(n+1)/count,k=4/3*Math.tan((b-a)/4)*scale;
   var u=point(a,d,scale),v=point(b,d,scale);
   str+=' C'+xy([u[0]+k*rx*Math.cos(a),u[1]+k*ry*Math.sin(a)])+' '+xy([v[0]-k*rx*Math.cos(b),v[1]-k*ry*Math.sin(b)])+' '+xy(v)
  }
  return str
 }
 function rgb(c){return [1,3,5].map(function(i){return parseInt(c.slice(i,i+2),16)})}
 function shade(c){return '#'+rgb(c).map(function(a){return ('0'+Math.round(a*(airy?.81:.70)).toString(16)).slice(-2)}).join('')}
 // The inner and outer edges use opposite light directions. Sample in
 // chart space so that a shared highlight spans adjacent sectors.
 var outer=[[0,-.41],[.055,-.25],[.18,-.13],[.32,-.21],[.55,-.34],[.86,-.53],[1,-.39]];
 var inner=[[0,-.5],[.14,-.59],[.4,-.46],[.71,-.29],[.88,-.19],[1,-.33]];
 var surface=[[0,.25],[.18,.135],[.44,0],[.78,-.085],[1,-.19]];
 function light(color,ramp,start,end){
  var top=ramp===surface;
  if(!data.gradient)return top?color:shade(color);
  var left=0,right=1;
  if(!top){
   var a=(1+Math.sin(start))/2,b=(1+Math.sin(end))/2;
   left=Math.min(a,b);right=Math.max(a,b)
  }
  function tint(t){
   var i=1;
   while(i<ramp.length-1&&t>ramp[i][0])i++;
   var u=ramp[i-1],v=ramp[i],f=u[1]+(v[1]-u[1])*(t-u[0])/(v[0]-u[0]);
   return '#'+rgb(color).map(function(ch){
    var amount=airy&&f<0?f*(top?.46:.63):f;
    var m=amount>0?ch+(255-ch)*amount:ch*(1+amount);
    return ('0'+Math.round(m).toString(16)).slice(-2)
   }).join('')
  }
  var stops=[{position:0,color:tint(left)}];
  ramp.forEach(function(s){
   if(s[0]>left+1e-7&&s[0]<right-1e-7)stops.push({position:(s[0]-left)/(right-left),color:tint(s[0])})
  });
  stops.push({position:1,color:tint(right)});
  return {fillType:'Gradient',gradient:{gradientType:'Linear',
   from:top?{x:.22,y:0}:{x:0,y:.5},to:top?{x:.78,y:1}:{x:1,y:.5},stops:stops}}
 }
 // Adjacent antialiased edges let the background through. Return the
 // wall under its own top face, leaving the silhouette and hole intact.
 var bleed=Math.min(.08,(1-r)*.4,Math.max(.025,2/ry));
 function coveredArc(start,end,scale,under){
  return ' L'+xy(point(start,0,under))+arc(start,end,0,under)+' L'+xy(point(end,0,scale))
 }
 function wallEnd(angle,scale,inside){
  var step=Math.max(1.5/rx,.012)/scale;
  if(inside){
   if(angle>=1.5*pi)return 2*pi+Math.asin(Math.min(0,Math.sin(angle)+step));
   return Math.asin(Math.min(1,Math.sin(angle)+step))
  }
  return pi-Math.asin(Math.max(-1,Math.sin(angle)-step))
 }
 // Only the rear half of the inner wall is visible. Its bottom edge
 // meets the near rim at the two intersections of the projected ellipses.
 function innerWall(start,end,offset,name,color){
  if(end-start<1e-8)return;
  end=wallEnd(end,r,true);
  // The last inner face meets the first at twelve o'clock.
  if(start===0)start=-Math.asin(Math.min(1,Math.max(1.5/rx,.012)/r));
  var d=Math.min(z,ry*r*.75),edge=Math.acos(d/(2*ry*r));
  var mirror=offset*2+pi,angle=offset===0?edge:offset-edge;
  var path='M'+xy(point(start,0,r))+coveredArc(start,end,r,r+bleed);
  var bounds=[end];
  if(angle>start&&angle<end)bounds.push(angle);
  bounds.push(start);
  for(var j=1;j<bounds.length;j++){
   var u=bounds[j-1],v=bounds[j],near=Math.cos((u+v)/2)*2*ry*r<d;
   var y=near?0:d;
   if(near){u=mirror-u;v=mirror-v}
   if(j===1)path+=' L'+xy(point(u,y,r));
   path+=near?coveredArc(u,v,r,r+bleed):arc(u,v,y,r)
  }
  scene.sides.push({name:name+' / 内壁',color:light(color,inner,start,end),path:path+' Z'})
 }
 data.rows.forEach(function(row,i){
  if(!row.value)return;
  var a=before/total*2*pi;before+=row.value;
  var b=before/total*2*pi,mid=(a+b)/2,f=row.value/total;
  var pct=String(Math.round(1000*f)/10)+'%',name=row.name+' · '+pct,full=row.value===total;
  var start=Math.max(a,pi/2),end=Math.min(b,1.5*pi);
  if(z>0&&end-start>1e-8){
   end=wallEnd(end,1,false);
   scene.sides.push({name:name+' / 侧面',color:light(row.color,outer,start,end),path:'M'+xy(point(start,0,1))+coveredArc(start,end,1,1-bleed)+' L'+xy(point(end,z,1))+arc(end,start,z,1)+' Z'})
  }
  if(z>0&&r){
   innerWall(a,Math.min(b,pi/2),0,name,row.color);
   innerWall(Math.max(a,1.5*pi),b,2*pi,name,row.color)
  }
  // A continuous path around the outer arc and back along the inner arc
  // keeps each segment editable as one shape, with a real transparent hole.
  var path=(r||full?'M':'M'+xy([rx,ry])+' L')+xy(point(a,0,1))+arc(a,b,0,1);
  if(r)path+=' L'+xy(point(b,0,r))+arc(b,a,0,r);
  scene.tops.push({name:name+(r?' / 环面':' / 扇面'),path:path+' Z',color:light(row.color,surface)});
  if(data.names){
   // Fit the label stack within both radial edges and the adjacent slices.
   // Keep the strings independent so either line can be edited in Sketch.
   var together=data.labels&&f>=.05,normal=Math.min(1,Math.sin(Math.min(.5,f)*pi));
   var radius=full&&!r?0:Math.max((1+r)/2,1/(1+normal));
   var space=Math.min(1-radius,r?radius-r:1,f>=.5?1:radius*normal);
   var chars=0;
   for(var j=0;j<row.name.length;j++){
    var ch=row.name.charAt(j);
    chars+=/[\uDC00-\uDFFF]/.test(ch)?0:/[\s.ilI]/.test(ch)?.34:/[a-z0-9]/.test(ch)?.62:/[A-Z]/.test(ch)?.83:1.02
   }
   var hw=Math.max(chars,together?pct.length*.67:0)*.5,hh=(together?1.22:.6)*rx/ry;
   var fit=rx*space*.95/Math.sqrt(hw*hw+hh*hh);
   var font=Math.max(.5,Math.floor(2*Math.min(rx*.125,fit))/2);
   var cx=rx+rx*radius*Math.sin(mid),cy=ry-ry*radius*Math.cos(mid),delta=together?font*.62:0;
   scene.texts.push({name:name+' / 名称',value:row.name,size:font,color:'#FFFFFF',x:cx,y:cy-delta});
   if(together)scene.texts.push({name:name+' / 占比',value:pct,size:font,color:'#FFFFFF',x:cx,y:cy+delta})
  }else if(data.labels&&f>=.05){
   var t=full?0:f>.6?.35:f>=.38?.50:f>=.17?.61:.74;
   var size=rx*Math.min(.132,.052+f*.39,.49/(pct.length*.58),f*ry/rx*1.72);
   if(r){
    t=Math.max(t,(1+r)/2);
    // Bound a horizontal text box in coordinates of the circular chart.
    var halfW=(.94+(pct.indexOf('.')<0?0:.28)+.58*pct.replace(/\D/g,'').length)/2;
    var halfH=.52*rx/ry,reach=Math.sqrt(halfW*halfW+halfH*halfH);
    var room=Math.min(t-r,1-t,t*Math.sin(Math.min(.5,f)*pi));
    size=Math.max(.5,Math.floor(Math.min(size,rx*room*.95/reach)*2)/2)
   }
   scene.texts.push({name:name+' / 占比',value:pct,size:size,color:'#FFFFFF',x:rx+rx*t*Math.sin(mid),y:ry-ry*t*Math.cos(mid)})
  }
 });
 return scene
}
// The last expanded GBY panel owns the wide slot. No panel opens a peer.
var ownerKey='local.gby.sidebar.active.v1';
var peerKey='local.iconshelf.sketch.shelf2';
var isoKey='local.gby.sketch.projection25d.shelf';
var railKey='local.pluginshelf.sketch.panel';
// All GBY panels occupy the same slot. Only the visible frame is limited by
// the current Sketch window. The rail and collapsed tabs never supply a width.
var gbyWidthKey='local.gby.sidebar.preferredWidth.v2';
var gbyPreferredWidth=248;
function gbyClampWidth(n){
 return Math.max(248,Math.min(1000,Math.round(n)))
}
function gbyStoreWidth(dict,width){
 dict.setObject_forKey(NSString.stringWithString(String(width)),gbyWidthKey);
 try{NSUserDefaults.standardUserDefaults().setInteger_forKey(width,gbyWidthKey)}catch(ignore){}
}
function gbyReadWidth(dict){
 var n=Number(dict.objectForKey(gbyWidthKey));
 if(!(n>=248&&n<=1000)){
  try{n=Number(NSUserDefaults.standardUserDefaults().integerForKey(gbyWidthKey))}catch(ignore){}
  if(!(n>=248&&n<=1000)){
   // Migrate once, before changing ownership, preferring the open panel.
   var active=String(dict.objectForKey(ownerKey));
   var view=gbySessions.indexOf(active)>=0?dict.objectForKey(active):null;
   n=view?Number(view.frame().size.width):0;
   if(!(n>=248)){
    try{n=Number(require('sketch/settings').settingForKey('gbyWidth.v1'))}catch(ignore){}
   }
   n=isFinite(n)&&n>0?gbyClampWidth(n):248;
   gbyStoreWidth(dict,n);
  }else{
   dict.setObject_forKey(NSString.stringWithString(String(n)),gbyWidthKey);
  }
 }
 gbyPreferredWidth=gbyClampWidth(n);
}
var gbySessions=["local.iconshelf.sketch.shelf2", "local.gby.sketch.projection25d.shelf", "local.gby.sketch.chart.shelf", "local.gby.sketch.splitshape.shelf", "local.gby.sketch.rename.shelf", "local.gby.sketch.line.shelf", "local.gby.sketch.cloud.shelf", "local.gby.sketch.bar.shelf", "local.gby.sketch.heat.shelf", "local.gby.sketch.thiings.shelf", "local.gby.sketch.chinalogo.shelf", "local.gby.sketch.jelly.shelf"];
function notifyPanels(dict){
  gbySessions.concat(railKey).forEach(function(key){
    if(key===sessionKey)return;
    var view=dict.objectForKey(key);
    if(view&&view.respondsToSelector('evaluateJavaScript:completionHandler:')){
      view.evaluateJavaScript_completionHandler('window.gbyLayoutSync && window.gbyLayoutSync()',null)
    }
  })
}
function setSlot(dict,expanded){
  if(expanded)gbyReadWidth(dict);
  if(expanded)dict.setObject_forKey(NSString.stringWithString(sessionKey),ownerKey);
  else if(String(dict.objectForKey(ownerKey))===sessionKey)dict.removeObjectForKey(ownerKey);
  notifyPanels(dict)
}
// Use the AppKit window and the visible split panes only. Never change a
// divider, Sketch's view constraints, or the size of a document view.
function activeHost(){
  var ctrl=NSDocumentController.sharedDocumentController();
  var doc=ctrl.currentDocument(),docs=ctrl.documents();
  if(!doc&&docs.count()===1)doc=docs.firstObject();
  if(!doc){
    var app=NSApplication.sharedApplication(),ordered=app.orderedWindows();
    for(var j=0;j<ordered.count();j++){
      var candidate=ordered.objectAtIndex(j);
      if(!candidate.isVisible()||!candidate.windowController())continue;
      var source=candidate.windowController().document();
      if(source&&docs.containsObject(source))return candidate;
    }
  }
  if(!doc)return null;
  var ctrls=doc.windowControllers();
  var main=NSApplication.sharedApplication().mainWindow(),visible=null;
  for(var i=0;i<ctrls.count();i++){
    var w=ctrls.objectAtIndex(i).window();
    if(w && w.isVisible()){
      if(main && w.windowNumber()===main.windowNumber())return w;
      if(!visible)visible=w;
    }
  }
  return visible;
}
// The same split can report [sidebar, canvas, inspector] or
// [sidebar, inspector, canvas]. Never infer geometry from subview indices.
function gbyCanvas(root){
  var bounds=root.bounds(),left=Number(bounds.origin.x),right=left+Number(bounds.size.width);
  function box(view){
    var f=view.convertRect_toView(view.bounds(),root);
    var x=Number(f.origin.x),width=Number(f.size.width);
    if(width<15 || x+width<=left || x>=right)return null;
    return {left:Math.max(left,x),right:Math.min(right,x+width)};
  }
  try{
    var host=root.window(),doc=host.windowController().document();
    var view=doc&&doc.contentDrawView();
    if(view&&view.window()&&view.window().isEqual(host)&&!view.isHidden()){
      var canvas=box(view);
      if(canvas)return canvas;
    }
  }catch(ignore){}
  // A document may still be attaching its drawing view during tab switches.
  var subs=root.subviews();
  for(var i=0;i<subs.count();i++){
    var split=subs.objectAtIndex(i);
    if(!split.isKindOfClass(NSSplitView.class())||!split.isVertical()||split.isHidden())continue;
    var items=split.subviews(),visible=[];
    for(var j=0;j<items.count();j++){
      var item=items.objectAtIndex(j);
      if(item.isHidden()||split.isSubviewCollapsed(item))continue;
      var rect=box(item);
      if(rect)visible.push(rect);
    }
    visible.sort(function(a,b){return a.left-b.left});
    if(visible.length===3)return visible[1];
    if(visible.length===2){
      var first=visible[0],last=visible[1];
      return first.right-first.left>last.right-last.left?first:last;
    }
    if(visible.length===1)return visible[0];
  }
  return {left:left,right:right-Math.min(262,(right-left)*.29)};
}

function shelfFrame(root,mini){
  var b=root.bounds(),canvas=gbyCanvas(root),edge=canvas.right,canvasLeft=canvas.left;
  var top=50,dock=NSThread.mainThread().threadDictionary(),rail=dock.objectForKey(railKey);
  var mounted=gbySessions.filter(function(k){return !!dock.objectForKey(k)});
  var room=Math.floor(edge-canvasLeft)-((rail||mounted.length>1)?44:0);
  if(mini){
    var active=String(dock.objectForKey(ownerKey));
    var other=mounted.indexOf(active)>=0?dock.objectForKey(active):null;
    if(other&&other.window()&&other.window().isEqual(root.window()))edge-=Math.max(248,Math.round(other.frame().size.width));
    var tabs=mounted.filter(function(k){return k!==active});
    top+=50*Math.max(0,tabs.indexOf(sessionKey));
    var handleY=b.origin.y+(root.isFlipped()?top:b.size.height-top-44);
    return NSMakeRect(Math.floor(edge-44),Math.round(handleY),44,44);
  }
  var width=gbyClampWidth(Math.min(gbyPreferredWidth,room));
  var y=b.origin.y+(root.isFlipped()?top:0);
  return NSMakeRect(Math.floor(edge-width),Math.round(y),width,Math.max(100,Math.floor(b.size.height-top)));
}
// Paint only the strip behind Sketch's own top controls. The two existing
// panes keep their positions, and the native toolbar stays above the strip.
function backdropHost(root,rect){
  var subs=root.subviews(),point=rect.origin.x+rect.size.width/2;
  var pane=null;
  for(var i=0;i<subs.count();i++){
    var split=subs.objectAtIndex(i);
    if(!split.isKindOfClass(NSSplitView.class())||!split.isVertical()||split.isHidden())continue;
    var sections=split.subviews();
    for(var j=0;j<sections.count();j++){
      var part=sections.objectAtIndex(j),frame=part.convertRect_toView(part.bounds(),root);
      if(!part.isHidden() && frame.origin.x<point && point<frame.origin.x+frame.size.width){pane=part;break}
    }
    break;
  }
  for(var depth=0;pane&&depth<6;depth++){
    var kids=pane.subviews(),base=null,sz=pane.bounds().size;
    for(var k=0;k<kids.count();k++){
      var child=kids.objectAtIndex(k);
      if(child.isHidden()||child.frame().size.width<sz.width*.94||child.frame().size.height<sz.height*.94)continue;
      if(base)return base;
      base=child;
    }
    pane=base;
  }
  return null;
}
// Ask the owning view to release its timers, native handles and layout slot.
// A second close, or closing a folded panel, must never toggle another tool.
function onClose(context){
  var view=NSThread.mainThread().threadDictionary().objectForKey(sessionKey);
  if(!view)return;
  view.evaluateJavaScript_completionHandler("window.webkit.messageHandlers.chartView.postMessage(JSON.stringify({op:'close'}))",null);
}
function onRun(context){
  var dict=NSThread.mainThread().threadDictionary(),old=dict.objectForKey(sessionKey);
  if(old){old.evaluateJavaScript_completionHandler('window.toggleChart && window.toggleChart()',null);return}
  var hostWindow=activeHost();
  if(!hostWindow){ui.message('请先打开一个 Sketch 文档');return}
  gbyReadWidth(dict);
  var fiber=require('sketch/async').createFiber();
  var web,bridge,ctl,timer=null,dead=false,busy=false,lastKey=null,ready=false;
  var hostNum=null,prevBox='',mini=false,misses=0,nextPreview=0;
  var cap=null,capEdge=null,capKey='',night=false;
  function dropCap(){
    if(capEdge)capEdge.removeFromSuperview();
    if(cap)cap.removeFromSuperview();
    cap=null;capEdge=null;capKey='';
  }
  function paintStrip(back,frame,color){
    var box=NSBox.alloc().initWithFrame(frame);
    box.setTitlePosition(0);box.setBoxType(4);box.setBorderWidth(0);
    box.setCornerRadius(0);box.setTransparent(false);
    box.setFillColor(color);
    box.setAutoresizingMask(back.isFlipped()?33:9);
    back.addSubview(box);
    box.setFrame(frame);
    return box;
  }
  function updateCap(root,rect,token){
    if(mini){dropCap();return}
    var key=String(root.window().windowNumber())+':'+token+':'+String(night);
    if(cap&&capEdge&&capEdge.window()&&capKey===key&&cap.window()&&cap.window().isEqual(root.window()))return;
    try{
      var back=backdropHost(root,rect);
      if(back&&cap&&capEdge&&cap.superview()&&cap.superview().isEqual(back)&&capKey.split(':').pop()===String(night)){
        var bb=root.bounds(),yy=bb.origin.y+(root.isFlipped()?0:bb.size.height-50);
        cap.setFrame(back.convertRect_fromView(NSMakeRect(rect.origin.x,yy,rect.size.width,50),root));
        capEdge.setFrame(back.convertRect_fromView(NSMakeRect(rect.origin.x,yy,1,50),root));
        capKey=key;return
      }
      dropCap();
      if(!back)return;
      var b=root.bounds(),y=b.origin.y+(root.isFlipped()?0:b.size.height-50);
      var strip=NSMakeRect(rect.origin.x,y,rect.size.width,50);
      var mapped=back.convertRect_fromView(strip,root);
      var tone=night?NSColor.colorWithSRGBRed_green_blue_alpha(35/255,36/255,41/255,1):NSColor.whiteColor();
      cap=paintStrip(back,mapped,tone);
      // Continue the WebView's 1 pt --edge border under the toolbar.
      var line=night?NSColor.colorWithSRGBRed_green_blue_alpha(55/255,57/255,64/255,1):NSColor.colorWithSRGBRed_green_blue_alpha(237/255,237/255,237/255,1);
      capEdge=paintStrip(back,back.convertRect_fromView(NSMakeRect(strip.origin.x,strip.origin.y,1,strip.size.height),root),line);
      capKey=key;
    }catch(ignore){dropCap()}
  }

  function evalPanel(js){if(!dead&&web)web.evaluateJavaScript_completionHandler(js,null)}
  function clean(){
    if(dead)return;
    dead=true;dropCap();
    if(timer!==null){clearInterval(timer);timer=null}
    try{if(ctl)ctl.removeScriptMessageHandlerForName('chartView')}catch(ignore){}
    if(web){web.stopLoading();web.removeFromSuperview()}
    if(dict.objectForKey(sessionKey)){
      dict.removeObjectForKey(sessionKey);setSlot(dict,false)
    }
  }
  function finish(){if(dead)return;clean();setTimeout(function(){fiber.cleanup()},20)}
  function update(force){
    if(dead||mini||!ready||busy)return;
    try{
      var selection=currentPie(sk.getSelectedDocument()),key=selection?selection.key:'';
      if(!force&&key===lastKey)return;
      lastKey=key;
      var info=selection?{key:key,data:selection.data}:null;
      evalPanel('window.chartSelection('+JSON.stringify(info)+')')
    }catch(ignore){}
  }
  // The AppKit backing surface extends beyond the rounded HTML button.
  // Mask its two left corners (minX/minY and minX/maxY) only when folded.
  var clipped=false;
  function clipHandle(){
    if(mini===clipped)return;
    var layer=web.layer();
    if(!layer||!layer.respondsToSelector('setMaskedCorners:'))return;
    layer.setMaskedCorners(mini?5:15);
    layer.setCornerRadius(mini?11:0);
    layer.setMasksToBounds(mini);
    clipped=mini;
  }
  function gbyResize(data){
    if(mini||!web||!web.window()||String(dict.objectForKey(ownerKey))!==sessionKey)return;
    if(typeof data.width!=='number'||!isFinite(data.width))return;
    var requested=gbyClampWidth(data.width);
    if(requested!==gbyPreferredWidth){
      gbyPreferredWidth=requested;
      attach(web.window());
    }
    if(data.commit===true){
      gbyStoreWidth(dict,gbyPreferredWidth);
      notifyPanels(dict);
    }
  }
  function gbyTrackRail(rect,host){
    if(mini||String(dict.objectForKey(ownerKey))!==sessionKey)return;
    var rail=dict.objectForKey(railKey);
    if(!rail||!rail.superview()||!rail.superview().isEqual(host.contentView()))return;
    var f=rail.frame(),x=rect.origin.x-f.size.width;
    if(Number(f.origin.x)!==x)rail.setFrameOrigin(NSMakePoint(x,f.origin.y));
  }
  function attach(host){
    var folded=String(dict.objectForKey(ownerKey))!==sessionKey;
    if(mini!==folded){
      mini=folded;
      nextPreview=0;
      if(ready)evalPanel('window.syncChart('+String(mini)+')');
    }
    var root=host.contentView(),rect=shelfFrame(root,mini);
    var token=String(NSStringFromRect(rect)),num=host.windowNumber();
    updateCap(root,rect,token);
    if(hostNum!==num || !web.superview() || !web.superview().isEqual(root)){
      web.removeFromSuperview();
      web.setAutoresizingMask(mini?(root.isFlipped()?33:9):17);
      web.setFrame(rect);
      root.addSubview(web);
      hostNum=num;
      prevBox=token;
    }else if(prevBox!==token || String(NSStringFromRect(web.frame()))!==token){
      web.setAutoresizingMask(mini?(root.isFlipped()?33:9):17);
      web.setFrame(rect);prevBox=token;
    }
    if(!mini)gbyTrackRail(rect,host);
    clipHandle();
  }

  function follow(){
    if(dead)return;
    try{
      var host=activeHost();
      if(!host){
        if(++misses>=5&&NSDocumentController.sharedDocumentController().documents().count()===0)finish();
        return;
      }
      attach(host);misses=0;
      if(!mini&&Date.now()>=nextPreview){
        nextPreview=Date.now()+480;
        update(false)
      }
    }catch(e){if(++misses>6)finish()}
  }
  var palettes=paletteLibrary(store,'savedPalettes.v1');
  function sendPalettes(msg){
    var reply;
    try{reply=palettes(msg)}catch(e){reply={error:String(e.message||'无法读取或保存本机配色')}}
    evalPanel('window.receivePalettes('+JSON.stringify(reply)+')')
  }
  function receive(body){
    if(dead||busy)return;
    var data=JSON.parse(String(body));
    if(data.op==='close'){finish();return}
    if(data.op==='ready'||data.op==='appearance'){
      night=!!data.night;
      if(data.op==='ready')ready=true;
      if(web.window())attach(web.window());
      if(data.op==='ready'){evalPanel('window.syncChart('+String(mini)+')');update(true);sendPalettes({action:'load'})}
      return
    }
    if(data.op==='gbyWidth'){gbyResize(data);return}
    if(data.op==='syncDock'){follow();return}
    if(data.op==='shrink'){
      setSlot(dict,!data.value);
      follow();return
    }
    if(mini||String(dict.objectForKey(ownerKey))!==sessionKey)return;
    if(data.op==='palettes'){sendPalettes(data);return}
    if(data.op!=='create')return;
    busy=true;
    try{
      var doc=sk.getSelectedDocument();
      placeChart(doc,data.data,data.key);
      busy=false;update(true);
      evalPanel('window.completed(true,'+JSON.stringify((data.key?'已更新选中的':'已生成可编辑的')+(Number(data.data.hole)>0?'环形图':'饼图'))+')')
    }catch(e){
      busy=false;update(false);
      evalPanel('window.completed(false,'+JSON.stringify(String(e.message||'无法生成饼图'))+')')
    }
  }
  try{
    var url=context.plugin.urlForResourceNamed('panel.html');
    if(!url)throw Error('找不到侧栏文件');
    var transferKey=sessionKey+'.widthUpgrade.v1';
    var retained=dict.objectForKey(transferKey);
    if(retained&&(!retained.isKindOfClass(WKWebView.class())||!retained.URL()||!retained.URL().isEqual(url)))retained=null;
    if(retained)night=String(retained.effectiveAppearance().name()).indexOf('Dark')!==-1;
    var conf=retained?retained.configuration():WKWebViewConfiguration.alloc().init();
    ctl=conf.userContentController();
    var ident='GBYChartDock'+String(NSUUID.UUID().UUIDString()).split('-').join('');
    var factory=MOClassDescription.allocateDescriptionForClassWithName_superclass(ident,NSObject);
    factory.addInstanceMethodWithSelector_function('userContentController:didReceiveScriptMessage:',function(c,msg){
      if(!dead&&msg.frameInfo().isMainFrame())receive(msg.body())
    });
    factory.registerClass();
    bridge=NSClassFromString(ident).new();
    ctl.addScriptMessageHandler_name(bridge,'chartView');
    web=retained||WKWebView.alloc().initWithFrame_configuration(shelfFrame(hostWindow.contentView(),false),conf);
    dict.setObject_forKey(web,sessionKey);setSlot(dict,true);
    fiber.onCleanup(function(){if(!dead)clean()});
    attach(hostWindow);timer=setInterval(follow,250);
    if(retained){
      dict.removeObjectForKey(transferKey);
      ready=true;
      var html=String(NSString.stringWithContentsOfURL_encoding_error(url,4,null));
      var addon=html.split('<!--GBY-WIDTH-START-->')[1].split('<!--GBY-WIDTH-END-->')[0];
      addon=addon.slice(addon.indexOf('>')+1,addon.lastIndexOf('<'));
      web.evaluateJavaScript_completionHandler(addon+'\nwindow.syncChart(false);',null);
    }else web.loadFileURL_allowingReadAccessToURL(url,url.URLByDeletingLastPathComponent());
  }catch(e){clean();ui.alert('无法打开 GBY-Chart',String(e));fiber.cleanup()}
}
