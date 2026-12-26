import { cx } from "@finxan/ui";

export const text = (e: unknown) => (e instanceof Error ? e.message : String(e));
const STATUS = { off: ["Not connected", "bg-edge"], wait: ["Connecting", "bg-cblue"], busy: ["Syncing", "bg-cblue"], on: ["Connected", "bg-cgreen"], fix: ["Needs attention", "bg-corange"], soon: ["Coming soon", "bg-edge"], ready: ["No setup needed", "bg-cgreen"] } as const;
export const Status = ({ is }: { is: keyof typeof STATUS }) => <p role="status" className="inline-flex items-center gap-2 rounded-full border border-line bg-sunken px-3 py-1 text-[13px] font-medium"><span className={cx("size-2 rounded-full", STATUS[is][1])} />{STATUS[is][0]}</p>;
