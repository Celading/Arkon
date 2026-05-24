export interface ArkonGlobals {
  Color: Record<string, string>;
  FlexAlign: Record<string, string>;
  TextAlign: Record<string, string>;
  Style: Record<string, unknown>;
  Icons: Record<string, string>;
  curves: { springMotion: () => string };
}

export const globals: ArkonGlobals = {
  Color: {
    Transparent: 'transparent',
    White: '#ffffff',
    Black: '#000000',
  },
  FlexAlign: {
    Start: 'flex-start',
    Center: 'center',
    End: 'flex-end',
    SpaceBetween: 'space-between',
    SpaceAround: 'space-around',
    SpaceEvenly: 'space-evenly',
  },
  TextAlign: {
    Start: 'left',
    Center: 'center',
    End: 'right',
  },
  Style: {
    ColorsText: '#0c0c0c',
    ColorsText2: '#111111',
    ColorsText3: '#1f1f1f',
    ColorsText4: '#333333',
    ColorsBg: '#f8f8f8',
    ColorsBg2: '#f2f2f2',
    ColorsBg3: '#c8c8c8',
    ColorsBg5: '#8e8e8e',
    setPd(top: number, bottom: number, left: number, right: number) {
      return { top, bottom, left, right };
    },
    setLinearBg(start: string, end: string, deg = 180) {
      return `linear-gradient(${deg}deg, ${start}, ${end})`;
    },
  },
  Icons: new Proxy({} as Record<string, string>, {
    get: (_, prop) => String(prop),
  }),
  curves: {
    springMotion: () => 'spring',
  },
};

export function resolveGlobal(name: string): unknown {
  if (name in globals) {
    return globals[name as keyof ArkonGlobals];
  }
  return undefined;
}

export function resolveStyleProperty(prop: string): unknown {
  return (globals.Style as Record<string, unknown>)[prop];
}
