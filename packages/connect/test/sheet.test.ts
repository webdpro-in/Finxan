import { describe, expect, it } from "vitest";
import { SHEET_FIELDS, cellName, readCells, readHoldings, readNumber, suggest, type Book } from "../src";

const book = (rows: string[][], name = "Budget"): Book => ({ kind: "file", name: "b.xlsx", modified: "1", sheets: [{ name, rows }] });
const rows = [["My budget"], [], ["Cash in bank", "6000000"], ["Total revenue", "", "300000"], ["Total expenses", "800000.55"]];
const [cash, revenue, expenses] = SHEET_FIELDS.founder as [typeof SHEET_FIELDS.founder[0], typeof SHEET_FIELDS.founder[0], typeof SHEET_FIELDS.founder[0]];
const link = (b: Book) => ({ scale: "1" as const, cells: Object.fromEntries(SHEET_FIELDS.founder.map((f) => [f.id, suggest(b, f)!])) });

describe("linked spreadsheets", () => {
  it("suggests cells by their labels and reads them exactly", () => {
    const b = book(rows), l = link(b);
    expect(Object.values(l.cells).map(cellName)).toEqual(["B3", "C4", "B5"]);
    expect(readCells(b, l, SHEET_FIELDS.founder, "INR").values).toEqual({ cash: "6000000", revenue: "300000", expenses: "800000.55" });
    expect(suggest(book([["Notes", "12"]]), cash)).toBeNull();
    expect(cellName({ sheet: "x", row: 0, col: 27 })).toBe("AB1");
  });
  it("follows a cell when rows are added, and stops when it can't be sure", () => {
    const l = link(book(rows));
    expect(readCells(book([["New"], ...rows]), l, SHEET_FIELDS.founder, "INR").values.cash).toBe("6000000");
    expect(() => readCells(book([["Rent", "1"], ["Pay", "2"], ["Other", "3"]]), l, SHEET_FIELDS.founder, "INR")).toThrow(/Choose that cell again/);
    expect(() => readCells(book(rows, "Renamed"), l, SHEET_FIELDS.founder, "INR")).toThrow(/is gone/);
  });
  it("refuses errors, words, blanks, negatives, dates and the wrong currency", () => {
    const one = (v: string) => () => readNumber(book([[v]]), { sheet: "Budget", row: 0, col: 0 }, cash, "INR");
    expect(one("#Ref")).toThrow(/spreadsheet error/);
    expect(one("soon")).toThrow(/isn’t a number/);
    expect(one("")).toThrow(/empty/);
    expect(one("-5")).toThrow(/below zero/);
    expect(one("2026-01-31")).toThrow(/isn’t a number/);
    expect(one("$500")).toThrow(/isn’t in INR/);
    expect(one("₹60,00,000")()).toBe("6000000");
  });
  it("applies a scale to money but never to counts", () => {
    const b = book([["Cash", "60.5"], ["Units", "40"]]);
    expect(readNumber(b, { sheet: "Budget", row: 0, col: 1 }, cash, "INR", "100000")).toBe("6050000");
    expect(readNumber(b, { sheet: "Budget", row: 1, col: 1 }, SHEET_FIELDS.owner[1]!, "INR", "100000")).toBe("40");
    expect([revenue.money, expenses.money]).toEqual([true, true]);
  });
  it("reads holdings below a title, turns 0.015 into 1.5%, and keeps ids between syncs", () => {
    const b = book([["Portfolio"], ["Company", "Invested", "Date", "Ownership", "Valuation", "Valuation date"], ['A "B", Ltd', "1000000", "2023-04-01", "0.015", "120000000", "2025-06-30"], ["Bad", "x", "2023-04-01"]]);
    let n = 0; const id = () => String(++n);
    const first = readHoldings(b, "Budget", true, "INR", id), h = first.rows[0]!;
    expect(h).toMatchObject({ id: "1", company: 'A "B", Ltd', invested: { amount: "1000000", source: "connected" }, ownershipPct: { value: "1.5", source: "connected" } });
    expect(first.skipped).toHaveLength(1);
    expect(readHoldings(b, "Budget", true, "INR", id, first.ids).rows[0]!.id).toBe("1");
    expect(() => readHoldings(book([["a"]]), "Budget", false, "INR", id)).toThrow(/heading row/);
  });
});
