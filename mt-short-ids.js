(function () {
  'use strict';

  function pad(value, length) {
    return String(value).padStart(length, '0');
  }

  function nextSequentialId(rows, field, prefix, width) {
    var highest = 0;
    (rows || []).forEach(function (row) {
      var value = String(row && row[field] || '').trim();
      if (value.indexOf(prefix + '-') === 0) {
        var number = parseInt(value.slice(prefix.length + 1), 10);
        if (Number.isFinite(number)) highest = Math.max(highest, number);
      }
    });
    return prefix + '-' + pad(highest + 1, width);
  }

  function internId(department, rows) {
    var prefixes = { Creatives: 'CR', 'E-Commerce': 'EC', 'HR & Admin': 'HA', 'IT': 'IT', 'Live Operations': 'LO' };
    var prefix = prefixes[String(department || '').trim()] || 'LO';
    return nextSequentialId(rows, 'short_id', prefix, 3);
  }

  function displayId(row, type) {
    if (!row) return '';
    if (row.short_id) return row.short_id;
    if (row.request_id) return row.request_id;
    if (row.application_reference) return row.application_reference;
    var prefix = { request: 'REQ', event: 'EVT', requisition: 'REQS', coc: 'COC', coe: 'COE', application: 'APP' }[type];
    return prefix ? prefix + '-' + String(row.id || '').slice(0, 8) : String(row.id || '');
  }

  window.MTShortIds = {
    pad: pad,
    nextSequentialId: nextSequentialId,
    internId: internId,
    displayId: displayId
  };
})();
