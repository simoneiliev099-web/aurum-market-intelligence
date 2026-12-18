// Runs the real lib/journal.ts with an in-memory store and invented prices.
const fs=require('fs'),path=require('path'),root=path.join(__dirname,"..");const ts=require(path.join(root,'node_modules/typescript'));
const js=ts.transpileModule(fs.readFileSync(path.join(root,'lib/journal.ts'),'utf8'),{compilerOptions:{module:'commonjs',target:'es2022'}}).outputText;
let db=null;const m={exports:{}};const risk={exports:{}};new Function('exports','module',ts.transpileModule(fs.readFileSync(path.join(root,'lib/risk.ts'),'utf8'),{compilerOptions:{module:'commonjs',target:'es2022'}}).outputText)(risk.exports,risk);
new Function('require','exports','module',js)(n=>n==='./risk'?risk.exports:n==='./paper'?{updatePaper:async()=>{}}:n==='./store'?{readStore:async()=>db&&JSON.parse(JSON.stringify(db)),writeStore:async(_,v)=>{db=v}}:{COST:{stock:.001,crypto:.003},LONG_HOLDS:[42,63,105,252,504]},m.exports,m);
const J=m.exports,D=Math.floor(Date.now()/864e5),ok=(n,c,x='')=>console.log(c?'PASS':'FAIL',n,x);
const bars=(from,to,o,c)=>{const r=[];for(let d=from;d<=to;d++)r.push({t:d*86400+50000,o:o(d),h:0,l:0,c:c(d),v:1});return r};
const row=(s,diff)=>({symbol:s,name:s,cls:'stock',rank:.9,above200:true,day1:{diff:0,p:.5,reliable:false},m5:{diff,p:.6,reliable:false},m20:{diff:0,p:.5,reliable:false}});
(async()=>{const S=D-10;
 const px=bars(S-3,D,d=>d===S+1?100:200,d=>d===S+5?110:150), spy=bars(S-3,D,()=>100,d=>d===S+5?102:101);
 const b={day:S,at:S*864e5+1000,rows:[row('UP',.05),row('DOWN',-.05)]};
 const upto=(a,d)=>a.filter(x=>Math.floor(x.t/86400)<=d),M=d=>new Map([['UP',upto(px,d)],['DOWN',upto(px,d)],['SPY',upto(spy,d)]]);
 await J.updateJournal(b,M(S));ok('signal day bar is not used for entry',db.every(e=>e.entry===null));
 const n=db.length;await J.updateJournal({...b},M(S));ok('no duplicates on the same day',db.length===n,n);
 const b2={day:S+3,at:(S+3)*864e5+1000,rows:[]};await J.updateJournal(b2,M(S+3));const u=()=>db.find(e=>e.symbol==='UP'&&e.kind==='test'),dn=()=>db.find(e=>e.symbol==='DOWN'&&e.kind==='test');
 ok('entry is next open',u().entry===100);ok('still open after 3 bars',!u().closed&&u().barsHeld===3);
 await J.updateJournal(b2,M(D));ok('closes after 5 bars at that close',u().closed&&u().exitDay===S+5&&Math.abs(u().ret-.099)<1e-9,u().ret);
 ok('wrong direction counts as a loss',dn().closed&&Math.abs(dn().ret+.101)<1e-9,dn().ret);ok('benchmark',Math.abs(u().bench-.02)<1e-9,u().bench);
 ok('20-day entry still open',db.filter(e=>e.horizon===20).every(e=>!e.closed));
 const before=JSON.stringify(u());await J.updateJournal(b2,new Map([['UP',bars(S-3,D,()=>1,()=>1)]]));ok('closed entries never change',JSON.stringify(u())===before);
 const s=(await J.getJournal()).summary.find(x=>x.kind==='test');ok('summary 1 right of 2',s.right===1&&s.closed===2);

 // day trade: buy at the next open, sell at that day's close
 db=null;const T=D-6,dp=bars(T-3,D,d=>d===T+1?100:90,d=>d===T+1?103:95),drow={...row('DAY',0),day1:{diff:.03,p:.55,reliable:false}};
 const M2=d=>new Map([['DAY',upto(dp,d)]]);await J.updateJournal({day:T,at:T*864e5+1000,rows:[drow]},M2(T));
 const de=()=>db.find(e=>e.symbol==='DAY'&&e.horizon===1);ok('day trade is recorded',!!de()&&de().kind==='test');
 await J.updateJournal({day:T+1,at:(T+1)*864e5+1000,rows:[]},M2(T+3));ok('day trade: in at the open, out at the same close',de().closed&&de().entryDay===T+1&&de().exitDay===T+1&&Math.abs(de().ret-.029)<1e-9,JSON.stringify(de()));
 ok('long-term picks are recorded for 2 months to 2 years',[42,63,105,252,504].every(h=>db.some(e=>e.horizon===h&&e.kind==='strength')));

 // day trade with a stop: typical range 10% (h-l over o), stop at 15% below the open
 db=null;const U=D-6,sp=bars(U-25,D,()=>100,()=>100).map(b=>({...b,h:105,l:95}));const hit=sp.find(b=>Math.floor(b.t/86400)===U+1);hit.l=80;hit.c=99;
 const srow={...row('STOP',0),day1:{diff:.03,p:.55,reliable:false}};await J.updateJournal({day:U,at:U*864e5+1000,rows:[srow],vix:35},new Map([['STOP',upto(sp,U)]]));
 await J.updateJournal({day:U+1,at:(U+1)*864e5+1000,rows:[]},new Map([['STOP',upto(sp,U+3)]]));const se=db.find(e=>e.symbol==='STOP');
 ok('day trade: stop at 1.5x the usual range',se.stopped&&Math.abs(se.stop-.15)<1e-9&&Math.abs(se.ret-(-.15-.001))<1e-9,JSON.stringify(se));
 ok('day trade: smaller size when nervous',Math.abs(se.size-.25)<1e-9,se.size);
})();
