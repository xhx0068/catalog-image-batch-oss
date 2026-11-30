'use strict';
(() => {
  const get = id => document.getElementById(id);
  let results = [], current = 0;
  const sampleRows = [
    ['sample-portrait.jpg',499,900],['sample-wide.png',700,499],['sample-square.webp',500,500],
  ];
  function show(rows, message) {
    results = rows;
    get('audit-status').textContent = message;
    get('audit-results').hidden = !rows.length;
    get('audit-download').disabled = !rows.length;
    get('audit-rows').replaceChildren();
    for(const row of rows) {
      const tr = document.createElement('tr');
      const name = document.createElement('th'); name.scope='row'; name.textContent=row.name; tr.append(name);
      for (const value of [row.width ? row.width + ' × ' + row.height : '—',row.status,row.note]) {
        const td = document.createElement('td'); td.textContent = value; tr.append(td);
      }
      get('audit-rows').append(tr);
    }
  }
  async function dimensions(file) {
    if(!/\.(jpe?g|png|webp)$/i.test(file.name) || file.size > 16000000) return [];
    if(typeof createImageBitmap === 'function') {
      let bitmap;
      try { bitmap = await createImageBitmap(file); return [bitmap.width,bitmap.height]; }
      catch { /* Try the image element available on this device. */ }
      finally { if(bitmap) bitmap.close(); }
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    try {
      return await new Promise(resolve => {
        image.onload = () => resolve([image.naturalWidth,image.naturalHeight]);
        image.onerror = () => resolve([]);
        image.src = url;
      });
    } finally { image.onload = image.onerror = null; URL.revokeObjectURL(url); }
  }
  get('audit-file').addEventListener('change',async ({target}) => {
    const files = Array.from(target.files); target.value='';
    const run = ++current;
    if(files.length > 40) return show([], 'Choose up to 40 images per batch.');
    if(!files.length) return show([], 'Choose local images or try the examples.');
    show([], 'Reading original dimensions…');
    const rows = [];
    for(const file of files) {
      if(run !== current) return;
      let dims;
      try { dims = await dimensions(file); } catch { dims=[]; }
      rows.push(ImageAudit.result(file.name,...dims));
    }
    if(run !== current) return;
    const below = rows.filter(row => row.status === 'Below size minimum').length;
    const unknown = rows.filter(row => !row.width).length;
    show(rows, `${rows.length} files reviewed · ${below} below the size minimum · ${unknown} not checked.`);
  });
  get('audit-example').addEventListener('click', () => {
    current++; show(sampleRows.map(row => ImageAudit.result(...row)), 'Example results: 2 below the size minimum, 1 meets it.');
  });
  get('audit-download').addEventListener('click', () => {
    if(!results.length) return;
    const url = URL.createObjectURL(new Blob([ImageAudit.csv(results)],{type:'text/csv;charset=utf-8'}));
    const a = document.createElement('a'); a.href=url; a.download='image-dimensions-audit.csv';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url),30000);
  });
})();
