// Orders are written by customers. Pass every value through esc() before putting it in innerHTML,
// so text like "<img onerror=...>" is shown as text and never runs on the admin pages.
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ENTITIES[char]);
}
