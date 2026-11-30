(function (root) {
  'use strict';
  const min = 500;
  function result(name, width, height) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1)
      return {name, status:'Not checked', note:'Image not readable'};
    const meets = width >= min && height >= min;
    return {name, width, height, status:meets?'Meets size minimum':'Below size minimum',
      note:meets?'No size change indicated':'Review or locate a higher-resolution original'};
  }
  function csv(rows) {
    const escape = value => {
      let s = String(value ?? '');
      if (/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g,'""') + '"';
    };
    return '\ufeff' + [['Original filename','Original width (px)','Original height (px)','Size result','Next step'], ...rows.map(r=>[r.name,r.width,r.height,r.status,r.note])].map(row=>row.map(escape).join(',')).join('\r\n') + '\r\n';
  }
  if (typeof module === 'object' && module.exports) module.exports = {result,csv};
  else root.ImageAudit = {result,csv};
})(globalThis);
