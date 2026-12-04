export type GP = {
  v: any;
  players: { id: string; name: string }[];
  me: { id: string; name: string };
  host: boolean;
  act: (a: Record<string, unknown>) => Promise<boolean>;
  busy: boolean;
  tr: (kk: string, ru: string) => string;
  lang: "kk" | "ru";
  now: () => number;
  name: (id: string | null | undefined) => string;
};
