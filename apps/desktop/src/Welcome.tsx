import type { Currency } from "@finxan/engine";
import { Button, Choice, Logo, Ribbons, TextField, cx } from "@finxan/ui";
import { useState } from "react";
import { createWorkspace, type Role, type Workspace } from "./model";

const ROLES: [Role, string, string, string][] = [
  ["founder", "Founder", "Runway, hiring, funding rounds and what you keep", "My startup"],
  ["owner", "Business owner", "Cash flow, profit, loans and what you can afford", "My business"],
  ["investor", "Investor", "Holdings, returns and exit outcomes", "My investments"],
];

export function NewWorkspace({ onCreate, big }: { onCreate: (w: Workspace) => void; big?: boolean }) {
  const [role, setRole] = useState<Role>("founder");
  const [currency, setCurrency] = useState<Currency>("INR");
  const [name, setName] = useState<string | null>(null);
  const suggested = ROLES.find((r) => r[0] === role)![3];
  const make = (sample: boolean) => onCreate(createWorkspace(role, sample ? `Sample ${ROLES.find((r) => r[0] === role)![1].toLowerCase()}` : name?.trim() || suggested, sample ? "INR" : currency, sample));
  return (
    <div className="space-y-6">
      <fieldset><legend className={big ? "text-2xl font-semibold" : "mb-1 text-[13px] font-medium"}>What describes you?</legend>
        <div className={cx("divide-y divide-line overflow-hidden rounded-lg border border-edge", big && "mt-4")}>{ROLES.map(([id, label, text]) => (
          <label key={id} className="relative flex items-center gap-4 bg-surface px-4 py-3.5 has-checked:bg-act-wash has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-act"><input type="radio" name="role" className="peer sr-only" checked={role === id} onChange={() => setRole(id)} /><span className="slant h-9 w-2 shrink-0 rounded-[2px] bg-line peer-checked:bg-corange" /><span><span className="block font-semibold">{label}</span><span className="text-sm text-soft">{text}</span></span></label>
        ))}</div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2"><TextField label="Workspace name" value={name ?? suggested} onChange={setName} maxLength={60} /><Choice label="Currency" value={currency} onChange={setCurrency} options={[["INR", "₹ Rupees"], ["USD", "$ Dollars"]]} /></div>
      <div className="flex flex-wrap items-center gap-3"><Button kind="main" onClick={() => make(false)}>Use my numbers</Button><Button onClick={() => make(true)}>Explore with sample data</Button></div>
    </div>
  );
}

export const Welcome = ({ onCreate }: { onCreate: (w: Workspace) => void }) => (
  <main className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
    <div className="relative flex flex-col gap-10 overflow-hidden border-r border-line bg-surface p-10 pb-52 lg:p-14 lg:pb-72">
      <Ribbons className="absolute right-0 bottom-0 h-44 w-full lg:h-[46%]" />
      <p className="flex items-center gap-2.5 text-lg font-semibold"><Logo size={30} />finxan</p>
      <div className="relative max-w-md lg:mt-14"><h1 className="text-4xl leading-[1.1] font-semibold tracking-tight lg:text-5xl">See what a money decision does before you make it.</h1><p className="mt-5 text-soft">No account. Your numbers stay on this computer unless you connect a service or ask an AI.</p></div>
    </div>
    <div className="flex items-center p-8 lg:p-14"><div className="w-full max-w-lg"><NewWorkspace onCreate={onCreate} big /></div></div>
  </main>
);
