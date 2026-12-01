/* Checks the interactive tree against the family recorded on the site.
 *
 *   python3 /path/to/family-site-engine/build/build_site.py --site . --out _site
 *   node tests/verify-canvas.js
 *   DIST=path/to/build node tests/verify-canvas.js
 *   SHOTS=1 node tests/verify-canvas.js    writes screenshots under tests/screenshots/
 *
 * Every person in data/people.json must be a card. Parent, child and spouse links
 * must match the list below (the recorded relationships; Rita's parents married in
 * 1957, after her birth). A child sits
 * below their parents. The two families sit on the sides named in site.config.json.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const DIST = path.resolve(process.env.DIST || path.join(ROOT, '_site'));
if (!fs.existsSync(path.join(DIST, 'engine-build.json'))) {
    console.error('No built site at ' + DIST + '. Build it first, or set DIST.');
    process.exit(2);
}
const SHOTS = process.env.SHOTS ? path.join(__dirname, 'screenshots') : null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2' };

// Ids are the converted family-data.js ids. Links are the ones that file records.
// Patch 0022: regenerated after the family documents (patch 0021) added Herbert's and Elise's forebears,
// the Eifler and Lehmann relatives and Brigitte's family. Rita's parents married on 2 March 1957 (Brigitte's
// own notes), so they are no longer a partner link, and Max Woltmann is Brigitte's father, not a lead.
const EXPECTED = {
    'richard-becker': { parents: [], spouses: ['elise-just'], children: ['gertrud-becker'], side: 'left' },
    'elise-just': { parents: ['heinrich-just', 'minna-tschuschke'], spouses: ['richard-becker'], children: ['gertrud-becker'], side: 'left' },
    'ernst-alwin': { parents: ['ernst-eifler-sr', 'johanna-kahden'], spouses: ['gertrud-becker'], children: ['sigrid', 'christa'], side: 'left' },
    'gertrud-becker': { parents: ['richard-becker', 'elise-just'], spouses: ['ernst-alwin'], children: ['sigrid', 'christa'], side: 'left' },
    'alvin': { parents: ['karl-paul-kohlmann', 'emma-adler'], spouses: ['christa'], children: ['thomas', 'matthias', 'sabine'], side: 'left' },
    'christa': { parents: ['ernst-alwin', 'gertrud-becker'], spouses: ['alvin'], children: ['thomas', 'matthias', 'sabine'], side: 'left' },
    'sigrid': { parents: ['ernst-alwin', 'gertrud-becker'], spouses: [], children: [], side: 'left' },
    'rita-father': { parents: [], spouses: ['rita-mother'], children: ['rita', 'heide', 'annette'], side: 'right' },
    'rita-mother': { parents: ['max-woltmann', 'lina-salzmann'], spouses: ['rita-father'], children: ['rita', 'heide', 'annette'], side: 'right' },
    'thomas': { parents: ['alvin', 'christa'], spouses: ['rita'], children: ['valeria', 'elisa'], side: 'left' },
    'matthias': { parents: ['alvin', 'christa'], spouses: ['andrea-kohlmann'], children: ['felix-kohlmann', 'valentin-kohlmann'], side: 'left' },
    'felix-kohlmann': { parents: ['matthias', 'andrea-kohlmann'], spouses: [], children: [], side: 'left' },
    'sabine': { parents: ['alvin', 'christa'], spouses: ['andreas-schwabe'], children: ['maximilian-schwabe', 'jonathan-schwabe'], side: 'left' },
    'rita': { parents: ['rita-father', 'rita-mother'], spouses: ['thomas'], children: ['valeria', 'elisa'], side: 'right' },
    'heide': { parents: ['rita-father', 'rita-mother'], spouses: [], children: [], side: 'right' },
    'annette': { parents: ['rita-father', 'rita-mother'], spouses: [], children: [], side: 'right' },
    'valeria': { parents: ['thomas', 'rita'], spouses: ['sebastian'], children: ['enzo'], side: 'right' },
    'elisa': { parents: ['thomas', 'rita'], spouses: [], children: [], side: 'right' },
    'sebastian': { parents: [], spouses: ['valeria'], children: ['enzo'], side: 'right' },
    'enzo': { parents: ['valeria', 'sebastian'], spouses: [], children: [], side: 'right' },
    'ernst-eifler-sr': { parents: [], spouses: ['johanna-kahden'], children: ['ernst-alwin', 'max-eifler', 'alfred-eifler', 'martha-eifler'], side: 'left' },
    'johanna-kahden': { parents: [], spouses: ['ernst-eifler-sr'], children: ['martha-eifler', 'ernst-alwin'], side: 'left' },
    'max-woltmann': { parents: ['august-woltmann', 'friederike-remmler'], spouses: ['lina-salzmann'], children: ['rita-mother', 'susanne-woltmann', 'ruth-woltmann', 'johannes-woltmann'], side: 'right' },
    'max-eifler': { parents: ['ernst-eifler-sr'], spouses: ['martha-koenig'], children: ['manfred-eifler', 'ruth-eifler', 'siegfried-eifler', 'erika-eifler'], side: 'left' },
    'alfred-eifler': { parents: ['ernst-eifler-sr'], spouses: [], children: [], side: 'left' },
    'martha-eifler': { parents: ['ernst-eifler-sr', 'johanna-kahden'], spouses: ['paul-lehmann'], children: ['fritz-lehmann', 'gretel-lehmann', 'hans-lehmann'], side: 'left' },
    'marie-becker': { parents: [], spouses: [], children: [], side: 'left', lead: 'richard-becker' },
    'becker-sister-2': { parents: [], spouses: [], children: [], side: 'left', lead: 'richard-becker' },
    'karl-paul-kohlmann': { parents: ['ernst-hermann-kohlmann', 'auguste-paul'], spouses: ['emma-adler'], children: ['alvin', 'erich-kohlmann'], side: 'left' },
    'emma-adler': { parents: ['hermann-emil-adler', 'pauline-lebelt'], spouses: ['karl-paul-kohlmann'], children: ['alvin', 'erich-kohlmann'], side: 'left' },
    'ernst-hermann-kohlmann': { parents: ['friedrich-august-kohlmann', 'amalie-paul'], spouses: ['auguste-paul'], children: ['karl-paul-kohlmann', 'richard-kohlmann', 'emil-kohlmann', 'hermann-kohlmann', 'ernst-kohlmann-jr', 'anna-wagner'], side: 'left' },
    'auguste-paul': { parents: ['wilhelm-paul', 'friederike-paul'], spouses: ['ernst-hermann-kohlmann'], children: ['karl-paul-kohlmann', 'richard-kohlmann', 'emil-kohlmann', 'hermann-kohlmann', 'ernst-kohlmann-jr', 'anna-wagner'], side: 'left' },
    'hermann-emil-adler': { parents: ['friedrich-wilhelm-adler', 'christiane-eisold'], spouses: ['pauline-lebelt'], children: ['emma-adler'], side: 'left' },
    'pauline-lebelt': { parents: ['johann-gottlieb-lebelt', 'wilhelmine-hermann'], spouses: ['hermann-emil-adler'], children: ['emma-adler'], side: 'left' },
    'friedrich-august-kohlmann': { parents: [], spouses: ['amalie-paul'], children: ['ernst-hermann-kohlmann'], side: 'left' },
    'amalie-paul': { parents: [], spouses: ['friedrich-august-kohlmann'], children: ['ernst-hermann-kohlmann'], side: 'left' },
    'wilhelm-paul': { parents: [], spouses: ['friederike-paul'], children: ['auguste-paul', 'pauline-forster'], side: 'left' },
    'friederike-paul': { parents: [], spouses: ['wilhelm-paul'], children: ['auguste-paul', 'pauline-forster'], side: 'left' },
    'friedrich-wilhelm-adler': { parents: [], spouses: ['christiane-eisold'], children: ['hermann-emil-adler'], side: 'left' },
    'christiane-eisold': { parents: [], spouses: ['friedrich-wilhelm-adler'], children: ['hermann-emil-adler'], side: 'left' },
    'johann-gottlieb-lebelt': { parents: [], spouses: ['wilhelmine-hermann'], children: ['pauline-lebelt'], side: 'left' },
    'wilhelmine-hermann': { parents: [], spouses: ['johann-gottlieb-lebelt'], children: ['pauline-lebelt'], side: 'left' },
    'richard-kohlmann': { parents: ['ernst-hermann-kohlmann', 'auguste-paul'], spouses: [], children: [], side: 'left' },
    'emil-kohlmann': { parents: ['ernst-hermann-kohlmann', 'auguste-paul'], spouses: [], children: [], side: 'left' },
    'hermann-kohlmann': { parents: ['ernst-hermann-kohlmann', 'auguste-paul'], spouses: [], children: [], side: 'left' },
    'ernst-kohlmann-jr': { parents: ['ernst-hermann-kohlmann', 'auguste-paul'], spouses: [], children: [], side: 'left' },
    'anna-wagner': { parents: ['ernst-hermann-kohlmann', 'auguste-paul'], spouses: [], children: [], side: 'left' },
    'pauline-forster': { parents: ['wilhelm-paul', 'friederike-paul'], spouses: [], children: [], side: 'left' },
    'erich-kohlmann': { parents: ['karl-paul-kohlmann', 'emma-adler'], spouses: ['kaethe-kohlmann'], children: ['konrad-kohlmann'], side: 'left' },
    'kaethe-kohlmann': { parents: [], spouses: ['erich-kohlmann'], children: ['konrad-kohlmann'], side: 'left' },
    'konrad-kohlmann': { parents: ['erich-kohlmann', 'kaethe-kohlmann'], spouses: ['gutrun-kohlmann'], children: ['thomas-kohlmann-1973', 'jens-kohlmann'], side: 'left' },
    'gutrun-kohlmann': { parents: [], spouses: ['konrad-kohlmann'], children: ['thomas-kohlmann-1973', 'jens-kohlmann'], side: 'left' },
    'thomas-kohlmann-1973': { parents: ['konrad-kohlmann', 'gutrun-kohlmann'], spouses: [], children: [], side: 'left' },
    'jens-kohlmann': { parents: ['konrad-kohlmann', 'gutrun-kohlmann'], spouses: [], children: [], side: 'left' },
    'andrea-kohlmann': { parents: [], spouses: ['matthias'], children: ['valentin-kohlmann', 'felix-kohlmann'], side: 'left' },
    'valentin-kohlmann': { parents: ['matthias', 'andrea-kohlmann'], spouses: [], children: [], side: 'left' },
    'andreas-schwabe': { parents: [], spouses: ['sabine'], children: ['maximilian-schwabe', 'jonathan-schwabe'], side: 'left' },
    'maximilian-schwabe': { parents: ['sabine', 'andreas-schwabe'], spouses: [], children: [], side: 'left' },
    'jonathan-schwabe': { parents: ['sabine', 'andreas-schwabe'], spouses: [], children: [], side: 'left' },
    'martha-koenig': { parents: [], spouses: ['max-eifler'], children: ['manfred-eifler', 'ruth-eifler', 'siegfried-eifler', 'erika-eifler'], side: 'left' },
    'manfred-eifler': { parents: ['max-eifler', 'martha-koenig'], spouses: [], children: [], side: 'left' },
    'ruth-eifler': { parents: ['max-eifler', 'martha-koenig'], spouses: ['fritz-schulze'], children: [], side: 'left' },
    'siegfried-eifler': { parents: ['max-eifler', 'martha-koenig'], spouses: [], children: [], side: 'left' },
    'erika-eifler': { parents: ['max-eifler', 'martha-koenig'], spouses: ['gottfried-herrmann'], children: [], side: 'left' },
    'fritz-schulze': { parents: [], spouses: ['ruth-eifler'], children: [], side: 'left' },
    'gottfried-herrmann': { parents: [], spouses: ['erika-eifler'], children: [], side: 'left' },
    'paul-lehmann': { parents: [], spouses: ['martha-eifler'], children: ['fritz-lehmann', 'gretel-lehmann', 'hans-lehmann'], side: 'left' },
    'fritz-lehmann': { parents: ['martha-eifler', 'paul-lehmann'], spouses: ['ilse-keller'], children: [], side: 'left' },
    'gretel-lehmann': { parents: ['martha-eifler', 'paul-lehmann'], spouses: [], children: [], side: 'left' },
    'hans-lehmann': { parents: ['martha-eifler', 'paul-lehmann'], spouses: ['martha-lehmann-1920'], children: [], side: 'left' },
    'ilse-keller': { parents: [], spouses: ['fritz-lehmann'], children: [], side: 'left' },
    'martha-lehmann-1920': { parents: [], spouses: ['hans-lehmann'], children: [], side: 'left' },
    'heinrich-just': { parents: ['gottlieb-just', 'rosina-kemnitz'], spouses: ['minna-tschuschke'], children: ['elise-just'], side: 'left' },
    'minna-tschuschke': { parents: ['moritz-tschuschke', 'ottilie-maschke'], spouses: ['heinrich-just'], children: ['elise-just'], side: 'left' },
    'gottlieb-just': { parents: [], spouses: ['rosina-kemnitz'], children: ['heinrich-just'], side: 'left' },
    'rosina-kemnitz': { parents: [], spouses: ['gottlieb-just'], children: ['heinrich-just'], side: 'left' },
    'moritz-tschuschke': { parents: [], spouses: ['ottilie-maschke'], children: ['minna-tschuschke'], side: 'left' },
    'ottilie-maschke': { parents: [], spouses: ['moritz-tschuschke'], children: ['minna-tschuschke'], side: 'left' },
    'lina-salzmann': { parents: ['paul-salzmann', 'auguste-karig'], spouses: ['max-woltmann'], children: ['rita-mother', 'susanne-woltmann', 'ruth-woltmann', 'johannes-woltmann'], side: 'right' },
    'susanne-woltmann': { parents: ['max-woltmann', 'lina-salzmann'], spouses: [], children: [], side: 'right' },
    'ruth-woltmann': { parents: ['max-woltmann', 'lina-salzmann'], spouses: [], children: [], side: 'right' },
    'johannes-woltmann': { parents: ['max-woltmann', 'lina-salzmann'], spouses: [], children: [], side: 'right' },
    'paul-salzmann': { parents: [], spouses: ['auguste-karig'], children: ['lina-salzmann'], side: 'right' },
    'auguste-karig': { parents: [], spouses: ['paul-salzmann'], children: ['lina-salzmann'], side: 'right' },
    'august-woltmann': { parents: [], spouses: ['friederike-remmler'], children: ['max-woltmann'], side: 'right' },
    'friederike-remmler': { parents: [], spouses: ['august-woltmann'], children: ['max-woltmann'], side: 'right' },
};

function serve() {
    return new Promise(res => {
        const srv = http.createServer((req, rsp) => {
            let p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
            if (p.endsWith('/')) p += 'index.html';
            const f = path.join(DIST, p);
            if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end('not found'); }
            rsp.writeHead(200, { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream' });
            fs.createReadStream(f).pipe(rsp);
        });
        srv.listen(0, '127.0.0.1', () => res(srv));
    });
}

const failures = [];
const fail = (m) => { failures.push(m); console.log('  FAIL ' + m); };
const ok = (m) => console.log('  ok   ' + m);
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));

(async () => {
    const people = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/people.json'))).people;
    // business associates (map.associates, region "associates") are on the map only, never on the tree
    const ASSOC = new Set(people.filter(p => p.region === 'associates').map(p => p.id));
    const ids = people.filter(p => !ASSOC.has(p.id)).map(p => p.id).sort();
    const want = Object.keys(EXPECTED).sort();
    if (ids.join() !== want.join()) fail('people.json ids differ from the expected family: ' + ids.join(', '));
    else ok(people.length + ' people in the data');

    for (const p of people.filter(q => !ASSOC.has(q.id))) {
        const e = EXPECTED[p.id];
        if (!e) continue;
        if (!same(p.parents, e.parents)) fail(p.id + ' parents ' + p.parents.join(', ') + ' expected ' + e.parents.join(', '));
        if (!same(p.children, e.children)) fail(p.id + ' children ' + p.children.join(', ') + ' expected ' + e.children.join(', '));
        const sps = (p.spouses || []).map(s => s.id);
        if (!same(sps, e.spouses)) fail(p.id + ' spouses ' + sps.join(', ') + ' expected ' + e.spouses.join(', '));
        if (e.partner) {
            const rel = (p.spouses || []).map(s => s.relation);
            if (rel.some(r => r !== 'partner')) fail(p.id + ' should be a partner link, not a marriage');
        }
        const blob = JSON.stringify(p);
        if (blob.includes('\u2014')) fail(p.id + ' has an em dash in the record');
    }
    if (!failures.length) ok('parent, child and spouse links match the recorded family');

    const srv = await serve();
    const base = 'http://127.0.0.1:' + srv.address().port + '/';
    const browser = await chromium.launch();
    if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

    for (const [w, h, name] of [[1280, 800, 'desktop'], [768, 1024, 'tablet'], [390, 844, 'phone']]) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 800 });
        const page = await ctx.newPage();
        const errs = [];
        page.on('pageerror', e => errs.push(e.message));
        page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
        await page.goto(base + 'tree-canvas.html', { waitUntil: 'networkidle' });
        await page.waitForFunction(() => window.__tree && document.querySelectorAll('.card').length > 0);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(500);
        if (errs.length) fail(w + 'px: page errors: ' + errs.join(' | ')); else ok(w + 'px: no page errors');

        const report = await page.evaluate((expected) => {
            const t = window.__tree;
            const cards = Array.from(document.querySelectorAll('.card')).map(c => c.dataset.id);
            const over = [];
            document.querySelectorAll('.card').forEach(c => {
                [c, ...c.querySelectorAll('.c-name,.c-dis,.c-dates,.c-place,.c-foot')].forEach(n => {
                    if (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1)
                        over.push(c.dataset.id + ' ' + n.className);
                });
            });
            const pos = t.L.pos, side = t.L.sideOf || {};
            const by = {};
            t.D.people.forEach(p => { by[p.id] = p; });
            const geom = [];
            Object.keys(expected).forEach(id => {
                const e = expected[id], p = by[id], q = pos[id];
                if (!p || !q) { geom.push(id + ' has no card position'); return; }
                // A spouse with no parents of his own is drawn in his wife's block. The engine
                // does not give him a side tag; the card still has to sit beside her.
                if (e.region) {
                    const r = (t.L.regions || []).filter(x => x.id === e.region)[0];
                    if (!r) geom.push(id + ': the ' + e.region + ' frame is not drawn');
                    else if (!(q.x >= r.x && q.y >= r.y && q.x + t.CW <= r.x + r.w && q.y + t.CH <= r.y + r.h)) geom.push(id + ' is outside the ' + e.region + ' frame');
                } else if (e.lead) {
                    const hq = pos[e.lead];
                    if (!hq || Math.abs(q.y - hq.y) > 8) geom.push(id + ' is not on the same row as ' + e.lead);
                } else if (id === 'sebastian' && !(side[id])) {
                    const v = pos.valeria;
                    if (!v || Math.abs(q.y - v.y) > 8 || Math.abs((q.x + 100) - (v.x + 100)) > 320)
                        geom.push('sebastian is not beside Valeria');
                } else if ((side[id] || '') !== e.side) geom.push(id + ' is on the ' + (side[id] || 'unset') + ' side, expected ' + e.side);
                e.parents.forEach(pid => {
                    const pq = pos[pid];
                    if (!pq) geom.push(id + ' parent ' + pid + ' is not on the canvas');
                    else if (!(q.y > pq.y + 20)) geom.push(id + ' is not below parent ' + pid);
                });
                e.spouses.forEach(sid => {
                    const sq = pos[sid];
                    if (sq && Math.abs(q.y - sq.y) > 8) geom.push(id + ' is not on the same row as spouse ' + sid);
                });
            });
            const ids = Object.keys(pos);
            for (let i = 0; i < ids.length; i++) {
                for (let j = i + 1; j < ids.length; j++) {
                    const a = pos[ids[i]], b = pos[ids[j]];
                    const ox = Math.min(a.x + t.CW, b.x + t.CW) - Math.max(a.x, b.x);
                    const oy = Math.min(a.y + t.CH, b.y + t.CH) - Math.max(a.y, b.y);
                    if (ox > 2 && oy > 2) geom.push(ids[i] + ' overlaps ' + ids[j]);
                }
            }
            (t.L.regions || []).forEach(r => {
                Object.keys(pos).forEach(id => {
                    if (by[id].region === r.id) return;
                    const a = pos[id];
                    const ox = Math.min(a.x + t.CW, r.x + r.w) - Math.max(a.x, r.x);
                    const oy = Math.min(a.y + t.CH, r.y + r.h) - Math.max(a.y, r.y);
                    if (ox > 2 && oy > 2) geom.push(id + ' sits inside the ' + r.id + ' frame');
                });
            });
            const rows = {};
            Object.entries(pos).forEach(([id, q]) => {
                rows[id] = { name: by[id].displayName, x: Math.round(q.x), y: Math.round(q.y), gen: by[id].generation, side: side[id] || '' };
            });
            return { cards, over, geom, rows, n: cards.length };
        }, EXPECTED);

        if (report.n !== want.length) fail(w + 'px: ' + report.n + ' cards, expected ' + want.length);
        else ok(w + 'px: all ' + report.n + ' people are on the canvas');
        const missing = want.filter(id => !report.cards.includes(id));
        const assocOnTree = report.cards.filter(id => ASSOC.has(id));
        if (assocOnTree.length) fail(w + 'px: a business associate is drawn on the tree: ' + assocOnTree.join(', ')); else if (ASSOC.size) ok(w + 'px: business associates (' + [...ASSOC].join(', ') + ') stay off the tree');
        if (missing.length) fail(w + 'px: missing cards: ' + missing.join(', '));
        if (report.over.length) report.over.forEach(o => fail(w + 'px overflow: ' + o));
        else ok(w + 'px: no card text overflows');
        if (w === 1280) {
            if (report.geom.length) report.geom.forEach(g => fail('layout: ' + g));
            else ok('every child is below their parents, couples share a row, and the two families sit on their own sides');
            fs.writeFileSync('/tmp/canvas-positions.json', JSON.stringify(report.rows, null, 1));
        }
        if (SHOTS) {
            await page.evaluate(() => window.__tree.fitView());
            await page.waitForTimeout(400);
            await page.screenshot({ path: path.join(SHOTS, 'tree-' + name + '-' + w + '.png') });
            await page.goto(base + 'index.html', { waitUntil: 'networkidle' });
            await page.waitForTimeout(300);
            await page.screenshot({ path: path.join(SHOTS, 'home-' + name + '-' + w + '.png'), fullPage: false });
        }
        await ctx.close();
    }

    await browser.close();
    srv.close();
    console.log(failures.length ? '\n' + failures.length + ' problem(s) found.' : '\nAll checks passed.');
    process.exit(failures.length ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
