const KEY = "owe-tracker-v1";
let records = load();
let filter = "open";

const $ = (id) => document.getElementById(id);
const naira = (n) => "₦" + Number(n).toLocaleString("en-NG");

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; }
  catch { return []; }
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(records)); } catch {}
}

function toWhatsAppNumber(phone) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("234")) return digits;
  if (digits.startsWith("0")) return "234" + digits.slice(1);
  return digits;
}

function render() {
  const open = records.filter((r) => !r.paid);
  $("owedToMe").textContent = naira(open.filter((r) => r.type === "owedToMe").reduce((s, r) => s + r.amount, 0));
  $("iOwe").textContent = naira(open.filter((r) => r.type === "iOwe").reduce((s, r) => s + r.amount, 0));

  const shown = records.filter((r) =>
    filter === "all" ? true : filter === "paid" ? r.paid : !r.paid
  );

  const list = $("list");
  list.innerHTML = "";
  if (!shown.length) {
    list.innerHTML = '<div class="empty">Nothing here yet.</div>';
    return;
  }

  shown.slice().reverse().forEach((r) => {
    const el = document.createElement("div");
    el.className = "item" + (r.paid ? " paid" : "");

    const top = document.createElement("div");
    top.className = "row";
    const left = document.createElement("div");
    const nameEl = document.createElement("strong");
    nameEl.textContent = r.name;
    const sub = document.createElement("div");
    sub.className = "sub";
    sub.textContent = (r.type === "owedToMe" ? "Owes you" : "You owe") +
      (r.note ? " · " + r.note : "") + " · " + new Date(r.date).toLocaleDateString("en-NG");
    left.append(nameEl, sub);
    const amt = document.createElement("strong");
    amt.className = r.type === "owedToMe" ? "green" : "red";
    amt.textContent = naira(r.amount);
    top.append(left, amt);

    const actions = document.createElement("div");
    actions.className = "actions";

    const paidBtn = document.createElement("button");
    paidBtn.textContent = r.paid ? "Mark unpaid" : "Mark paid";
    paidBtn.onclick = () => { r.paid = !r.paid; save(); render(); };
    actions.append(paidBtn);

    if (r.phone && r.type === "owedToMe" && !r.paid) {
      const remind = document.createElement("button");
      remind.textContent = "Remind on WhatsApp";
      remind.onclick = () => {
        const msg = `Hello ${r.name}, a friendly reminder about the ${naira(r.amount)}${r.note ? " for " + r.note : ""}. Thank you!`;
        window.open(`https://wa.me/${toWhatsAppNumber(r.phone)}?text=${encodeURIComponent(msg)}`, "_blank");
      };
      actions.append(remind);
    }

    const del = document.createElement("button");
    del.textContent = "Delete";
    del.onclick = () => {
      if (confirm("Delete this record?")) {
        records = records.filter((x) => x.id !== r.id);
        save();
        render();
      }
    };
    actions.append(del);

    el.append(top, actions);
    list.append(el);
  });
}

$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  const amount = parseFloat($("amount").value);
  if (!amount || amount <= 0) return;
  records.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: $("name").value.trim(),
    phone: $("phone").value.trim(),
    amount,
    type: $("type").value,
    note: $("note").value.trim(),
    paid: false,
    date: new Date().toISOString(),
  });
  save();
  e.target.reset();
  render();
});

document.querySelectorAll(".tabs button").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    filter = btn.dataset.filter;
    render();
  });
});

render();
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}