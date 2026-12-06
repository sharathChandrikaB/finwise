export type Txn = {
  id: string; user_id: string; type: "income" | "expense"; amount: number;
  category: string; description: string; transaction_date: string; created_at?: string;
};
export type Budget = { id: string; user_id: string; category: string; limit_amount: number; period_start: string };
export type Goal = {
  id: string; user_id: string; name: string; target_amount: number; current_amount: number;
  target_date: string; priority: "low" | "medium" | "high"; status: "active" | "completed" | "paused";
};
export type Challenge = { id: string; title: string; description: string; duration_days: number; rule_type: string; rule_value: number; reward_badge: string };
export type UserChallenge = { id: string; challenge_id: string; start_date: string; progress: number; status: string; challenge?: Challenge };
export const CATEGORIES = ["Food & Dining","Groceries","Transport","Shopping","Bills & Utilities","Entertainment","Health","Education","Travel","Personal Care","Income","Other"];
export const money = (n: number) => new Intl.NumberFormat("en-IN", { style:"currency", currency:"INR", maximumFractionDigits:0 }).format(Number(n || 0));
