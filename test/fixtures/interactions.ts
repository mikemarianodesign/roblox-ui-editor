import type { Doc } from '../../src/core/edits.ts'
const btn=(name:string,x:number,more:any={}):any=>({class:'TextButton',id:name.toLowerCase(),name,...more,props:{Text:name,Size:[0,90,0,44],Position:[0,x,0,10],AutoButtonColor:false,...more.props}})
const page=(name:string,on:boolean):any=>({class:'Frame',id:name.toLowerCase(),name,props:{Visible:on,Size:[1,-20,1,-170],Position:[0,10,0,160],BackgroundColor3:on?'#446688':'#884466'}})
const sel={when:{':Selected':{BackgroundColor3:'#22aa55'}},transition:{time:0.2}}
export const doc:Doc={version:1,
 components:[{class:'Frame',id:'vol',name:'VolumeRow',props:{Size:[0,320,0,40],BackgroundTransparency:1},children:[{class:'TextLabel',id:'vv',name:'Value',props:{Text:'',Size:[0,60,1,0],Position:[1,-60,0,0]}},{class:'Frame',id:'vt',name:'Track',props:{Size:[0,240,0,12],Position:[0,10,0,14]},interaction:{does:'Slider',value:50,fill:'vf',handle:'vh',label:'vv',suffix:'%'},children:[{class:'Frame',id:'vf',name:'Fill',props:{Size:[0.5,0,1,0],BackgroundColor3:'#22aa55'}},{class:'Frame',id:'vh',name:'Knob',props:{Size:[0,28,0,28],AnchorPoint:[0.5,0.5],Position:[0.5,0,0.5,0],BackgroundColor3:'#ffcc00'}}]}]}],
 screens:[
 {class:'ScreenGui',id:'hud',name:'HUD',props:{ResetOnSpawn:false,ZIndexBehavior:'Sibling'},children:[btn('ShopBtn',200,{...sel,interaction:{does:'OpenClose',target:'shop'}}),btn('SetBtn',300,{interaction:{does:'Open',target:'panel'}})]},
 {class:'ScreenGui',id:'shop',name:'Shop',props:{ResetOnSpawn:false,Enabled:false,ZIndexBehavior:'Sibling',DisplayOrder:5},children:[
   {class:'Frame',id:'win',name:'Window',props:{Size:[0,360,0,250],Position:[0.5,0,0.5,30],AnchorPoint:[0.5,0.5]},when:{},motion:{from:'Scale',time:0.4,style:'Back'},children:[
     btn('Close',260,{interaction:{does:'Close',target:'shop'}}),
     {class:'Frame',id:'tabs',name:'Tabs',props:{Size:[1,0,0,50],Position:[0,0,0,60],BackgroundTransparency:1},children:[btn('Pets',10,{...sel,interaction:{does:'Tab',target:'petspage'}}),btn('Eggs',110,{...sel,interaction:{does:'Tab',target:'eggspage'}})]},
     page('PetsPage',true),page('EggsPage',false)]}]},
 {class:'ScreenGui',id:'settings',name:'Settings',props:{ResetOnSpawn:false,ZIndexBehavior:'Sibling',DisplayOrder:6},children:[
   {class:'Frame',id:'panel',name:'Panel',props:{Visible:false,Size:[0,360,0,220],Position:[0,20,0,80]},when:{'@Short':{Position:[0,40,0,60]}},motion:{from:'Bottom',time:0.4},children:[
     btn('Done',260,{interaction:{does:'Close',target:'panel'}}),
     btn('Music',10,{...sel,interaction:{does:'Switch',value:true},children:[{class:'Frame',id:'dot',name:'Dot',props:{Size:[0,20,0,20],Position:[0,2,0,2]},when:{':Selected':{Position:[1,-22,0,2]}},transition:{time:0.2}}]}),
     {class:'Frame',id:'r1',name:'Row',component:'vol',props:{Position:[0,10,0,80]}},{class:'Frame',id:'r2',name:'Row',component:'vol',props:{Position:[0,10,0,130]},over:{vt:{interaction:{does:'Slider',value:20}}}}]}]}],
 queries:[{name:'Short',MaxSize:[100000,500]}]}
