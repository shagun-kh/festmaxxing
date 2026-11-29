import fs from 'fs'; import { parseWorkbook, dedupe } from '../src/engine/load.js'; import { queryData } from '../src/engine/query.js'; import { knownGaps } from '../src/engine/tools.js';
const d = dedupe(parseWorkbook(fs.readFileSync(process.argv[2])).tables);
console.log(JSON.stringify(queryData(d.tables, '2025-04-20', { table: 'checkins', filters: [{ field: 'result', op: 'eq', value: 'admitted' }, { field: 'verification', op: 'eq', value: 'verified' }], group_by: ['city'], metrics: [{ op: 'count_distinct', field: 'person_id' }] }).groups)); console.log(knownGaps(d.tables)[0]);
