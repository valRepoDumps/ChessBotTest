import type { EngineObj } from "./Objs/EngineObjs/Engine.ts";
import type { EngineView } from "../views/misc/EngineView.ts";

export function engineToView(engine: EngineObj, inUse: boolean = false): EngineView {
  return {
    name: engine.name,
    author: engine.author,
    inUse,
  };
}

export function viewToEngine(view: EngineView): EngineObj {
  return {
    name: view.name,
    author: view.author,
  };
}