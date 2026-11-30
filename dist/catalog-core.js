((root, factory) => {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CatalogCore = factory();
})(globalThis, () => {
  "use strict";
  const limits = Object.freeze({ files: 30, fileBytes: 15 * 1024 ** 2, inputBytes: 120 * 1024 ** 2,
    outputBytes: 100 * 1024 ** 2, pixels: 40e6, edge: 8192 });
  const extensions = Object.freeze({ "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" });
  const allowed = /\.(?:jpe?g|png|webp)$/i;
  const types = /^(?:image\/(?:jpe?g|png|webp)|application\/octet-stream)?$/i;
  function fileIssue(file, acceptedCount, bytes) {
    if (!allowed.test(file.name) || !types.test(file.type || "")) return "Choose a JPEG, PNG or WebP image.";
    if (acceptedCount >= limits.files) return "Batch limit of 30 images reached.";
    if (!file.size) return "This file is empty.";
    if (file.size > limits.fileBytes) return "Larger than 15 MB.";
    if (bytes + file.size > limits.inputBytes) return "Batch exceeds 120 MB.";
    return "";
  }
  const clean = text => String(text || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 56).replace(/-+$/g, "");
  function outputName(file, prefix, index, mime, seen) {
    const base = clean(prefix) || clean(file.replace(/\.[^.]+$/, "")) || "product";
    const ext = extensions[mime];
    if (!ext) throw new Error("Unknown output format.");
    const stem = clean(prefix) ? base + "-" + String(index + 1).padStart(2, "0") : base;
    let name = stem + "." + ext;
    let suffix = 2;
    while (seen.has(name)) name = stem + "-" + suffix++ + "." + ext;
    seen.add(name);
    return name;
  }
  function dimensions(sw, sh, width, height, mode) {
    if (![sw, sh, width, height].every(x => Number.isInteger(x) && x > 0) ||
        sw > limits.edge || sh > limits.edge || sw * sh > limits.pixels ||
        width > 2400 || height > 2400) throw new Error("Unsupported image dimensions.");
    if (!["fit", "pad", "crop"].includes(mode)) throw new Error("Unknown resize mode.");
    if (mode === "crop") {
      const scale = Math.max(width / sw, height / sh);
      const dw = Math.ceil(sw * scale), dh = Math.ceil(sh * scale);
      return { width, height, dw, dh, x: Math.floor((width - dw) / 2), y: Math.floor((height - dh) / 2) };
    }
    const s = Math.min(1, width / sw, height / sh);
    const dw = Math.max(1, Math.round(sw * s)), dh = Math.max(1, Math.round(sh * s));
    if (mode === "fit") return { width: dw, height: dh, dw, dh, x: 0, y: 0 };
    return { width, height, dw, dh, x: Math.floor((width - dw) / 2), y: Math.floor((height - dh) / 2) };
  }
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let r = n;
    for (let i = 0; i < 8; i++) r = (r >>> 1) ^ ((r & 1) ? 0xedb88320 : 0);
    crcTable[n] = r;
  }
  function crc32(bytes) {
    let c = 0xffffffff;
    for (const b of bytes) c = (c >>> 8) ^ crcTable[(c ^ b) & 255];
    return (c ^ 0xffffffff) >>> 0;
  }
  function header(size, fields) {
    const bytes = new Uint8Array(size), view = new DataView(bytes.buffer);
    for (const [width, offset, val] of fields) view[width === 2 ? "setUint16" : "setUint32"](offset, val, true);
    return bytes;
  }
  async function makeZip(items) {
    if (!items.length || items.length > limits.files) throw new Error("Unexpected ZIP item count.");
    const local = [], central = [], known = new Set();
    let offset = 0, centralSize = 0, total = 0;
    for (const { name, blob } of items) {
      if (!/^[a-z0-9-]+\.(?:webp|jpg|png)$/.test(name) || known.has(name)) throw new Error("Unsafe or duplicate ZIP filename.");
      known.add(name);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      total += bytes.length;
      if (total > limits.outputBytes) throw new Error("Export exceeds the 100 MB ZIP limit.");
      const encoded = new TextEncoder().encode(name), crc = crc32(bytes), size = bytes.length, n = encoded.length;
      const l = header(30, [[4,0,0x04034b50],[2,4,20],[2,12,0x0021],[4,14,crc],[4,18,size],[4,22,size],[2,26,n]]);
      const c = header(46, [[4,0,0x02014b50],[2,4,20],[2,6,20],[2,14,0x0021],[4,16,crc],[4,20,size],[4,24,size],[2,28,n],[4,42,offset]]);
      local.push(l, encoded, blob); central.push(c, encoded);
      offset += l.length + n + size; centralSize += c.length + n;
    }
    const end = header(22, [[4,0,0x06054b50],[2,8,items.length],[2,10,items.length],[4,12,centralSize],[4,16,offset]]);
    return new Blob([...local, ...central, end], {type:"application/zip"});
  }
  return { limits, extensions, fileIssue, outputName, dimensions, makeZip, crc32 };
});
