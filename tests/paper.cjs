// Runs the real lib/paper.ts on invented journal entries.
const fs=require('fs'),path=require('path'),root=path.join(__dirname,"..");const ts=require(path.join(root,'node_modules/typescript'));
const js=ts.transpileModule(fs.readFileSync(path.join(root,'lib/paper.ts'),'utf8'),{compilerOptions:{module:'commonjs',target:'es2022'}}).outputText;
const m={exports:{}};new Function('require','exports','module',js)(n=>n==='./safety'?{TRADED:['reliable','strength']}:{readStore:async()=>null,writeStore:async()=>{}},m.exports,m);
const P=m.exports,ok=(n,c,x='')=>{console.log(c?'PASS':'FAIL',n,c?'':x);if(!c)process.exitCode=1;},near=(a,b)=>Math.abs(a-b)<1e-6;
const e=(id,sig,ent,exit,ret,kind='strength',horizon=20)=>({id,kind,symbol:id,name:id,cls:'stock',horizon,dir:1,signalDay:sig,entryDay:ent,exitDay:exit,ret,closed:exit!==null,barsHeld:0});
const pot={start:10000,slice:.1,maxOpen:10,accept:()=>true};
let r=P.replay([e('A',10,11,15,.1),e('B',10,11,null,-.05)],pot,0);
ok('paper: 10% each',near(r.open[0].size,1000)&&near(r.closed[0].size,1000));
ok('paper: closed profit counts',near(r.realized,10100),r.realized);
r=P.replay([e('A',10,11,15,.1),e('C',15,16,20,.1)],pot,0);
ok('paper: next trade is sized on the new balance',near(r.closed.find(t=>t.id==='C').size,1010));
const many=Array.from({length:12},(_,i)=>e('S'+String(i).padStart(2,'0'),10,11,null,0));
r=P.replay(many,pot,0);ok('paper: at most 10 open, rest skipped',r.open.length===10&&r.skipped===2,r.open.length+' '+r.skipped);
r=P.replay([e('A',5,6,8,.5),e('B',10,11,15,.1)],pot,9);ok('paper: signals before the start do not count',r.closed.length===1&&r.closed[0].id==='B');
r=P.replay([e('A',10,null,null,null)],pot,0);ok('paper: not opened yet is not a trade',!r.open.length&&!r.closed.length);
const a=JSON.stringify(P.replay(many,pot,0)),b=JSON.stringify(P.replay([...many].reverse(),pot,0));ok('paper: same input, same result',a===b);

// two parts: short (day trades, risky allowed) and long (1 month to 2 years, safer only)
const mix=[e('D1',10,11,11,.02,'test',1),e('D2',10,11,11,-.01,'reliable',1),e('W5',10,11,15,.3,'test',5),e('M1',10,11,30,.1,'strength',20),
  e('Y1',10,11,null,.05,'strength',252),e('RISKY',10,11,30,.5,'test',20)];
const S=P.account(mix,P.POTS.short,0),L=P.account(mix,P.POTS.long,0);
ok('paper: short part starts with 5 000 and long with 5 000',near(S.start,5000)&&near(L.start,5000),S.start+' '+L.start);
ok('paper: short part takes only 1-day trades, risky ones too',S.count===2&&S.closed.every(t=>t.horizon===1)&&S.closed.some(t=>t.kind==='test'));
ok('paper: a day trade is 20% of the short part',near(S.closed[0].size,1000),S.closed[0].size);
ok('paper: long part skips risky and 5-day signals',L.count===1&&L.closed[0].id==='M1'&&L.open.map(t=>t.id).join()==='Y1');
ok('paper: each long term has its own share',near(L.closed[0].size,5000/6/3),L.closed[0].size);
ok('paper: short result',near(S.realized,5000+1000*.02-1000*.01),S.realized);
ok('paper: terms listed',L.terms.map(t=>t.hold).join()==='20,42,63,105,252,504'&&L.terms.find(t=>t.hold===252).open===1);
ok('paper: curve sums the parts',near(L.curve.at(-1)[1],5000+5000/18*.1),L.curve.at(-1));
const sc=[{...e('N1',10,11,11,.01,'test',1),size:.5},{...e('GOLD',10,11,11,.01,'test',1),cls:'commodity'}];const SC=P.account(sc,P.POTS.short,0);
ok('paper: day trades are smaller when the market is nervous',near(SC.closed[0].size,500),SC.closed[0]&&SC.closed[0].size);
ok('paper: no commodities in day trades',SC.count===1&&SC.closed[0].id==='N1');
const CR=P.account([{...e('BTC',10,11,11,.01,'test',1),cls:'crypto'}],P.POTS.short,0);ok('paper: no crypto in day trades',CR.count===0);
