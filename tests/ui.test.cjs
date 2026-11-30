const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const C = require("../dist/catalog-core.js");
const html = readFileSync(join(__dirname,"../dist/index.html"),"utf8");
const script = readFileSync(join(__dirname,"../dist/app.js"),"utf8");
class El {
  constructor(tag = "") {
    this.tag = tag; this.children = []; this.handlers = {}; this.attrs = {};
    this.classList = { add() {}, remove() {} }; this.value = ""; this.hidden = false; this.disabled = false;
  }
  append(...kids) { this.children.push(...kids); }
  replaceChildren(...kids) { this.children = kids; }
  setAttribute(key,value) { this.attrs[key] = value; }
  addEventListener(key,cb) { this.handlers[key] = cb; }
  querySelectorAll() { return []; }
  click() {}
  focus() {}
  remove() {}
  async dispatch(name) {
    const callback = this.handlers[name];
    if (!callback) throw Error("No handler for " + name);
    await callback({preventDefault(){}});
  }
}
test("sample to processing to downloads (mocked canvas and document)", async () => {
  const elements = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m => [m[1],new El()]));
  Object.assign(elements.preset,{value:"1200x1200"});
  Object.assign(elements.mode,{value:"pad"});
  Object.assign(elements.format,{value:"image/webp"});
  Object.assign(elements.quality,{value:"82"});
  Object.assign(elements.prefix,{value:"New Shop"});
  const urls = new Map(), revoked = [];
  const body = new El();
  const doc = {
    getElementById: id => elements[id],
    addEventListener(){},
    body,
    createElement(tag) {
      if (tag !== "canvas") return new El(tag);
      const ctx = new Proxy({}, {get: (_,key) => () => {},set: () => true});
      return {getContext: () => ctx, toBlob(cb,type){cb(new Blob(["mock image"],{type}));}};
    }
  };
  class Fixture extends Blob {
    constructor(bits,name,opts) { super(bits,opts); this.name = name; this.lastModified = opts.lastModified; }
  }
  vm.runInNewContext(script,{
    window:{CatalogCore:C},document:doc, File:Fixture, setTimeout,
    URL:{createObjectURL(blob){const id = "blob:" + urls.size; urls.set(id,blob); return id;},revokeObjectURL(id){revoked.push(id);}},
    async createImageBitmap(){return {width:900,height:600,close(){}};}
  });
  assert.equal(elements.run.disabled,true);
  await elements.demo.dispatch("click");
  assert.equal(elements.sources.children.length,3);
  assert.equal(elements.run.disabled,false);
  await elements.settings.dispatch("submit");
  assert.equal(elements["process-status"].textContent,"3 of 3 images processed.");
  assert.equal(elements.output.children.length,3);
  assert.equal(elements.output.children[0].children[1].textContent,"new-shop-01.webp");
  assert.match(elements.output.children[0].children[2].textContent,/1200 × 1200/);
  await elements.zip.dispatch("click");
  assert.equal(body.children[0].download,"catalog-images.zip");
  const archive = urls.get(body.children[0].href);
  assert.equal(archive.type,"application/zip");
  assert.match(Buffer.from(await archive.arrayBuffer()).toString("utf8"),/new-shop-03.webp/);
  elements.prefix.value = "";
  await elements.settings.dispatch("input");
  assert.equal(elements.output.hidden,true);
  assert.equal(elements.zip.hidden,true);
  assert.equal(revoked.length,4);
});
