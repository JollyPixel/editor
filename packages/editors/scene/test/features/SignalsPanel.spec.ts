// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { SceneConnectionJSON } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import "#src/features/signals/SignalsPanel.ts";
import {
  ALARM,
  signalLevel,
  SIGNALS_SCRIPT
} from "../helpers/signals.ts";

// CONSTANTS
const kOpen: SceneConnectionJSON = { id: "c1", signal: "pulled", target: "leaf", method: "open" };

afterEach(() => {
  document.body.replaceChildren();
});

function openPanel(
  selected: string,
  connections?: SceneConnectionJSON[]
) {
  const scene = signalLevel(connections);
  scene.selection.select([selected]);
  const panel = document.createElement("jolly-scene-signals");
  document.body.append(panel);
  panel.attach(scene.editing);

  function all(
    selector: string
  ): Element[] {
    const form = panel.shadowRoot?.querySelector("jolly-scene-connection-form");

    return [panel, form].flatMap((host) => [...host?.shadowRoot?.querySelectorAll(selector) ?? []]);
  }
  async function settled(): Promise<void> {
    await panel.updateComplete;
    await panel.shadowRoot?.querySelector("jolly-scene-connection-form")?.updateComplete;
  }
  async function send(
    selector: string,
    event: Event
  ): Promise<void> {
    await settled();
    const element = all(selector).at(0);
    assert.ok(element, `no ${selector} in ${panel.shadowRoot?.textContent}`);
    element.dispatchEvent(event);
    await Promise.resolve();
    await settled();
  }

  return {
    ...scene,
    panel,
    click: (label: string) => send(`jolly-button[label="${label}"]`, new Event("click")),
    submit: () => send("jolly-button[variant=accent]", new Event("click")),
    browse: () => send("jolly-reference", new Event("jolly-browse")),
    pick: (label: string, value: unknown) => send(
      `[label="${label}"]`,
      new CustomEvent("jolly-change", { detail: { value } })
    ),
    ready: () => all("jolly-button[variant=accent]").some(
      (button) => !(button as HTMLButtonElement).disabled
    ),
    async rows(selector: string): Promise<string[]> {
      await settled();

      return all(selector).map(({ textContent }) => textContent.replace(/\s+/g, " ").trim());
    },
    connections: (id: string) => scene.live.componentEntry(id)?.connections?.map(
      ({ id: _id, ...connection }) => connection
    ) ?? []
  };
}

describe("SignalsPanel", () => {
  test("connects a signal to a method inside an instance", async() => {
    const { click, pick, submit, connections, rows } = openPanel("lever");

    await click("Connect");
    await pick("Target", "home/hinge");
    await pick("Once", true);
    await submit();

    assert.deepEqual(connections("pull"), [
      { signal: "pulled", target: "home/hinge", method: "open", once: true }
    ]);
    assert.deepEqual(await rows(".target"), ["→ House / Gate › Door.open()"]);
    assert.deepEqual(await rows("jolly-scene-connection-form"), []);
  });

  test("connects the signal of an instance to its scene, and drops one of its prefab", async() => {
    const { click, pick, submit, connections, level, house } = openPanel("home");

    await click("Connect");
    await pick("Do", "action");
    await pick("Actor", "door");
    await pick("Action", "hide");
    await submit();
    await click("Disconnect");

    assert.deepEqual(connections("home/grip"), [
      { signal: "pulled", actor: "door", action: "hide" }
    ]);
    assert.equal(house.tree.component("grip")?.connections?.length, 1);
    assert.equal(level.tree.actor("home")?.overrides?.components?.grip.connections?.kit, null);
  });

  test("emits and reacts to a game signal a script exports", async() => {
    const { click, pick, browse, submit, connections, selection, picks } = openPanel("lever");

    await click("Connect");
    await pick("Do", "emit");
    await browse();
    await pick("Signal", "alarm");
    await submit();
    selection.select(["door"]);
    await click("Connect");
    await browse();
    await pick("Signal", "alarm");
    await pick("Method", "open");
    await submit();

    assert.deepEqual(picks, [SIGNALS_SCRIPT.kind, SIGNALS_SCRIPT.kind]);
    assert.deepEqual(connections("pull"), [{ signal: "pulled", emit: ALARM }]);
    assert.deepEqual(connections("leaf"), [{ on: ALARM, target: "leaf", method: "open" }]);
  });

  test("makes an actor react to a game signal itself", async() => {
    const { click, pick, browse, submit, connections, rows } = openPanel("door");

    await click("Connect");
    await browse();
    await pick("Signal", "alarm");
    await pick("Do", "action");
    await pick("Action", "hide");
    await submit();

    assert.deepEqual(connections("leaf"), [{ on: ALARM, actor: "door", action: "hide" }]);
    assert.deepEqual(await rows(".target"), ["alarm (Overworld) → Hide this actor"]);
  });

  test("edits a connection in place, in one undo", async() => {
    const { click, pick, submit, level, actions } = openPanel("lever", [
      kOpen,
      { id: "c2", signal: "pulled", emit: ALARM }
    ]);

    await click("Edit");
    await pick("Method", "slam");
    await submit();
    assert.deepEqual(level.tree.component("pull")?.connections, [
      { ...kOpen, method: "slam" },
      { id: "c2", signal: "pulled", emit: ALARM }
    ]);

    actions.undo();
    assert.deepEqual(level.tree.component("pull")?.connections?.[0], kOpen);
  });

  test("warns about arguments before connecting, and only enables a complete connection", async() => {
    const { click, pick, rows, ready } = openPanel("lever");

    await click("Connect");
    assert.equal(ready(), false);
    await pick("Target", "leaf");
    assert.deepEqual([ready(), await rows("jolly-message")], [true, []]);
    await pick("Method", "slam");
    assert.deepEqual(await rows("jolly-message"), ["slam takes 2 arguments, the signal sends 1."]);
  });

  test("shows what calls an actor and selects it", async() => {
    const { click, rows, selection } = openPanel("door", [kOpen]);

    assert.deepEqual(await rows(".incoming .target"), ["Lever › Lever.pulled → open()"]);
    await click("Select");
    assert.equal(selection.primary, "lever");
  });

  test("lets go of a connection inside an instance only with the instances capability", async() => {
    const { access, click, connections } = openPanel("home");

    access.withhold("instances");
    await click("Disconnect");
    assert.equal(connections("home/grip").length, 1);

    access.grant("instances");
    await click("Disconnect");
    assert.deepEqual(connections("home/grip"), []);
  });

  test("says why there is nothing to connect", async() => {
    const { rows, level, selection } = openPanel("home/gate");
    level.addActor({ id: "empty", name: "Empty" });

    selection.select(["empty"]);
    assert.match((await rows("jolly-message"))[0], /no component of this actor has a signal or a method/);
    selection.select([]);
    assert.deepEqual(await rows("jolly-message"), ["Select an actor to connect its signals."]);
  });
});
