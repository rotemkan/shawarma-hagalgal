// One customer order = one row. The database keeps a separate record per dish / fries / can;
// records sent together have the same name, phone and exact order time, so they are shown as one.
// Display only: the records, the stock and the day summary keep working per record.
import { esc } from "./safe.js";

const first = (list) => (list || [])[0] || "";

// Anyone can send an order, so its shape is not guaranteed. A damaged one must not stop the whole screen from loading.
const asText = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
function safeOrder(order) {
    const o = order && typeof order === "object" ? { ...order } : {};
    for (const key of ["name", "phone", "address", "dishComments", "paymentMethod"]) o[key] = asText(o[key]);
    for (const key of ["wrapping", "options", "additions", "drinks"]) o[key] = (Array.isArray(o[key]) ? o[key] : [o[key]]).map(asText);
    for (const key of ["orderTime", "handledTime"]) if (!/^\d{1,2}:\d{1,2}:\d{1,2}$/.test(o[key])) delete o[key];
    o.price = Number(o.price) || 0;
    return o;
}
export const safeOrders = (data) => Object.fromEntries(Object.entries(data || {}).map(([id, order]) => [id, safeOrder(order)]));

// entries = [[id, record], ...] -> [{ ids, records }, ...] in the same order
export function groupOrders(entries) {
    const groups = new Map();
    entries.forEach(([id, record]) => {
        const key = record.orderTime ? JSON.stringify([record.name, record.phone, record.orderTime]) : id;
        if (!groups.has(key)) groups.set(key, { ids: [], records: [] });
        groups.get(key).ids.push(id);
        groups.get(key).records.push(record);
    });
    return [...groups.values()];
}

const times = (n) => (n > 1 ? ` <b class="times" dir="ltr">×${n}</b>` : "");

// ["ציפס", "ציפס", "פוטטוס"] -> "ציפס ×2", "פוטטוס"
function counted(values) {
    const counts = new Map();
    values.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
    return [...counts].map(([v, n]) => `<span class="nowrap">${esc(v)}${times(n)}</span>`).join("<br>");
}

const unique = (records, field) => [...new Set(records.map((r) => (r[field] || "").trim()).filter(Boolean))].map(esc).join("<br>");
const text = (value) => (value || "").trim();

// Every dish gets its own fries and drink next to it. What was ordered separately goes to the dish that has the fewest,
// so 2 pitas + 2 fries = one each, and 1 pita + 2 fries = "ציפס ×2".
function toLines(records) {
    const items = (r, field) => (r[field] || []).filter(Boolean);
    const lines = records.filter((r) => first(r.wrapping)).map((r) => ({
        record: r, n: 1, dish: first(r.wrapping), additions: items(r, "additions"), drinks: items(r, "drinks"), comment: text(r.dishComments)
    }));
    const loose = records.filter((r) => !first(r.wrapping));
    if (!lines.length) lines.push({ record: null, n: 1, dish: "", additions: [], drinks: [], comment: "" });
    for (const field of ["additions", "drinks"]) {
        loose.flatMap((r) => items(r, field)).forEach((v) =>
            lines.reduce((least, line) => (line[field].length < least[field].length ? line : least))[field].push(v));
    }
    const notes = loose.map((r) => text(r.dishComments)).filter(Boolean);
    if (notes.length) lines[0].comment = [lines[0].comment, ...notes].filter(Boolean).join(", ");

    // Dishes that are the same in everything (toppings, fries, drink and comment) become one line with ×2
    const same = new Map();
    lines.forEach((line) => {
        const key = JSON.stringify([line.dish, line.record ? [...(line.record.options || [])].sort() : [], [...line.additions].sort(), [...line.drinks].sort(), line.comment]);
        const twin = same.get(key);
        if (!twin) { same.set(key, line); return; }
        twin.n++;
        twin.additions.push(...line.additions);
        twin.drinks.push(...line.drinks);
    });
    return [...same.values()];
}

// toppings(record) -> safe HTML for the toppings of one dish.
// Returns the table rows of one customer order: a strip per dish, with the customer details spanning all of them.
export function orderRows({ records }, toppings) {
    const lines = toLines(records);
    const dishes = records.filter((r) => first(r.wrapping)).length;
    const price = records.reduce((sum, r) => sum + (Number(r.price) || 0), 0);
    const span = lines.length > 1 ? ` rowspan="${lines.length}"` : "";
    return lines.map((line, i) => {
        const row = document.createElement("tr");
        row.className = i ? "order-more" : "order-first";
        row.innerHTML = (i ? "" : `
            <td class="c-name"${span}>${esc(records[0].name)}${dishes > 1 ? `<span class="dish-count">${dishes} מנות</span>` : ""}</td>
            <td class="c-phone"${span}>${esc(records[0].phone)}</td>`) + `
            <td class="c-dish">${esc(line.dish)}${times(line.n)}</td>
            <td>${line.record ? toppings(line.record) : ""}</td>
            <td>${counted(line.additions)}</td>
            <td>${counted(line.drinks)}</td>` + (i ? "" : `
            <td class="c-address"${span}>${unique(records, "address")}</td>`) + `
            <td><span style="color: red;font-weight: bold;">${esc(line.comment)}</span></td>` + (i ? "" : `
            <td class="c-price"${span}>${price || "N/A"}</td>
            <td${span}>${unique(records, "paymentMethod")}</td>`);
        return row;
    });
}
