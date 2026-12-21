// Writes P6 XER text from plain tables. Synthetic data only.

function table(name, rows) {
  const fields = Object.keys(rows[0]);
  const lines = rows.map(r => '%R\t' + fields.map(f => r[f] ?? '').join('\t'));
  return [`%T\t${name}`, `%F\t${fields.join('\t')}`, ...lines].join('\r\n');
}

function writeXer(tables) {
  const header = 'ERMHDR\t19.12\t2026-01-01\tProject\ttest\ttest\tdbxDatabaseNoName\tProject Management\tGBP';
  const body = Object.entries(tables).filter(([, rows]) => rows.length).map(([name, rows]) => table(name, rows));
  return [header, ...body, '%E', ''].join('\r\n');
}

// The Windows-1252 bytes that differ from Latin-1 and that these tests use.
const CP1252 = { '–': 0x96, '’': 0x92, '€': 0x80 };

function toCp1252(text) {
  const out = Buffer.alloc(text.length);
  for (let i = 0; i < text.length; i++) {
    const code = CP1252[text[i]] ?? text.charCodeAt(i);
    if (code > 0xff) throw new Error(`No Windows-1252 byte for ${text[i]}`);
    out[i] = code;
  }
  return out;
}

module.exports = { writeXer, toCp1252 };
