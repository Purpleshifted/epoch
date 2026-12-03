/**
 * THE PATCH'S FUNCTION IN SMALL PIECES (epoch — the artist's iPhone, 2026-12-03: "소리는 거의 아예 안 났음", diag tr3cgu).
 *
 * compile() makes the whole patch one function (nc_noise_patch: 272 lines, 12,152 of JavaScriptCore's bytecode), run
 * 44,100 times a second. Safari's engine takes such a function to its last optimizing tier (FTL) on a compiler thread,
 * and that one compile is long: 0.7–1 s of one thread on an M2, with everything it inlines. A garbage collection — any
 * collection, in any of the page's JavaScript threads, as the compiler threads are shared — first waits for the compile
 * to let go. The audio thread collects often, so it is the first to stop: on the iPhone its clock stood at 0 for 13–15 s
 * while the page drew at 60, then the page itself stopped when it had to collect (3–7 s, 12–16 s the day before), and
 * all of it came back at once. Reproduced with the engine's own shell (jsc, macOS 15.6): one 128-sample block took
 * 718–1073 ms; with FTL off, or this function kept from it, 5–31 ms.
 *
 * So: the same statements in the same order, in pieces of PIECE lines, each a function of its own that the engine
 * optimizes in a moment. A value used in a later piece goes through one array; everything else stays a local. The
 * sample is returned in one array made once (the old way made one a sample, which is most of what the thread collected).
 * Only an iPhone's shared context asks for it (audioview.js); everywhere else the function is as it was.
 */
const PIECE = 16;

const NAME = /\bn\w+_\d+\b/g;

/** A node's several outputs read by index: destructuring an array goes through its iterator, the heaviest code of all. */
function indexed(line, k) {
    const m = /^let \[([^\]]*)\] = (.*)$/.exec(line);
    if (!m) return [line];
    return [`const t${k} = ${m[2]}`, ...m[1].split(',').map((n, i) => `let ${n.trim()} = t${k}[${i}]`)];
}

/** `src` (compile()'s) → the source of a function body that returns genSample(time, nodes). */
export function splitSource(src, piece = PIECE) {
    const lines = src.split('\n').filter((l) => l.trim());
    const ret = lines.pop();
    const m = /^\s*return \[(.+), (.+)\]$/.exec(ret);
    if (!m) throw new Error('splitunit: no return');

    const pieces = [];
    for (let i = 0; i < lines.length; i += piece) pieces.push(lines.slice(i, i + piece));
    if (pieces.length === 0) pieces.push([]);

    const namesOf = (text) => new Set(text.match(NAME) || []);
    const made = pieces.map((p) => {
        const d = new Set();
        for (const l of p) {
            const def = /^\s*let (\[[^\]]*\]|n\w+_\d+) = /.exec(l);
            if (def) for (const n of namesOf(def[1])) d.add(n);
        }
        return d;
    });
    // (a Mod node sets its value a second time)
    const reset = pieces.map((p) => {
        const d = new Set();
        for (const l of p) {
            const set = /^\s*(n\w+_\d+) = /.exec(l);
            if (set) d.add(set[1]);
        }
        return d;
    });
    const used = pieces.map((p) => namesOf(p.join('\n')));
    const last = pieces.length - 1;
    for (const n of namesOf(m[1] + ' ' + m[2])) used[last].add(n);

    const slot = new Map();
    const slotOf = (n) => {
        if (!slot.has(n)) slot.set(n, slot.size);
        return slot.get(n);
    };

    const fns = pieces.map((p, i) => {
        const from = [...used[i]].filter((n) => !made[i].has(n));
        const to = [...new Set([...made[i], ...reset[i]])].filter((n) => used.some((u, j) => j > i && u.has(n)));
        const body = [];
        for (const n of from) body.push(`let ${n} = v[${slotOf(n)}]`);
        p.forEach((l, k) => body.push(...indexed(l.trim(), k)));
        for (const n of to) body.push(`v[${slotOf(n)}] = ${n}`);
        if (i === last) body.push(`out[0] = ${m[1]}`, `out[1] = ${m[2]}`);
        return `function p${i}(time, nodes) {\n${body.map((l) => '    ' + l.replace(/;?$/, ';')).join('\n')}\n}`;
    });

    return (
        `const v = new Array(${Math.max(1, slot.size)}).fill(0);\n` +
        `const out = [0, 0];\n` +
        fns.join('\n') +
        `\nreturn function (time, nodes) {\n${pieces.map((_, i) => `    p${i}(time, nodes);`).join('\n')}\n    return out;\n};`
    );
}
