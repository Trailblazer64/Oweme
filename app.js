const SUPABASE_URL = "https://jhppmtynhtldyuyafpns.supabase.co";
const SUPABASE_KEY = "sb_publishable_Hrzu9n6oW3m6sOx9-Ngdsw_egOOsyWA";

const $ = (id) => document.getElementById(id);
const naira = (n) => "₦" + Number(n).toLocaleString("en-NG");

if (!window.supabase) {
  document.body.innerHTML =
    '<p style="padding:24px;font-family:sans-serif">Please connect to the internet and refresh.</p>';
  throw new Error("Supabase library not loaded");
}

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let records = [];
let filter = "open";
let mode = "login";
let demo = false;
let recovering = false;
let openPay = null;

const DEMO_RECORDS = [
  { id: "demo1", name: "Ade", phone: "08012345678", amount: 2000, type: "owedToMe", note: "rice", paid: false, payments: [], reminder_count: 0, created_at: new Date().toISOString() },
  { id: "demo2", name: "Chika", phone: "", amount: 5000, type: "iOwe", note: "transport", paid: false, payments: [], reminder_count: 0, created_at: new Date(Date.now() - 86400000).toISOString() },
];

const paidSum = (r) => (r.payments || []).reduce((s, p) => s + Number(p.amount), 0);
const balanceOf = (r) => (r.paid ? 0 : Math.max(r.amount - paidSum(r), 0));

function toWhatsAppNumber(phone) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("234")) return digits;
  if (digits.startsWith("0")) return "234" + digits.slice(1);
  return digits;
}

function reminderText(r) {
  const n = r.reminder_count || 0;
  const what =
    (paidSum(r) > 0 ? "the remaining " : "the ") +
    naira(balanceOf(r)) +
    (r.note ? " for " + r.note : "");

  if (n === 0) {
    return `Hey ${r.name}, hope you're good! Just a quick reminder about ${what}. No pressure, whenever you can 🙏`;
  }
  if (n === 1) {
    return `Hi ${r.name}, following up on ${what}. Please let me know when you can send it. Thank you.`;
  }
  return `Hello ${r.name}, I have reminded you a few times about ${what}. Please send it today, or tell me the exact date you will pay. Thank you.`;
}

/* ---------- Login and sign up ---------- */

function setAuthMsg(text, ok = false) {
  const el = $("authMsg");
  el.textContent = text;
  el.className = "auth-msg" + (ok ? " ok" : "");
  el.hidden = !text;
}

function setMode(newMode) {
  mode = newMode;
  const login = mode === "login";
  $("authTitle").textContent = login ? "Log in" : "Create account";
  $("authBtn").textContent = login ? "Log in" : "Sign up";
  $("switchText").textContent = login ? "No account yet?" : "Already have an account?";
  $("switchBtn").textContent = login ? "Sign up" : "Log in";
  $("password").autocomplete = login ? "current-password" : "new-password";
  $("forgotRow").hidden = newMode !== "login";
  setAuthMsg("");
}

$("switchBtn").addEventListener("click", () => setMode(mode === "login" ? "signup" : "login"));

$("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("email").value.trim();
  const password = $("password").value;
  setAuthMsg("Please wait...", true);

  if (mode === "login") {
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) return setAuthMsg(error.message);
  } else {
    const { data, error } = await db.auth.signUp({ email, password });
    if (error) return setAuthMsg(error.message);
    if (!data.session) {
      return setAuthMsg("Account created. Check your email to confirm it, then log in.", true);
    }
  }
  setAuthMsg("");
  e.target.reset();
});

$("logout").addEventListener("click", () => {
  if (demo) return exitDemo();
  openPay = null;
  db.auth.signOut();
});

async function showFor(session) {
  if (demo && !session) return;
  if (session) leaveDemo();

  $("logout").hidden = !session || recovering;

  if (recovering) {
    $("auth").hidden = true;
    $("app").hidden = true;
    $("reset").hidden = false;
    return;
  }

  $("reset").hidden = true;
  if (session) {
    $("auth").hidden = true;
    $("app").hidden = false;
    await loadRecords();
  } else {
    records = [];
    $("app").hidden = true;
    $("auth").hidden = false;
  }
}

db.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY") recovering = true;
  if (["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT", "PASSWORD_RECOVERY"].includes(event)) {
    setTimeout(() => showFor(session), 0);
  }
});

/* ---------- Forgot and reset password ---------- */

function setResetMsg(text, ok = false) {
  const el = $("resetMsg");
  el.textContent = text;
  el.className = "auth-msg" + (ok ? " ok" : "");
  el.hidden = !text;
}

