/* eslint-disable vue/one-component-per-file -- Test host and indicator share one isolated renderer. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { createServer } from "vite";
import { createPinia, setActivePinia } from "pinia";
import {
  compile,
  createRenderer,
  defineComponent,
  h,
  nextTick,
  onBeforeMount,
  onBeforeUpdate,
} from "vue";

const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});
try {
  const p = await server.ssrLoadModule("/src/utils/planner.ts");
  const m = await server.ssrLoadModule("/src/utils/planner-item-movement.ts");
  const { gridItemCells, stashSize } = await server.ssrLoadModule(
    "/src/utils/planner-stash.ts"
  );
  const fresh = () => ({ ...p.createBuild("paladin"), charms: [], stash: [] });
  const item = (baseCode, name, extra = {}) => ({
    baseCode,
    name,
    quality: "normal",
    requiredLevel: 1,
    notes: "",
    bonuses: {},
    ...extra,
  });
  const inv = (code, id, position) => ({
    ...item(code, id),
    id,
    position,
    height: m.inventoryItemSize(item(code, id))[1],
  });
  const stash = (code, name, position) =>
    item(code, name, position === undefined ? {} : { stashPosition: position });
  const payload = (i) =>
    JSON.stringify(p.parsePlannerItem({ ...i, stashPosition: undefined }));
  const payloads = (b) => [...b.charms, ...b.stash].map(payload).sort();
  function validGeometry(b) {
    for (const [items, size, position] of [
      [
        b.stash,
        stashSize,
        (i, index) => {
          const xy = m.stashItemLayout(b).positions[index];
          return xy && xy.y * 16 + xy.x;
        },
      ],
      [b.charms, { columns: 10, rows: 4 }, (i) => i.position],
    ]) {
      const occupied = new Set();
      items.forEach((i, index) => {
        const cells = gridItemCells(position(i, index), ...m.inventoryItemSize(i), size);
        assert(cells, i.name + " bounds");
        for (const cell of cells) {
          assert(!occupied.has(cell), i.name + " overlap");
          occupied.add(cell);
        }
      });
    }
  }
  let cases = 0;
  function move(b, source, target, expected) {
    const before = JSON.stringify(b),
      contents = payloads(b);
    assert.equal(m.canMoveItem(b, source, target), expected);
    assert.equal(JSON.stringify(b), before, "hover is read-only");
    assert.equal(m.moveItem(b, source, target), expected);
    if (!expected) assert.equal(JSON.stringify(b), before, "declined drop is atomic");
    else {
      validGeometry(b);
      assert.deepEqual(payloads(b), contents, "all item properties retained");
    }
    cases++;
  }
  {
    const b = fresh();
    b.stash = [stash("cap", "Cap"), stash("qui", "Armor")];
    const before = m.stashItemLayout(b).positions[1];
    move(b, { owner: "stash", index: 0 }, { owner: "stash", position: 100 }, true);
    assert.deepEqual(
      m.stashItemLayout(b).positions[1],
      before,
      "implicit neighbors stay put"
    );
    move(b, { owner: "stash", index: 0 }, { owner: "stash", position: 100 }, true);
  }
  {
    const b = fresh();
    b.stash = [stash("qui", "Armor", 0), stash("cap", "Cap", 4)];
    const refs = [...b.stash];
    move(b, { owner: "stash", index: 0 }, { owner: "stash", position: 4 }, true);
    assert.deepEqual(
      b.stash.map((i) => i.stashPosition),
      [4, 0]
    );
    assert(
      b.stash.every((i, index) => i === refs[index]),
      "same-grid swaps preserve identity"
    );
  }
  {
    const b = fresh();
    b.stash = [stash("rin", "Ring", 0), stash("cap", "Cap", 1)];
    move(b, { owner: "stash", index: 0 }, { owner: "stash", position: 1 }, false);
    move(b, { owner: "stash", index: 0 }, { owner: "stash", position: 2 }, true);
  }
  {
    const b = fresh();
    b.stash = [
      stash("rin", "Ring", 0),
      stash("qui", "Armor", 4),
      stash("rin", "Blocker", 16),
    ];
    move(b, { owner: "stash", index: 0 }, { owner: "stash", position: 4 }, false);
    b.stash = [stash("rin", "Ring", 207), stash("lwb", "Bow", 0)];
    move(b, { owner: "stash", index: 0 }, { owner: "stash", position: 0 }, false);
    b.stash = [stash("qui", "Armor", 0), stash("rin", "One", 4), stash("rin", "Two", 5)];
    move(b, { owner: "stash", index: 0 }, { owner: "stash", position: 4 }, false);
    for (const position of [-1, 15, 207, 208, 0.5])
      move(b, { owner: "stash", index: 0 }, { owner: "stash", position }, false);
  }
  {
    const b = fresh();
    b.charms = [inv("box", "cube", 0), inv("cm3", "gc", 4)];
    move(
      b,
      { owner: "inventory", id: "cube" },
      { owner: "inventory", position: 4 },
      true
    );
    assert.deepEqual(
      b.charms.map((i) => [i.id, i.position]),
      [
        ["cube", 4],
        ["gc", 0],
      ]
    );
    move(
      b,
      { owner: "inventory", id: "missing" },
      { owner: "stash", position: 0 },
      false
    );
  }
  for (const direction of ["inventory", "stash"]) {
    const b = fresh();
    b.charms = [inv("cm3", "gc", 0)];
    b.stash = [stash("cm3", "Other GC", 20)];
    move(
      b,
      direction === "inventory"
        ? { owner: "inventory", id: "gc" }
        : { owner: "stash", index: 0 },
      direction === "inventory"
        ? { owner: "stash", position: 20 }
        : { owner: "inventory", position: 0 },
      true
    );
    assert.equal(b.charms[0].name, "Other GC");
    assert.equal(b.stash[0].name, "gc");
    assert.notEqual(b.charms[0].id, "gc");
  }
  {
    const b = fresh();
    b.charms = [inv("cm1", "Small", 39)];
    b.stash = [stash("cm3", "Grand", 0)];
    move(b, { owner: "inventory", id: "Small" }, { owner: "stash", position: 0 }, false);
    b.stash = Array.from({ length: 208 }, (_, i) => stash("cm1", "Small " + i, i));
    move(b, { owner: "inventory", id: "Small" }, { owner: "stash", position: 200 }, true);
    assert.equal(b.stash.length, 208, "exchange works in a full stash");
    move(b, { owner: "stash", index: 0 }, { owner: "stash", position: 207 }, true);
  }
  // Repeat moves on changing layouts; accept only bounds-safe, non-overlapping states.
  let seed = 7241;
  const random = (n) => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed % n;
  };
  for (let fixture = 0; fixture < 30; fixture++) {
    const b = fresh();
    b.charms = [inv("cm3", "inv-a", 0), inv("cm1", "inv-b", 6), inv("box", "inv-c", 28)];
    b.stash = [
      stash("qui", "Armor"),
      stash("cap", "Cap"),
      stash("cm3", "Grand"),
      stash("rin", "Ring"),
      stash("lwb", "Bow"),
    ];
    for (let step = 0; step < 40; step++) {
      const source =
        random(2) && b.charms.length
          ? { owner: "inventory", id: b.charms[random(b.charms.length)].id }
          : { owner: "stash", index: random(b.stash.length) };
      const owner = random(2) ? "stash" : "inventory",
        target = { owner, position: random(owner === "stash" ? 212 : 44) - 2 };
      move(b, source, target, m.canMoveItem(b, source, target));
    }
  }

  // Hover a 200-item reactive grid through the real composable and indicator template.
  const { usePlannerStore } = await server.ssrLoadModule("/src/store/planner.ts");
  const { usePlannerItemDrag } = await server.ssrLoadModule(
    "/src/composables/usePlannerItemDrag.ts"
  );
  setActivePinia(createPinia());
  const store = usePlannerStore();
  store.build = fresh();
  store.build.stash = Array.from({ length: 200 }, (_, i) => stash("rin", "Ring " + i, i));
  let drag,
    parentRenders = 0,
    indicatorRenders = 0;
  const template = (
    await readFile("src/components/planner/PlannerDropIndicator.vue", "utf8")
  )
    .split("<template>")[1]
    .split("</template>")[0];
  const renderIndicator = compile(template);
  const Indicator = defineComponent({
    props: { state: { type: Object, required: true } },
    setup() {
      onBeforeMount(() => indicatorRenders++);
      onBeforeUpdate(() => indicatorRenders++);
    },
    render: renderIndicator,
  });
  const renderer = createRenderer({
    createElement: (type) => ({ type, children: [] }),
    createText: (text) => ({ text }),
    createComment: (text) => ({ text }),
    setText: (node, text) => {
      node.text = text;
    },
    setElementText: (node, text) => {
      node.text = text;
    },
    parentNode: (node) => node.parent,
    nextSibling: () => null,
    patchProp: () => {},
    insert: (node, parent) => {
      node.parent = parent;
      parent.children.push(node);
    },
    remove: () => {},
  });
  const app = renderer.createApp(
    defineComponent({
      setup() {
        drag = usePlannerItemDrag("stash");
        return () => {
          parentRenders++;
          return h("grid", [
            ...store.build.stash.map((i, index) =>
              h("item", {
                dragging: drag.isSource({ owner: "stash", index }),
                name: i.name,
              })
            ),
            h(Indicator, { state: drag.indicator }),
          ]);
        };
      },
    })
  );
  app.mount({ children: [] });
  const transfer = { setData() {}, effectAllowed: "", dropEffect: "" };
  const element = {
    clientLeft: 0,
    clientTop: 0,
    clientWidth: 1600,
    clientHeight: 1300,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1600, height: 1300 }),
  };
  const event = (position) => ({
    dataTransfer: transfer,
    clientX: (position % 16) * 100 + 5,
    clientY: Math.floor(position / 16) * 100 + 5,
    currentTarget: element,
    preventDefault() {},
  });
  drag.start(
    {
      ...event(0),
      currentTarget: {
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
      },
    },
    { owner: "stash", index: 0 }
  );
  await nextTick();
  const parentsBefore = parentRenders,
    indicatorsBefore = indicatorRenders;
  for (let i = 0; i < 100; i++) {
    drag.over(event(200));
    await nextTick();
  }
  assert.equal(parentRenders, parentsBefore, "hover never rerenders the item list");
  assert.equal(
    indicatorRenders - indicatorsBefore,
    1,
    "same-cell events update the indicator once"
  );
  drag.over(event(201));
  await nextTick();
  assert.equal(parentRenders, parentsBefore);
  assert.equal(indicatorRenders - indicatorsBefore, 2);
  const hoverParentRenders = parentRenders - parentsBefore;
  drag.drop(event(201));
  await nextTick();
  assert.equal(store.build.stash[0].stashPosition, 201);
  app.unmount();

  // The cached hover planner must also be fast on legacy automatic layouts.
  const benchmarks = [];
  for (const pinned of [true, false]) {
    const b = fresh();
    b.stash = Array.from({ length: 200 }, (_, i) =>
      stash("rin", "Ring " + i, pinned ? i : undefined)
    );
    const start = performance.now(),
      plan = m.createItemMovePlanner(b),
      indexed = performance.now();
    for (let i = 0; i < 1000; i++)
      assert(
        plan({ owner: "stash", index: 0 }, { owner: "stash", position: 200 + (i % 8) })
      );
    benchmarks.push({
      pinned,
      items: 200,
      queries: 1000,
      indexMs: indexed - start,
      hoverMs: performance.now() - indexed,
    });
  }

  // Socket inserts, affixes, positions and properties survive exchanges and native saves.
  const n = await server.ssrLoadModule("/src/utils/planner-game-save.ts");
  const a = await server.ssrLoadModule("/src/utils/planner-affixes.ts");
  const cat = await server.ssrLoadModule("/src/utils/planner-item-catalog.ts");
  const data = JSON.parse(await readFile("public/data/planner-save/data.json"));
  const codec = n.createGameSaveExporter(
    data,
    JSON.parse(await readFile("public/data/planner-save/strings.json"))
  );
  const b = fresh();
  b.level = 99;
  const grand = (name, prefix, suffix) =>
    item("cm3", name, {
      quality: "magic",
      itemLevel: 99,
      affixes: [a.newAffix(a.affixById.get(prefix)), a.newAffix(a.affixById.get(suffix))],
    });
  b.charms = [
    {
      ...grand("Captain's Grand Charm of Vita", "mp466", "ms338"),
      id: "equipped",
      position: 0,
      height: 3,
    },
  ];
  const [catalogId, def] = Object.entries(data.uniqueItems).find(
    ([, r]) => r.index === "The Grandfather"
  );
  const sword = item(def.code, "The Grandfather", {
    quality: "unique",
    catalogId,
    itemLevel: 99,
    sockets: 1,
    socketedItems: ["r15"],
    stashPosition: 4,
  });
  cat.applyItemRoll(codec, sword, 1, "paladin");
  b.stash = [
    {
      ...grand("Lion Branded Grand Charm of Balance", "mp465", "ms264"),
      stashPosition: 0,
    },
    sword,
  ];
  move(b, { owner: "inventory", id: "equipped" }, { owner: "stash", position: 0 }, true);
  const snapshot = (bytes) => {
    const { profile, items } = codec.readCharacter(bytes);
    const expand = (id) => {
      if (typeof id !== "number") return id;
      const i = items[id];
      return {
        base: i.base,
        quality: i.quality,
        sockets: i.sockets,
        stats: Object.fromEntries(
          Object.entries(i.stats)
            .filter(([, v]) => v)
            .sort()
        ),
        children: i.socketedItems.map(expand),
      };
    };
    return { inventory: profile.inventory.map(expand), stash: profile.stash.map(expand) };
  };
  let nativeCycles = 0;
  for (const gameMode of ["rotw", "expansion"]) {
    const opts = (build) => ({
      name: "StashTest",
      gameMode,
      choices: Object.fromEntries(
        n.gameSaveEntries(build).map((e) => [e.key, codec.defaultChoice(e, build)])
      ),
      rolls: {},
    });
    const first = await codec.exportCharacter(
      p.parseBuild(JSON.parse(JSON.stringify(b))),
      opts(b)
    );
    const expected = snapshot(first);
    let current = codec.importCharacter(first);
    for (let cycle = 0; cycle < 3; cycle++) {
      const bytes = await codec.exportCharacter(
        p.parseBuild(JSON.parse(JSON.stringify(current))),
        opts(current)
      );
      assert.equal(
        new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true),
        n.saveChecksum(bytes)
      );
      assert.deepEqual(snapshot(bytes), expected);
      current = codec.importCharacter(bytes);
      nativeCycles++;
    }
  }
  console.log(
    JSON.stringify({
      cases,
      hoverParentRenders,
      sameCellIndicatorUpdates: 1,
      benchmarks,
      nativeCycles,
    })
  );
} finally {
  await server.close();
}
