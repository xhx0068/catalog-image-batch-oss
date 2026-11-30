const {test}=require('node:test');
const assert=require('node:assert/strict');
const {result,csv}=require('../dist/audit/core.js');
test('threshold applies to both dimensions, inclusive at 500',()=>{
  assert.equal(result('portrait.jpg',499,900).status,'Below size minimum');
  assert.equal(result('landscape.png',700,499).status,'Below size minimum');
  assert.equal(result('square.webp',500,500).status,'Meets size minimum');
  assert.equal(result('bad.jpg',0,900).status,'Not checked');
  assert.equal(result('too-large.webp').width,undefined);
});
test('CSV quotes and preserves original identifiers without executing formula-like names',()=>{
  const rows=[result('商品,"001".jpg',499,900),result('=1+1.jpg',500,500),result('broken.webp')];
  const out=csv(rows);
  assert.match(out,/"商品,""001"".jpg","499","900","Below size minimum"/);
  assert.match(out,/"'=1\+1.jpg","500","500","Meets size minimum"/);
  assert.match(out,/"broken.webp","","","Not checked"/);
});
test('sample and actual file flow produce statuses, CSV and reject oversize without decoding',async()=>{
  const vm=require('node:vm'),fs=require('node:fs'), path=require('node:path');
  const base=path.join(__dirname,'../dist/audit');
  function el(){return {on:{},children:[],addEventListener(k,f){this.on[k]=f},append(x){this.children.push(x)},replaceChildren(){this.children=[]},click(){this.clicked=true},remove(){}}}
  const names=[...fs.readFileSync(path.join(base,'index.html'),'utf8').matchAll(/id="([^"]+)"/g)].map(m=>m[1]);
  const ids=Object.fromEntries(names.map(n=>[n,el()]));
  let blob,decoded=0,closed=0;
  const globals={document:{body:el(),getElementById:id=>ids[id],createElement:el},Blob,URL:{createObjectURL:b=>(blob=b,'blob:test')},setTimeout(){},async createImageBitmap(f){decoded++;return {width:f.w,height:f.h,close(){closed++}}}};
  const context=vm.createContext(globals);
  for(const file of ['core.js','audit.js']) vm.runInContext(fs.readFileSync(path.join(base,file),'utf8'),context);
  ids['audit-example'].on.click();
  assert.equal(ids['audit-rows'].children.length,3);
  assert.equal(ids['audit-download'].disabled,false);
  await ids['audit-file'].on.change({target:{files:[{name:'a.jpg',size:12,w:499,h:900},{name:'b.png',size:12,w:500,h:500},{name:'big.webp',size:16000001}]}});
  assert.match(ids['audit-status'].textContent,/1 below.*1 not checked/);
  assert.equal(decoded,2); assert.equal(closed,2);
  ids['audit-download'].on.click();
  assert.match(await blob.text(),/"a.jpg","499","900"/);
  assert.match(await blob.text(),/"big.webp","","","Not checked"/);
});