$("forgotBtn").addEventListener("click", async () => {
  const email = $("email").value.trim();
  if (!email) return setAuthMsg("Type your email above first, then tap Forgot password.");
  setAuthMsg("Please wait...", true);
  const { error } = await db.auth.resetPasswordForEmail(email, {
    redirectTo: location.origin + location.pathname,
  });
  if (error) return setAuthMsg(error.message);
  setAuthMsg("If that email has an account, a reset link is on its way. Check your inbox and spam folder.", true);
});

$("resetForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const password = $("newPassword").value;
  setResetMsg("Please wait...", true);
  const { error } = await db.auth.updateUser({ password });
  if (error) return setResetMsg(error.message);
  recovering = false;
  history.replaceState(null, "", location.pathname);
  e.target.reset();
  setResetMsg("");
  const { data } = await db.auth.getSession();
  showFor(data.session);
});

/* ---------- Demo mode ---------- */

function enterDemo() {
  demo = true;
  records = DEMO_RECORDS.map((r) => ({ ...r }));
  filter = "open";
  openPay = null;
  document.querySelectorAll(".tabs button").forEach((b) =>
    b.classList.toggle("active", b.dataset.filter === "open")
  );
  $("auth").hidden = true;
  $("reset").hidden = true;
  $("app").hidden = false;
  $("addCard").hidden = true;
  $("demoBanner").hidden = false;
  $("logout").textContent = "Exit demo";
  $("logout").hidden = false;
  render();
}

function leaveDemo() {
  demo = false;
  $("demoBanner").hidden = true;
  $("addCard").hidden = false;
  $("preview").hidden = true;
  $("logout").textContent = "Log out";
}

async function exitDemo(goSignup = false) {
  leaveDemo();
  records = [];
  setMode(goSignup ? "signup" : "login");
  const { data } = await db.auth.getSession();
  showFor(data.session);
}

function openPreview(r) {
  $("bubble").textContent = reminderText(r);
  $("preview").hidden = false;
}

$("demoBtn").addEventListener("click", enterDemo);
$("demoSignup").addEventListener("click", () => exitDemo(true));
$("previewSignup").addEventListener("click", () => exitDemo(true));
$("previewClose").addEventListener("click", () => ($("preview").hidden = true));
$("preview").addEventListener("click", (e) => {
  if (e.target === $("preview")) $("preview").hidden = true;
});

/* ---------- Records and payments ---------- */

async function loadRecords() {
  const { data, error } = await db
    .from("records")
    .select("*, payments(id, amount, created_at)")
    .order("created_at", { ascending: true });
  if (error) return alert("Could not load records: " + error.message);
  records = data.map((r) => ({
    ...r,
    amount: Number(r.amount),
    reminder_count: Number(r.reminder_count || 0),
    payments: (r.payments || [])
      .map((p) => ({ ...p, amount: Number(p.amount) }))
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at)),
  }));
  render();
}

async function addPayment(r, amt) {
  const { data, error } = await db
    .from("payments")
    .insert({ record_id: r.id, amount: amt })
    .select("id, amount, created_at")
    .single();
  if (error) return alert("Could not save payment: " + error.message);
  r.payments.push({ ...data, amount: Number(data.amount) });

  if (paidSum(r) >= r.amount - 0.001 && !r.paid) {
    const { error: e2 } = await db.from("records").update({ paid: true }).eq("id", r.id);
    if (e2) alert(e2.message);
    else r.paid = true;
  }
  openPay = null;
  render();
}

async function undoPayment(r) {
  const last = r.payments[r.payments.length - 1];
  if (!last) return;
  if (!confirm("Undo the last payment of " + naira(last.amount) + "?")) return;
  const { error } = await db.from("payments").delete().eq("id", last.id);
  if (error) return alert(error.message);
  r.payments.pop();
  if (r.paid) {
    const { error: e2 } = await db.from("records").update({ paid: false }).eq("id", r.id);
    if (e2) alert(e2.message);
    else r.paid = false;
  }
  render();
}

function sendReminder(r) {
  const text = reminderText(r);
  window.open(`https://wa.me/${toWhatsAppNumber(r.phone)}?text=${encodeURIComponent(text)}`, "_blank");

  const next = (r.reminder_count || 0) + 1;
  db.from("records")
    .update({ reminder_count: next })
    .eq("id", r.id)
    .then(({ error }) => {
      if (!error) {
        r.reminder_count = next;
        render();
      }
    });
}

