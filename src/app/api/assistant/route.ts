import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { money } from "@/lib/types";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in to use your financial assistant." }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const message = String(body.message || "").trim();
  if (!message || message.length > 1000) return NextResponse.json({ error: "Enter a question (up to 1,000 characters)." }, { status: 400 });

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0,10);
  const prevStart = new Date(now.getFullYear(), now.getMonth()-1, 1).toISOString().slice(0,10);
  const { data: txns } = await supabase.from("transactions").select("type,amount,category,transaction_date").eq("user_id", user.id).order("transaction_date", { ascending: false }).limit(2000);
  const { data: budgets } = await supabase.from("budgets").select("category,limit_amount,period_start").eq("user_id", user.id).eq("period_start", monthStart);
  const { data: goals } = await supabase.from("goals").select("name,target_amount,current_amount,target_date,status").eq("user_id", user.id).eq("status", "active");

  const rows = txns || [];
  const current = rows.filter(t => t.type === "expense" && t.transaction_date >= monthStart);
  const previous = rows.filter(t => t.type === "expense" && t.transaction_date >= prevStart && t.transaction_date < monthStart);
  const total = current.reduce((s,t) => s + Number(t.amount), 0);
  const prevTotal = previous.reduce((s,t) => s + Number(t.amount), 0);
  const lower = message.toLowerCase();
  let answer = "";

  if (/last month|previous month|compare.*month/.test(lower)) {
    answer = `Your recorded expenses were ${money(prevTotal)} last month and ${money(total)} this month so far. ${prevTotal ? `That is ${total >= prevTotal ? "up" : "down"} ${Math.round(Math.abs(total-prevTotal)/prevTotal*100)}% compared with last month.` : "There is not enough previous-month data for a percentage comparison."}`;
  } else if (/budget/.test(lower)) {
    if (!budgets?.length) answer = "You have not set any budgets for this month yet. Add an overall or category budget to start tracking utilization.";
    else answer = budgets.map(b => {
      const spent = current.filter(t => b.category === "Overall" || t.category === b.category).reduce((s,t) => s + Number(t.amount),0);
      const pct = Number(b.limit_amount) ? Math.round(spent/Number(b.limit_amount)*100) : 0;
      return `${b.category}: ${money(spent)} of ${money(Number(b.limit_amount))} (${pct}% used)`;
    }).join("\n");
  } else if (/goal|save|saving/.test(lower)) {
    if (!goals?.length) answer = "You do not have an active savings goal yet. Create one with a target amount and date to see the monthly contribution required.";
    else answer = goals.map(g => {
      const remaining = Math.max(Number(g.target_amount)-Number(g.current_amount),0);
      const months = Math.max(1, Math.ceil((new Date(g.target_date).getTime()-now.getTime())/(30.4375*86400000)));
      return `${g.name}: ${money(remaining)} remaining. A simple estimate is ${money(remaining/months)} per month over ${months} month(s).`;
    }).join("\n");
  } else if (/food|grocer|transport|shopping|travel|entertainment|health|bill/.test(lower)) {
    const category = ["food & dining","groceries","transport","shopping","travel","entertainment","health","bills & utilities"].find(c => lower.includes(c.split(" ")[0]));
    const selected = category ? current.filter(t => t.category.toLowerCase() === category) : current;
    const sum = selected.reduce((s,t) => s + Number(t.amount),0);
    answer = `${category ? `Your ${category} ` : "Your "}recorded spending this month is ${money(sum)}. This is based on ${selected.length} transaction(s) recorded in FinWise.`;
  } else if (/spent|expense|spending|total/.test(lower)) {
    answer = `Your recorded expenses this month total ${money(total)} across ${current.length} transaction(s). ${prevTotal ? `Last month you recorded ${money(prevTotal)}.` : "There is no previous-month comparison data yet."}`;
  } else {
    answer = "I can help with your recorded expenses, category spending, budget utilization, month-on-month comparisons and savings goals. Try asking: “How much did I spend this month?”, “How is my budget doing?” or “How much should I save monthly for my goal?”";
  }

  await supabase.from("chat_messages").insert([
    { user_id: user.id, role: "user", content: message },
    { user_id: user.id, role: "assistant", content: answer }
  ]);
  return NextResponse.json({ answer, grounded: true });
}
