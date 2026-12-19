// Box panel checks (US2; FR-007–FR-009).

const NOTICE = /This box shows the board (.+?)\. The bead for box square ([1-9]) was played on board square ([1-9])\./;

// For every box whose drawn bead stands for several squares, the panel must name the board square
// MENACE played, whether or not the box is shown rotated (US6/AC4; edge case: symmetric positions).
function sharedColourEntries() {
  const nought = new Set(
    [...document.querySelectorAll("#board button[data-idx]")].filter((s) => s.dataset.mark === "X").map((s) => Number(s.dataset.idx) + 1),
  );
  return [...document.querySelectorAll("#box-panel .box-entry")]
    .map((entry) => {
      const drawn = entry.querySelector(".bead-ledger li.drawn");
      if (!drawn || !drawn.textContent.includes("(same as")) return null;
      const text = entry.textContent.replace(/\s+/g, " ");
      const named = /played on board square ([1-9])\./.exec(text);
      return {
        rotated: text.includes("This box shows the board"),
        drawnRow: drawn.textContent.replace(/\s+/g, " ").trim(),
        named: named ? Number(named[1]) : null,
        isMenaceSquare: named ? nought.has(Number(named[1])) : false,
      };
    })
    .filter(Boolean);
}

export default [
  {
    name: "shared-colour",
    spec: "US6/AC4, FR-023",
    timeout: 90000,
    async run(ctx) {
      await ctx.selectOpponent("random");
      let unrotated = 0;
      let checked = 0;
      for (let game = 0; game < 10 && unrotated === 0; game++) {
        if (game > 0) await ctx.click("#new-game-btn");
        await ctx.waitGameOver();
        for (const entry of await ctx.eval(sharedColourEntries)) {
          checked++;
          if (!entry.rotated) unrotated++;
          ctx.assert(entry.named !== null, `No board square is named for the shared-colour bead "${entry.drawnRow}"`);
          ctx.assert(entry.isMenaceSquare, `The panel names board square ${entry.named}, which MENACE did not play`);
        }
      }
      ctx.assert(unrotated > 0, `No unrotated box with a shared-colour bead came up in 10 games (${checked} rotated ones checked)`);
    },
  },
  {
    name: "orientation",
    spec: "FR-008, FR-009",
    timeout: 90000,
    async run(ctx) {
      await ctx.selectOpponent("random");
      let found = null;
      for (let game = 0; game < 8 && !found; game++) {
        if (game > 0) await ctx.click("#new-game-btn");
        await ctx.waitGameOver();
        found = await ctx.eval(() => {
          const note = [...document.querySelectorAll("#box-panel .orientation-note")].find((n) =>
            n.textContent.includes("This box shows the board"),
          );
          if (!note) return null;
          const squares = [...document.querySelectorAll("#board button[data-idx]")];
          return {
            text: note.textContent.replace(/\s+/g, " ").trim(),
            labels: squares.map((s) => s.getAttribute("aria-label")),
            names: [...window.MenaceEngine.TRANSFORM_NAMES],
            transforms: window.MenaceEngine.TRANSFORMS.map((T) => [...T]),
          };
        });
      }
      ctx.assert(found, "No rotated or mirrored box was shown in 8 games");
      const m = NOTICE.exec(found.text);
      ctx.assert(m, `Unexpected orientation notice: ${found.text}`);
      const [, name, boxSquare, boardSquare] = m;
      const t = found.names.indexOf(name);
      ctx.assert(t > 0, `The notice names an unknown transform: ${name}`);
      ctx.assert(
        found.transforms[t][Number(boxSquare) - 1] === Number(boardSquare) - 1,
        `Box square ${boxSquare} ${name} is not board square ${boardSquare}`,
      );
      const label = found.labels[Number(boardSquare) - 1];
      ctx.assert(label.includes("MENACE's nought"), `Board square ${boardSquare} does not hold MENACE's mark: ${label}`);
    },
  },
  {
    name: "glyphs",
    spec: "FR-007",
    async run(ctx) {
      await ctx.selectOpponent("random");
      await ctx.train(20);
      const info = await ctx.eval(() => ({
        // Each box's position is drawn as a small 3×3 board, read here from where the squares land.
        entries: [...document.querySelectorAll("#box-panel .box-entry")].map((entry) => {
          const board = entry.querySelector(".box-head .mini-board");
          if (!board) return null;
          const rects = [...board.querySelectorAll(".mini-cell")].map((c) => c.getBoundingClientRect());
          const { width, height } = board.getBoundingClientRect();
          return {
            hidden: board.getAttribute("aria-hidden"),
            text: board.textContent.trim(),
            width,
            height,
            columns: new Set(rects.map((r) => Math.round(r.left))).size,
            rows: new Set(rects.map((r) => Math.round(r.top))).size,
            marks: [...board.querySelectorAll(".mini-cell")].map((c) =>
              c.querySelector("svg.mark circle") ? "◯" : c.querySelector("svg.mark line") ? "✕" : "·").join(""),
            spoken: entry.querySelector(".box-head .sr-only")?.textContent.trim() || "",
          };
        }),
        legend: document.querySelector("#box-panel .box-legend")?.textContent.replace(/\s+/g, " ").trim() || null,
        ledger: [...document.querySelectorAll("#box-panel .bead-ledger .sq-label")].map((l) => l.textContent.trim()),
      }));
      ctx.assert(info.entries.length > 0, "No boxes are shown");
      for (const [k, e] of info.entries.entries()) {
        ctx.assert(e, `Entry ${k + 1} has no 3×3 board in its heading`);
        ctx.assert(e.rows === 3 && e.columns === 3 && e.marks.length === 9, `Entry ${k + 1} is ${e.rows}×${e.columns}, not 3×3`);
        ctx.assert(Math.abs(e.width - e.height) < 1, `Entry ${k + 1} is not square: ${e.width}×${e.height}`);
        ctx.assert(e.hidden === "true" && e.text === "", `Entry ${k + 1} should hold drawn marks only: "${e.text}"`);
        // The drawing and its spoken equivalent say the same thing.
        const on = (who) => (new RegExp(`${who} on box squares? ([0-9, ]+)`).exec(e.spoken)?.[1] || "").split(",").map(Number).filter(Boolean);
        const expected = Array.from({ length: 9 }, (_, i) =>
          on("MENACE").includes(i + 1) ? "◯" : on("opponent").includes(i + 1) ? "✕" : "·").join("");
        ctx.assert(/^Position: /.test(e.spoken) && e.marks === expected, `Entry ${k + 1} draws ${e.marks} but says "${e.spoken}"`);
      }
      ctx.assert(info.legend && /◯ MENACE/.test(info.legend) && /✕ opponent/.test(info.legend), `Missing legend: ${info.legend}`);
      ctx.assert(info.ledger.every((l) => /^box square [1-9]/.test(l)), `Unqualified ledger rows: ${info.ledger.join(" | ")}`);
    },
  },
  {
    name: "fresh-boxes",
    spec: "box panel: fresh or already discovered",
    timeout: 90000,
    async run(ctx) {
      const read = () => ctx.eval(() => [...document.querySelectorAll("#box-panel .box-entry")].map((entry) => ({
        box: Number(entry.querySelector(".box-id > span:first-child").textContent.replace(/[^0-9]/g, "")),
        label: entry.querySelector(".box-state")?.textContent.trim() || null,
      })));
      const discovered = () => ctx.eval(() =>
        Number(document.querySelector('[data-stat="boxes"] .value').textContent.split("/")[0].trim()));
      // Boxes are numbered in discovery order, so a number above the count before the game is new.
      const verify = (entries, known, when) => {
        ctx.assert(entries.length > 0, `No boxes are shown ${when}`);
        for (const e of entries) {
          const want = e.box > known ? "Fresh" : "Already discovered";
          ctx.assert(e.label === want, `Box #${e.box} says "${e.label}" ${when}, expected "${want}" (${known} known before)`);
        }
      };

      await ctx.selectOpponent("random");
      const seen = new Set();
      for (let game = 0; game < 4; game++) {
        const known = await discovered();
        if (game > 0) await ctx.click("#new-game-btn");
        await ctx.waitFor(() => document.querySelector("#board").dataset.state !== "over" &&
          document.querySelectorAll("#box-panel .box-entry").length > 0);
        verify(await read(), known, `during game ${game + 1}`);
        await ctx.waitGameOver();
        // The label must survive the commit, when fresh boxes join the drawer.
        const entries = await read();
        verify(entries, known, `after game ${game + 1}`);
        entries.forEach((e) => seen.add(e.label));
      }
      ctx.assert(seen.size === 2, `Only saw: ${[...seen].join(", ")}`);
    },
  },
];
