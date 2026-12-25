import { Button } from "@finxan/ui";
import type { ReactNode } from "react";

/** The page opens with an answer in words, then the numbers behind it. */
export const Lead = ({ children, note, actions }: { children: ReactNode; note?: ReactNode; actions?: ReactNode }) => (
  <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pt-1 pb-1"><div className="min-w-0"><p className="max-w-[34ch] text-[1.7rem] leading-[1.2] font-semibold tracking-tight text-balance" aria-live="polite">{typeof children === "string" ? children.replace(/(\d) (lakh|cr|months?)\b/g, "$1\u00a0$2") : children}</p>{note && <p className="mt-2 max-w-[70ch] text-sm text-soft">{note}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</header>
);
export const RemoveButton = ({ label, onClick }: { label: string; onClick: () => void }) => <Button kind="ghost" small icon="trash" aria-label={label} title={label} onClick={onClick} />;
