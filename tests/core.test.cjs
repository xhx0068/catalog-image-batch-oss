const test = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, writeFileSync, rmSync } = require("node:fs");
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const C = require("../dist/catalog-core.js");
test("short side, no upscaling and centering", () => {
  assert.deepEqual(C.dimensions(4000,2000,1000,1000,"pad"),
    {width:1000,height:1000,dw:1000,dh:500,x:0,y:250});
  assert.deepEqual(C.dimensions(320,240,800,800,"fit"),
    {width:320,height:240,dw:320,dh:240,x:0,y:0});
  assert.deepEqual(C.dimensions(400,800,1200,1200,"crop"),
    {width:1200,height:1200,dw:1200,dh:2400,x:0,y:-600});
  assert.throws(() => C.dimensions(8000,8000,1200,1200,"fit"), /dimensions/);
  assert.throws(() => C.dimensions(400,800,9999,1200,"fit"), /dimensions/);
});
test("file shape and limits", () => {
  const good = {name:"SHOE.JPG",size:100,type:"image/jpeg"};
  assert.equal(C.fileIssue(good,0,0),"");
  assert.match(C.fileIssue({...good,name:"shoe.svg"},0,0),/JPEG/);
  assert.match(C.fileIssue(good,30,0),/30/);
  assert.match(C.fileIssue({...good,size:0},0,0),/empty/);
  assert.match(C.fileIssue({...good,size:C.limits.fileBytes+1},0,0),/15 MB/);
  assert.match(C.fileIssue(good,0,C.limits.inputBytes),/120 MB/);
});
test("flattens unsafe names and resolves collisions", () => {
  const names = new Set();
  assert.equal(C.outputName("../Épic/cup.JPG","",0,"image/webp",names),"epic-cup.webp");
  assert.equal(C.outputName("epic cup.png","",1,"image/webp",names),"epic-cup-2.webp");
  assert.equal(C.outputName("pot.jpg","Série / A",4,"image/jpeg",names),"serie-a-05.jpg");
  assert.equal(C.outputName("壺.jpg","",5,"image/png",names),"product.png");
});
test("ZIP passes independent tool CRC and extraction", async () => {
  const tmp = mkdtempSync(join(tmpdir(),"catalogzip-"));
  try {
    const first = Buffer.from("alpha");
    const second = Buffer.from([0,1,200,255]);
    assert.equal(C.crc32(Buffer.from("123456789")),0xcbf43926);
    const file = join(tmp,"catalog.zip");
    const zip = await C.makeZip([{name:"first.jpg",blob:new Blob([first])},{name:"second.png",blob:new Blob([second])}]);
    writeFileSync(file,Buffer.from(await zip.arrayBuffer()));
    assert.match(execFileSync("unzip",["-t",file],{encoding:"utf8"}),/No errors detected/);
    assert.deepEqual(execFileSync("unzip",["-p",file,"first.jpg"]),first);
    assert.deepEqual(execFileSync("unzip",["-p",file,"second.png"]),second);
    await assert.rejects(C.makeZip([{name:"../a.jpg",blob:new Blob([first])}]),/Unsafe/);
    await assert.rejects(C.makeZip([]),/count/);
  } finally { rmSync(tmp,{recursive:true,force:true}); }
});
