const { chromium } = require("playwright");
const fs=require("fs");
const truth=JSON.parse(fs.readFileSync("/tmp/bench/truth.json","utf8"));
const lev=(a,b)=>{const m=a.length,n=b.length;let p=Array.from({length:n+1},(_,j)=>j);for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}return p[n]};
const N=s=>s.replace(/\s+/g," ").trim();
(async()=>{
 const port=process.argv[2]||3091;
 const b=await chromium.launch(); const p=await b.newPage();
 await p.goto(`http://localhost:${port}/`); await p.waitForTimeout(1500);
 const click=async t=>{await p.locator(`button:has-text("${t}")`).last().evaluate(e=>e.click()); await p.waitForTimeout(500)};
 await click("Aprendizado").catch(()=>{}); await click("Biblioteca").catch(()=>{}); await click("Meus documentos").catch(()=>{});
 const files=Object.keys(truth).map(f=>"/tmp/bench/"+f);
 const inp=p.locator(`input[type=file][accept*=".epub"]`); for(let i=0;i<files.length;i+=6){ if(i){await p.waitForFunction(()=>/Importar arquivos/.test(document.body.innerText),null,{timeout:600000});} await inp.setInputFiles(files.slice(i,i+6)); await p.waitForTimeout(3000);}
 await p.waitForTimeout(3000); await p.waitForFunction(()=>/Importar arquivos/.test(document.body.innerText),null,{timeout:600000}).catch(()=>console.log("timeout")); console.log("AVISO:",(await p.locator("p.note[role=status]").allInnerTexts()).join(" ").slice(-900));
 const docs=await p.evaluate(()=>new Promise(r=>{const q=indexedDB.open("maximus-library",1);q.onsuccess=()=>{const g=q.result.transaction("docs").objectStore("docs").getAll();g.onsuccess=()=>r(g.result)}}));
 let tot=0,err=0;
 for(const [f,t] of Object.entries(truth)){const d=docs.find(x=>x.nome===f); const o=d?N(d.texto):""; const e=lev(N(t),o); tot+=N(t).length; err+=Math.min(e,N(t).length); console.log(f, d?`${(100*(1-e/N(t).length)).toFixed(2)}% (conf ${d.ocr})`:"FALTOU"); if(e>0&&process.argv[3])console.log("  T:",N(t),"\n  O:",o)}
 console.log("TOTAL", (100*(1-err/tot)).toFixed(2)+"%");
 await b.close();
})();
