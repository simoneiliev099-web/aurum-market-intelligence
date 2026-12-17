// Checks lib/strategyCore.ts with invented prices whose answer is known by hand.
const fs=require('fs'),path=require('path'),root=path.join(__dirname,".."),ts=require(path.join(root,'node_modules/typescript'));
const m={exports:{}};new Function('exports','module',ts.transpileModule(fs.readFileSync(path.join(root,'lib/strategyCore.ts'),'utf8'),{compilerOptions:{module:'commonjs',target:'es2022'}}).outputText)(m.exports,m);
const C=m.exports,ok=(n,c,x='')=>console.log(c?'PASS':'FAIL',n,x),near=(a,b,e=1e-9)=>Math.abs(a-b)<e;
const D0=Math.floor(Date.UTC(2020,0,1)/864e5),days=[];for(let d=D0;days.length<520;d++){const w=new Date(d*864e5).getUTCDay();if(w&&w<6)days.push(d)}
const f=g=>Float64Array.from(days,(_,i)=>g(i));
const p={days,close:new Map([['FLAT',f(()=>50)],['UP',f(i=>100*1.001**i)],['DOWN',f(i=>100*0.999**i)]])};
const all=()=>['FLAT','UP','DOWN'],st=300;
let r=C.simulate(p,all,'12-1',1,st,0);ok('picks the strongest',r.picks.every(x=>x.list[0]==='UP'));
const me=C.monthEnds(days).find(i=>i>=st-1);ok('buys the day AFTER month end and earns from there',near(r.equity.at(-1),1.001**(days.length-1-(me+1)),1e-9));
let c=C.simulate(p,all,'12-1',1,st,.001);ok('one buy costs 0.1%, holding costs nothing',near(c.equity.at(-1)/r.equity.at(-1),.999,1e-9));
let pit=C.simulate(p,i=>['FLAT','DOWN'],'12-1',1,st,0);ok('never buys a company outside the list',pit.picks.every(x=>x.list[0]==='FLAT')&&near(pit.equity.at(-1),1));
// future-only jump: must not change earlier picks
const q={days,close:new Map(p.close)};q.close.set('LATE',f(i=>i<480?10:1000));const l=C.simulate(q,()=>['FLAT','UP','LATE'],'12-1',1,st,0);
ok('does not see the future',l.picks.filter(x=>x.day<days[480]).every(x=>x.list[0]==='UP'));
// delisting: price stops at half value inside a month
const dl={days,close:new Map([['DEAD',f(i=>i<me+6?100*1.001**i:i===me+6?50*1.001**i:NaN)],['FLAT',p.close.get('FLAT')]])};const z=C.simulate(dl,()=>['DEAD','FLAT'],'12-1',1,st,0);
ok('a company that dies keeps its loss',near(z.equity.at(-1),.5*1.001**5,1e-9),z.equity.at(-1));
const s=C.stats(days,[...Array(520)].map((_,i)=>i<260?1+i/260:i<390?1:2));ok('max drawdown',near(s.maxDD,1/(1+259/260)-1));
