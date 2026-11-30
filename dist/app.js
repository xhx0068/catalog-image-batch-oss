(() => {
  "use strict";
  const C = window.CatalogCore, el = id => document.getElementById(id);
  const UI = Object.fromEntries("files dropzone demo clear import-status sources settings preset mode mode-hint custom width height format quality quality-row quality-value prefix run zip output problems process-status".split(" ").map(k => [k, el(k)]));
  const fileInputs = ["files","demo","clear"];
  const fields = ["preset","mode","width","height","format","quality","prefix"];
  let queue = [], results = [], exportUrl = "", busy = false, makingDemo = false, dragDepth = 0;
  const number = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
  const kb = bytes => bytes < 1024 ** 2 ? number.format(bytes / 1024) + " KB" : number.format(bytes / 1024 ** 2) + " MB";
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  function node(tag, text, cls) {
    const result = document.createElement(tag);
    if (text !== undefined) result.textContent = text;
    if (cls) result.className = cls;
    return result;
  }
  function sync() {
    for (const name of fileInputs) UI[name].disabled = busy || makingDemo;
    for (const name of fields) UI[name].disabled = busy;
    UI.quality.disabled = busy || UI.format.value === "image/png";
    UI.run.disabled = busy || makingDemo || !queue.length;
    UI.clear.hidden = !queue.length;
    UI.settings.setAttribute("aria-busy", String(busy));
    UI.zip.disabled = busy;
    UI.custom.hidden = UI.preset.value !== "custom";
    UI["quality-row"].hidden = UI.format.value === "image/png";
    UI["quality-value"].textContent = UI.quality.value + "%";
    UI["mode-hint"].textContent = ({
      pad: "Exact canvas size with a white backdrop. Small originals are not enlarged.",
      fit: "Keeps proportions and stays within both dimensions. Small originals are not enlarged.",
      crop: "Fills the exact size, cropping from the center. Small originals may be enlarged."
    })[UI.mode.value];
  }
  function resetResults(message = "Processed files and size comparisons will appear here.") {
    for (const r of results) URL.revokeObjectURL(r.url);
    if (exportUrl) URL.revokeObjectURL(exportUrl);
    exportUrl = ""; results = [];
    UI.output.replaceChildren(); UI.output.hidden = true;
    UI.problems.replaceChildren(); UI.problems.hidden = true;
    UI.zip.hidden = true;
    UI["process-status"].textContent = message;
  }
  function showQueue() {
    UI.sources.replaceChildren();
    const total = queue.reduce((sum, f) => sum + f.size, 0);
    for (const [index, file] of queue.entries()) {
      const row = node("li"), end = node("small", kb(file.size));
      const remove = node("button", "×", "remove");
      remove.type = "button";
      remove.disabled = busy || makingDemo;
      remove.setAttribute("aria-label", "Remove " + file.name);
      remove.addEventListener("click", () => {
        queue.splice(index, 1); resetResults(); showQueue();
        UI["import-status"].textContent = "Removed " + file.name + ".";
        (UI.sources.querySelectorAll("button")[Math.min(index, queue.length - 1)] || UI.files).focus();
      });
      end.append(remove);
      row.append(node("span", file.name), end); UI.sources.append(row);
    }
    UI.sources.setAttribute("aria-label", queue.length ? "Queue: " + queue.length + " images, " + kb(total) : "Queue");
    sync();
  }
  function add(files) {
    const errors = [];
    let accepted = 0, total = queue.reduce((sum, f) => sum + f.size, 0);
    for (const file of files) {
      const problem = C.fileIssue(file, queue.length, total);
      if (problem) { errors.push(file.name + ": " + problem); continue; }
      if (queue.some(x => x.name === file.name && x.size === file.size && x.lastModified === file.lastModified)) {
        errors.push(file.name + ": already queued."); continue;
      }
      queue.push(file); total += file.size; accepted++;
    }
    if (accepted) resetResults();
    showQueue();
    const summary = accepted ? accepted + (accepted === 1 ? " image added." : " images added.") : "No new images added.";
    UI["import-status"].textContent = [summary, ...errors.slice(0,3), ...(errors.length > 3 ? ["+" + (errors.length - 3) + " more skipped."] : [])].join(" ");
  }
  UI.files.addEventListener("change", () => { if (!busy && !makingDemo) add(UI.files.files); UI.files.value = ""; });
  UI.clear.addEventListener("click", () => { queue = []; resetResults(); showQueue(); UI["import-status"].textContent = "Queue cleared."; UI.files.focus(); });
  for (const event of ["dragover","drop"]) document.addEventListener(event, e => {
    if (Array.from(e.dataTransfer?.types || []).includes("Files")) e.preventDefault();
  });
  UI.dropzone.addEventListener("dragenter", e => {
    if (!Array.from(e.dataTransfer?.types || []).includes("Files")) return;
    e.preventDefault(); dragDepth++;
    if (!busy && !makingDemo) UI.dropzone.classList.add("active");
  });
  UI.dropzone.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) UI.dropzone.classList.remove("active");
  });
  UI.dropzone.addEventListener("drop", e => {
    e.preventDefault(); dragDepth = 0; UI.dropzone.classList.remove("active");
    if (!busy && !makingDemo && e.dataTransfer.files.length) add(e.dataTransfer.files);
  });
  function canvas(w, h) {
    const surface = document.createElement("canvas"); surface.width = w; surface.height = h;
    const ctx = surface.getContext("2d");
    if (!ctx) throw new Error("This browser could not create an image canvas.");
    return { surface, ctx };
  }
  function blobFrom(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (!blob) return reject(new Error("The browser could not encode this image."));
        if (blob.type !== mime) return reject(new Error("This browser does not support this output format. Try JPEG or PNG."));
        resolve(blob);
      }, mime, quality);
    });
  }
  async function sample(name, w, h, bg, shade, accent, type) {
    const {surface,ctx} = canvas(w,h);
    try {
      ctx.fillStyle = bg; ctx.fillRect(0,0,w,h);
      ctx.save();
      ctx.translate(w/2,h/2);
      const scale = Math.min(w,h)/340;
      ctx.scale(scale,scale);
      ctx.fillStyle = shade + "20";
      ctx.beginPath(); ctx.ellipse(9,72,92,18,0,0,Math.PI*2); ctx.fill();
      ctx.rotate(-.11);
      if (type === "cup") {
        ctx.strokeStyle = shade; ctx.lineWidth = 12;
        ctx.beginPath(); ctx.arc(48,-7,25,-1.12,1.16); ctx.stroke();
        ctx.fillStyle = shade;
        ctx.beginPath(); ctx.roundRect(-54,-49,109,102,[8,8,31,31]); ctx.fill();
        ctx.fillStyle = accent; ctx.beginPath(); ctx.ellipse(0,-48,53,9,0,0,Math.PI*2); ctx.fill();
      } else if (type === "soap") {
        ctx.fillStyle = shade; ctx.beginPath(); ctx.roundRect(-66,-50,132,106,14); ctx.fill();
        ctx.fillStyle = accent; ctx.fillRect(-66,-16,132,38);
        ctx.strokeStyle = shade; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0,2,10,0,Math.PI*2); ctx.stroke();
      } else {
        ctx.fillStyle = shade; ctx.beginPath(); ctx.roundRect(-40,-49,80,112,16); ctx.fill();
        ctx.fillStyle = accent; ctx.fillRect(-40,-17,80,45);
        ctx.fillStyle = shade; ctx.beginPath(); ctx.roundRect(-25,-72,50,28,5); ctx.fill();
      }
      ctx.restore();
      return new File([await blobFrom(surface,"image/png")], name + ".png", {type:"image/png",lastModified:0});
    } finally { surface.width = 1; surface.height = 1; }
  }
  UI.demo.addEventListener("click", async () => {
    makingDemo = true; showQueue();
    try {
      const demos = await Promise.all([
        sample("citrus-hand-wash",980,780,"#e5ecd4","#546a48","#c3d77a","bottle"),
        sample("clay-espresso-cup",820,1060,"#fae2c7","#ab512c","#e6a079","cup"),
        sample("sea-salt-soap",1180,680,"#dce9f2","#35667e","#b6d4dd","soap")
      ]);
      add(demos);
    } catch { UI["import-status"].textContent = "Samples could not be created in this browser. You can still choose your own images."; }
    finally { makingDemo = false; showQueue(); }
  });
  const decoder = async file => {
    if (typeof createImageBitmap === "function") {
      try {
        const bitmap = await createImageBitmap(file, {imageOrientation:"from-image"});
        return { image: bitmap, w: bitmap.width, h: bitmap.height, release: () => bitmap.close() };
      } catch { /* Older implementations can still decode via Image. */ }
    }
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise((resolve,reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("Could not read this image. It may be damaged or mislabeled."));
        image.src = url;
      });
      return {image, w:image.naturalWidth, h:image.naturalHeight, release: () => URL.revokeObjectURL(url)};
    } catch (err) { URL.revokeObjectURL(url); throw err; }
  };
  function settings() {
    const [width,height] = UI.preset.value === "custom"
      ? [UI.width.valueAsNumber,UI.height.valueAsNumber] : UI.preset.value.split("x").map(Number);
    if (![width,height].every(x => Number.isInteger(x) && x >= 64 && x <= 2400)) throw new Error("Enter whole-number dimensions between 64 and 2400 px.");
    return {width, height, mode:UI.mode.value, mime:UI.format.value, quality:Number(UI.quality.value)/100, prefix:UI.prefix.value};
  }
  async function convert(file, opts, index, names) {
    const decoded = await decoder(file);
    let surface;
    try {
      const dims = C.dimensions(decoded.w,decoded.h,opts.width,opts.height,opts.mode);
      const p = canvas(dims.width,dims.height); surface = p.surface;
      if (opts.mode === "pad" || opts.mime === "image/jpeg") {
        p.ctx.fillStyle = "#ffffff"; p.ctx.fillRect(0,0,dims.width,dims.height);
      }
      p.ctx.imageSmoothingQuality = "high";
      p.ctx.drawImage(decoded.image,dims.x,dims.y,dims.dw,dims.dh);
      const blob = await blobFrom(surface,opts.mime,opts.quality);
      return {name:C.outputName(file.name,opts.prefix,index,opts.mime,names),blob,sourceBytes:file.size, width:dims.width,height:dims.height};
    } finally {
      if (surface) { surface.width = 1; surface.height = 1; }
      decoded.release();
    }
  }
  function display(item) {
    const card = node("li"), img = node("img");
    img.src = item.url; img.alt = ""; img.loading = "lazy"; img.decoding = "async";
    const link = node("a","Download image"); link.href = item.url; link.download = item.name;
    link.setAttribute("aria-label","Download " + item.name);
    const delta = Math.round((item.blob.size / item.sourceBytes - 1) * 100);
    card.append(img,node("strong",item.name),node("span",item.width + " × " + item.height + " · " + kb(item.blob.size)),
      node("span",delta === 0 ? "About the same size" : Math.abs(delta) + "% " + (delta < 0 ? "smaller" : "larger") + " than source"),link);
    UI.output.append(card);
  }
  UI.settings.addEventListener("input", () => {
    if (results.length) resetResults("Settings changed. Process the images again to get a new export.");
    sync();
  });
  UI.settings.addEventListener("submit", async e => {
    e.preventDefault();
    if (!queue.length || busy || makingDemo) return;
    resetResults(); let opts;
    try { opts = settings(); } catch(err) { UI["process-status"].textContent = err.message; return; }
    busy = true; showQueue();
    const names = new Set(), errors = [];
    try {
      let outputSize = 0;
      for (const [index,file] of queue.entries()) {
        UI["process-status"].textContent = "Processing image " + (index + 1) + " of " + queue.length + "…";
        await tick();
        try {
          const output = await convert(file,opts,index,names);
          if (outputSize + output.blob.size > C.limits.outputBytes) throw new Error("Export limit reached. Try smaller dimensions or a smaller batch.");
          outputSize += output.blob.size;
          output.url = URL.createObjectURL(output.blob);
          results.push(output); display(output); UI.output.hidden = false;
        } catch(err) { errors.push(file.name + ": " + (err.message || "Could not convert this file.")); }
      }
      if (errors.length) {
        UI.problems.append(...errors.map(error => node("li",error))); UI.problems.hidden = false;
      }
      if (results.length) {
        UI["process-status"].textContent = "Packing " + results.length + " " + (results.length === 1 ? "image" : "images") + "…";
        try {
          exportUrl = URL.createObjectURL(await C.makeZip(results)); UI.zip.hidden = false;
        } catch(err) { UI.problems.append(node("li","ZIP unavailable: " + err.message)); UI.problems.hidden = false; }
      }
      UI["process-status"].textContent = results.length + " of " + queue.length + " images processed."
        + (errors.length ? " " + errors.length + " skipped; see details below." : "");
    } finally { busy = false; showQueue(); }
  });
  UI.zip.addEventListener("click", () => {
    if (!exportUrl || busy) return;
    const link = node("a"); link.href = exportUrl; link.download = "catalog-images.zip";
    document.body.append(link); link.click(); link.remove();
  });
  sync();
})();