function render() {
  const open = records.filter((r) => !r.paid);
  $("owedToMe").textContent = naira(open.filter((r) => r.type === "owedToMe").reduce((s, r) => s + balanceOf(r), 0));
  $("iOwe").textContent = naira(open.filter((r) => r.type === "iOwe").reduce((s, r) => s + balanceOf(r), 0));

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
    const paidSoFar = paidSum(r);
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
      (r.note ? " · " + r.note : "") + " · " + new Date(r.created_at).toLocaleDateString("en-NG");
    left.append(nameEl, sub);
    if (paidSoFar > 0) {
      const prog = document.createElement("div");
      prog.className = "sub progress";
      prog.textContent = `Paid ${naira(paidSoFar)} of ${naira(r.amount)}`;
      left.append(prog);
    }
    if (!demo && !r.paid && r.type === "owedToMe" && (r.reminder_count || 0) > 0) {
      const rem = document.createElement("div");
      rem.className = "sub";
      rem.textContent = `Reminded ${r.reminder_count} ${r.reminder_count === 1 ? "time" : "times"}`;
      left.append(rem);
    }
    const amt = document.createElement("strong");
    amt.className = r.type === "owedToMe" ? "green" : "red";
    amt.textContent = r.paid
      ? naira(r.amount)
      : naira(balanceOf(r)) + (paidSoFar > 0 ? " left" : "");
    top.append(left, amt);
    el.append(top);

    if ((r.payments || []).length) {
      const hist = document.createElement("div");
      hist.className = "sub payhist";
      hist.textContent = "Payments: " + r.payments
        .map((p) => `${naira(p.amount)} (${new Date(p.created_at).toLocaleDateString("en-NG")})`)
        .join(", ");
      el.append(hist);
    }

    const actions = document.createElement("div");
    actions.className = "actions";

    if (demo) {
      if (r.type === "owedToMe") {
        const prev = document.createElement("button");
        prev.className = "demo-btn";
        prev.textContent = "See the WhatsApp reminder";
        prev.onclick = () => openPreview(r);
        actions.append(prev);
      }
    } else {
      if (!r.paid) {
        const payBtn = document.createElement("button");
        payBtn.textContent = "Add payment";
        payBtn.onclick = () => {
          openPay = openPay === r.id ? null : r.id;
          render();
        };
        actions.append(payBtn);
      }

      if (!r.paid || paidSoFar < r.amount - 0.001) {
        const paidBtn = document.createElement("button");
        paidBtn.textContent = r.paid ? "Mark unpaid" : "Mark paid";
        paidBtn.onclick = async () => {
          const { error } = await db.from("records").update({ paid: !r.paid }).eq("id", r.id);
          if (error) return alert(error.message);
          r.paid = !r.paid;
          openPay = null;
          render();
        };
        actions.append(paidBtn);
      }

      if (r.phone && r.type === "owedToMe" && !r.paid) {
        const remind = document.createElement("button");
        remind.textContent = (r.reminder_count || 0) > 0 ? "Remind again" : "Remind on WhatsApp";
        remind.onclick = () => sendReminder(r);
        actions.append(remind);
      }

      if ((r.payments || []).length) {
        const undo = document.createElement("button");
        undo.textContent = "Undo last payment";
        undo.onclick = () => undoPayment(r);
        actions.append(undo);
      }

      const del = document.createElement("button");
      del.textContent = "Delete";
      del.onclick = async () => {
        if (!confirm("Delete this record?")) return;
        const { error } = await db.from("records").delete().eq("id", r.id);
        if (error) return alert(error.message);
        records = records.filter((x) => x.id !== r.id);
        render();
      };
      actions.append(del);
    }

    if (actions.children.length) el.append(actions);

    if (!demo && openPay === r.id && !r.paid) {
      const bal = balanceOf(r);
      const row = document.createElement("div");
      row.className = "payrow";
      const input = document.createElement("input");
      input.type = "number";
      input.min = "1";
      input.step = "any";
      input.placeholder = "Amount paid (up to " + naira(bal) + ")";
      const save = document.createElement("button");
      save.className = "primary";
      save.textContent = "Save payment";
      save.onclick = () => {
        const v = parseFloat(input.value);
        if (!v || v <= 0) return alert("Enter the amount paid.");
        if (v > bal + 0.001) return alert("That is more than the balance of " + naira(bal) + ".");
        addPayment(r, v);
      };
      const cancel = document.createElement("button");
      cancel.textContent = "Cancel";
      cancel.onclick = () => {
        openPay = null;
        render();
      };
      row.append(input, save, cancel);
      el.append(row);
      setTimeout(() => input.focus(), 0);
    }

    list.append(el);
  });
}

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (demo) return;
  const form = e.target;
  const amount = parseFloat($("amount").value);
  if (!amount || amount <= 0) return;

  const { data, error } = await db
    .from("records")
    .insert({
      name: $("name").value.trim(),
      phone: $("phone").value.trim(),
      amount,
      type: $("type").value,
      note: $("note").value.trim(),
    })
    .select()
    .single();

  if (error) return alert("Could not save: " + error.message);
  records.push({ ...data, amount: Number(data.amount), reminder_count: 0, payments: [] });
  form.reset();
  render();
});

document.querySelectorAll(".tabs button").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    filter = btn.dataset.filter;
    openPay = null;
    render();
  });
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}