import type { CameraPreset } from "../map/MapView";
import { PRESETS, useStore } from "../store";

export interface TourCtx {
  // Timers are cleared when the step is left.
  later: (ms: number, fn: () => void) => void;
  fly: (p: CameraPreset) => void;
}

export interface TourStep {
  id: string;
  target?: string;
  title: string;
  body: string;
  enter?: (c: TourCtx) => void;
  leave?: (c: TourCtx) => void;
}

const st = () => useStore.getState();

let entryType = st().type;
let hpToggled = false;

export const STEPS: TourStep[] = [
  {
    id: "welcome",
    title: "Welcome to PlotPilot",
    body: "Draw a plot and see how much you can legally build on it. PlotPilot covers one real zone, Y.10-6 (Sukhumvit Soi 2–12), using official BMA city-planning data.",
  },
  {
    id: "map",
    target: "map",
    title: "Real 3D context",
    body: "Neighbouring buildings are BMA footprints with recorded heights, and roads carry their official widths. Your plot is the teal outline.",
    enter: (c) => c.fly("oblique"),
  },
  {
    id: "presets",
    target: "presets",
    title: "Sample plots",
    body: "Start from a rectangle on Soi 4, an L-shape on Soi 2 or an irregular plot on Soi 8. Loading the L-shape now.",
    enter: (c) => {
      st().setPlot(PRESETS[1].plot);
      c.later(120, () => c.fly("oblique"));
    },
  },
  {
    id: "draw",
    target: "draw",
    title: "Draw your own plot",
    body: "Click corners on the map and press Enter to close the shape. Drag a corner to move it, click a midpoint to add one, right-click a corner to delete it.",
    enter: (c) => c.fly("top"),
  },
  {
    id: "metrics",
    target: "metrics",
    title: "Plot size",
    body: "Land area updates live in m² and rai (1 rai = 1,600 m²). Floor-area and open-space limits scale from it.",
  },
  {
    id: "road",
    target: "road",
    title: "Facing road",
    body: "The front edge and its width are detected from BMA road centrelines. Setbacks and the height plane depend on it; click a plot edge to override.",
  },
  {
    id: "type",
    target: "type",
    title: "Building type",
    body: "Use changes the rules: residential needs 30% of the land as open space, other uses 10%, and hotels, offices and retail have size gates. Switching to Hotel now.",
    enter: (c) => {
      entryType = st().type;
      c.fly("oblique");
      c.later(700, () => st().setType(entryType === "hotel" ? "office" : "hotel"));
    },
    leave: () => st().setType(entryType),
  },
  {
    id: "rules",
    target: "rules",
    title: "Rules shape the space",
    body: "Each rule carves the translucent allowed-space envelope. Road setback is highlighted; watch the height plane switch off and back on.",
    enter: (c) => {
      hpToggled = false;
      st().setHoverRule("road_setback");
      if (!st().enabled.height_plane) return;
      c.later(2000, () => {
        st().setHoverRule(null);
        if (st().enabled.height_plane) {
          st().toggleRule("height_plane");
          hpToggled = true;
        }
      });
      c.later(4200, () => {
        if (hpToggled && !st().enabled.height_plane) st().toggleRule("height_plane");
        hpToggled = false;
      });
    },
    leave: () => {
      st().setHoverRule(null);
      if (hpToggled && !st().enabled.height_plane) st().toggleRule("height_plane");
      hpToggled = false;
    },
  },
  {
    id: "camera",
    target: "camera",
    title: "Camera views",
    body: "Switch between top, oblique and street-level views to judge the massing against its neighbours.",
    enter: (c) => {
      c.fly("street");
      c.later(2600, () => c.fly("oblique"));
    },
  },
  {
    id: "site",
    target: "site",
    title: "Site checks",
    body: "Zone, road frontage and buildable area are checked first. If any of them fails, every concept fails.",
  },
  {
    id: "concepts",
    target: "concepts",
    title: "Three generated concepts",
    body: "Podium-tower, slab and courtyard schemes are fitted inside the allowed space to maximise floor area. Cycling through them now.",
    enter: (c) => {
      st().setSelected("slab");
      c.later(1600, () => st().setSelected("courtyard"));
      c.later(3200, () => st().setSelected("podium"));
    },
  },
  {
    id: "brief",
    target: "brief",
    title: "Your brief",
    body: "Set floors and site coverage to test your own idea. Trying 45 floors at 80% coverage to show what breaks.",
    enter: (c) => {
      st().setSelected("brief");
      c.later(500, () => st().setBrief({ floors: 45, coverage: 0.8 }));
    },
  },
  {
    id: "checklist",
    target: "checklist",
    title: "Checklist",
    body: "Each rule shows pass or fail with the actual value against the limit, the margin and the legal clause it comes from.",
    enter: () => st().setSelected("brief"),
  },
  {
    id: "export",
    target: "export",
    title: "Export and share",
    body: "Save a PNG of the view or copy the link: the URL holds the plot, type, rules and concept. Replay this tour anytime from the help button.",
  },
];
