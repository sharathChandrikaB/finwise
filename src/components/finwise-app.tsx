"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Budget, Challenge, CATEGORIES, Goal, money, Txn, UserChallenge } from "@/lib/types";
import { Activity, ArrowDownLeft, ArrowUpRight, Bell, Bot, CalendarDays, Check, ChevronDown, CircleHelp, Download, FileUp, Goal as GoalIcon, LayoutDashboard, LogOut, Menu, Plus, Search, Settings, Sparkles, Target, Trash2, TrendingDown, TrendingUp, Wallet, X, Home, Utensils, CarFront, ShoppingBag, Zap, Film, HeartPulse, GraduationCap, Plane, MoreHorizontal } from "lucide-react";

type Profile = { id: string; display_name: string; monthly_income: number; savings_target_pct: number; currency: string };
type Tab = "overview" | "transactions" | "budgets" | "goals" | "challenges" | "assistant" | "settings";
const localISODate = (date=new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
const today = () => localISODate();
const monthStart = () => { const date=new Date(); date.setDate(1); return localISODate(date); };

export default function FinwiseApp() {
  const supabase = useMemo(() => createClient(), []);
  const [user,setUser] = useState<any>(null);
  const [profile,setProfile] = useState<Profile|null>(null);
  const [txns,setTxns] = useState<Txn[]>([]);
  const [budgets,setBudgets] = useState<Budget[]>([]);
  const [goals,setGoals] = useState<Goal[]>([]);
  const [challenges,setChallenges] = useState<Challenge[]>([]);
  const [joined,setJoined] = useState<UserChallenge[]>([]);
  const [tab,setTab] = useState<Tab>("overview");
  const [loading,setLoading] = useState(true);
  const [notice,setNotice] = useState("");
  const [modal,setModal] = useState<"expense"|"budget"|"goal"|"contribute"|null>(null);
  const [selectedGoal,setSelectedGoal] = useState<Goal|null>(null);
  const [search,setSearch] = useState("");
  const [filter,setFilter] = useState("All");
  const [mobileMenu,setMobileMenu] = useState(false);
  const [assistantText,setAssistantText] = useState("");
  const [assistantReply,setAssistantReply] = useState("");
  const [assistantBusy,setAssistantBusy] = useState(false);
  const [form,setForm] = useState<any>({ type:"expense", amount:"", category:"Food & Dining", description:"", transaction_date:today(), limit_amount:"", name:"", target_amount:"", current_amount:"0", target_date:"", priority:"medium" });

  const flash = (s:string) => { setNotice(s); window.setTimeout(()=>setNotice(""),3500); };
  const load = useCallback(async (uid:string) => {
    const [p,t,b,g,c,j] = await Promise.all([
      supabase.from("profiles").select("*").eq("id",uid).maybeSingle(),
      supabase.from("transactions").select("*").eq("user_id",uid).order("transaction_date",{ascending:false}).limit(1000),
      supabase.from("budgets").select("*").eq("user_id",uid).order("period_start",{ascending:false}),
      supabase.from("goals").select("*").eq("user_id",uid).order("created_at",{ascending:false}),
      supabase.from("challenge_catalog").select("*").eq("active",true).order("sort_order"),
      supabase.from("user_challenges").select("*, challenge:challenge_catalog(*)").eq("user_id",uid).order("created_at",{ascending:false})
    ]);
    if (p.data) setProfile(p.data);
    setTxns((t.data||[]) as Txn[]); setBudgets((b.data||[]) as Budget[]);
    setGoals((g.data||[]) as Goal[]); setChallenges((c.data||[]) as Challenge[]);
    setJoined((j.data||[]) as UserChallenge[]);
  },[supabase]);

  useEffect(()=>{
    let alive=true;
    supabase.auth.getUser().then(async ({data})=>{
      if(!alive) return;
      if(data.user){ setUser(data.user); await load(data.user.id); }
      setLoading(false);
    });
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{
      setUser(session?.user||null);
      if(session?.user) load(session.user.id); else {setProfile(null);setTxns([]);setBudgets([]);setGoals([]);}
    });
    return ()=>{alive=false;subscription.unsubscribe();};
  },[supabase,load]);

  const currentTxns = txns.filter(t=>t.transaction_date>=monthStart());
  const monthExpenses = currentTxns.filter(t=>t.type==="expense").reduce((s,t)=>s+Number(t.amount),0);
  const monthIncome = currentTxns.filter(t=>t.type==="income").reduce((s,t)=>s+Number(t.amount),0);
  const income = Number(profile?.monthly_income||monthIncome||0);
  const saved = Math.max(0,income-monthExpenses);
  const goalSavings = goals.reduce((sum,goal)=>sum+Number(goal.current_amount||0),0);
  const activeBudgets = budgets.filter(b=>b.period_start===monthStart());
  const overallBudget = activeBudgets.find(b=>b.category==="Overall");
  const budgetUsed = overallBudget ? monthExpenses/Number(overallBudget.limit_amount)*100 : 0;
  const refresh = async()=>{if(user) await load(user.id);};

  async function addTransaction(e:React.FormEvent){
    e.preventDefault(); if(!user) return;
    const amount=Number(form.amount);
    if(!Number.isFinite(amount)||amount<=0){flash("Enter an amount greater than zero.");return;}
    const {error}=await supabase.from("transactions").insert({user_id:user.id,type:form.type,amount,category:form.category,description:form.description.trim(),transaction_date:form.transaction_date});
    if(error) flash(error.message); else {setModal(null);setForm({...form,amount:"",description:""});await refresh();flash("Transaction saved.");}
  }
  async function deleteTransaction(id:string){
    if(!confirm("Delete this transaction? This cannot be undone.")) return;
    const {error}=await supabase.from("transactions").delete().eq("id",id);
    if(error) flash(error.message); else {setTxns(v=>v.filter(t=>t.id!==id));flash("Transaction deleted.");}
  }
  async function saveBudget(e:React.FormEvent){
    e.preventDefault(); if(!user)return;
    const amount=Number(form.limit_amount);
    if(!Number.isFinite(amount)||amount<=0){flash("Enter a valid budget amount.");return;}
    const {error}=await supabase.from("budgets").upsert({user_id:user.id,category:form.category,limit_amount:amount,period_start:monthStart()},{onConflict:"user_id,period_start,category"});
    if(error)flash(error.message);else{setModal(null);await refresh();flash("Budget saved.");}
  }
  async function saveGoal(e:React.FormEvent){
    e.preventDefault();if(!user)return;
    const target=Number(form.target_amount), current=Number(form.current_amount||0);
    if(!form.name.trim()||target<=0||current<0||!form.target_date){flash("Complete the goal details with valid amounts and date.");return;}
    const {error}=await supabase.from("goals").insert({user_id:user.id,name:form.name.trim(),target_amount:target,current_amount:current,target_date:form.target_date,priority:form.priority,status:"active"});
    if(error)flash(error.message);else{setModal(null);await refresh();flash("Savings goal created.");}
  }
  async function contribute(e:React.FormEvent){
    e.preventDefault();if(!user||!selectedGoal)return;
    const amount=Number(form.amount);
    if(amount<=0){flash("Enter a contribution greater than zero.");return;}
    const {error}=await supabase.from("goal_contributions").insert({user_id:user.id,goal_id:selectedGoal.id,amount,contribution_date:today(),note:"Manual contribution"});
    if(error)flash(error.message);else{setModal(null);await refresh();flash("Goal contribution recorded.");}
  }
  async function joinChallenge(challenge:Challenge){
    if(!user)return;
    const exists=joined.some(j=>j.challenge_id===challenge.id && j.status!=="left");
    if(exists){flash("You have already joined this challenge.");return;}
    const {error}=await supabase.from("user_challenges").insert({user_id:user.id,challenge_id:challenge.id,start_date:today(),progress:0,status:"active"});
    if(error)flash(error.message);else{await refresh();flash("Challenge joined. Your progress is ready to track.");}
  }
  async function updateProfile(e:React.FormEvent){
    e.preventDefault();if(!user||!profile)return;
    const {error}=await supabase.from("profiles").update({display_name:profile.display_name,monthly_income:Number(profile.monthly_income),savings_target_pct:Number(profile.savings_target_pct)}).eq("id",user.id);
    if(error)flash(error.message);else flash("Profile updated.");
  }
  async function askAssistant(e:React.FormEvent){
    e.preventDefault();if(!assistantText.trim())return;setAssistantBusy(true);setAssistantReply("");
    try{const res=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:assistantText})});const data=await res.json();setAssistantReply(data.answer||data.error||"Unable to answer right now.");}
    catch{setAssistantReply("The assistant is temporarily unavailable. Please try again.");}
    finally{setAssistantBusy(false);}
  }
  async function importCsv(file:File){
    const text=await file.text();const lines=text.split(/\r?\n/).filter(Boolean);
    if(lines.length<2){flash("CSV has no transaction rows.");return;}
    const headers=lines[0].split(",").map(s=>s.trim().toLowerCase());
    const idx=(...names:string[])=>headers.findIndex(h=>names.includes(h));
    const ai=idx("amount","value"),di=idx("date","transaction_date"),ci=idx("category"),si=idx("description","merchant","name"),ti=idx("type");
    if(ai<0||di<0){flash("CSV needs amount and date columns. Optional: category, description, type.");return;}
    const rows:any[]=[];
    for(const line of lines.slice(1)){
      const cols=line.split(",").map(s=>s.trim().replace(/^"|"$/g,""));
      const amount=Number(cols[ai]),date=cols[di];
      if(amount>0&&/^\d{4}-\d{2}-\d{2}$/.test(date))rows.push({user_id:user.id,amount,transaction_date:date,category:ci>=0&&cols[ci]?cols[ci]:"Other",description:si>=0?cols[si]:"CSV import",type:ti>=0&&cols[ti]?.toLowerCase()==="income"?"income":"expense"});
    }
    if(!rows.length){flash("No valid rows found. Check the CSV date format (YYYY-MM-DD).");return;}
    const {error}=await supabase.from("transactions").insert(rows);
    if(error)flash(error.message);else{await refresh();flash(`${rows.length} transaction(s) imported.`);}
  }
  function exportData(){
    const payload={exported_at:new Date().toISOString(),transactions:txns,budgets,goals,joined_challenges:joined};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="finwise-data-export.json";a.click();URL.revokeObjectURL(a.href);
  }

  if(loading)return <div className="loading-screen"><div className="brand-mark">F</div><p>Loading your FinWise workspace…</p></div>;
  if(!user)return <AuthScreen supabase={supabase} />;

  const nav:[Tab,string,any][]=[
    ["overview","Overview",LayoutDashboard],["transactions","Transactions",Wallet],["budgets","Budgets",Activity],
    ["goals","Savings goals",Target],["challenges","Challenges",Sparkles],["assistant","AI assistant",Bot],["settings","Settings",Settings]
  ];
  const filtered=txns.filter(t=>(filter==="All"||t.type===filter.toLowerCase())&&(`${t.description} ${t.category}`.toLowerCase().includes(search.toLowerCase())));
  const recent=txns.slice(0,6);
  const spendByCategory=CATEGORIES.map(category=>({category,total:currentTxns.filter(t=>t.type==="expense"&&t.category===category).reduce((s,t)=>s+Number(t.amount),0)})).filter(x=>x.total>0).sort((a,b)=>b.total-a.total);
  const chartMonths=Array.from({length:6},(_,i)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-(5-i));const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;const rows=txns.filter(t=>t.transaction_date.startsWith(key));return {label:d.toLocaleDateString("en-IN",{month:"short"}),income:rows.filter(t=>t.type==="income").reduce((s,t)=>s+Number(t.amount),0),expense:rows.filter(t=>t.type==="expense").reduce((s,t)=>s+Number(t.amount),0)};});
  const chartCategories=spendByCategory.length>6?[...spendByCategory.slice(0,5),{category:"Other categories",total:spendByCategory.slice(5).reduce((sum,item)=>sum+item.total,0)}]:spendByCategory;


  return <div className="app-shell">
    <aside className={`sidebar ${mobileMenu?"open":""}`}>
      <div className="brand"><div className="brand-mark">F</div><div><strong>finwise</strong><small>PERSONAL FINANCE</small></div><button className="icon-btn mobile-close" onClick={()=>setMobileMenu(false)}><X size={18}/></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{nav.map(([id,label,Icon])=><button key={id} className={`nav-item ${tab===id?"active":""}`} onClick={()=>{setTab(id);setMobileMenu(false);}}><Icon size={18}/><span>{label}</span>{id==="assistant"&&<span className="nav-new">NEW</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="support-card"><div className="support-icon"><CircleHelp size={17}/></div><strong>Need a hand?</strong><p>Ask FinWise to explain your money patterns.</p><button onClick={()=>setTab("assistant")}>Open assistant <span>↗</span></button></div><div className="user-mini"><div className="avatar">{(profile?.display_name||user.email||"U").slice(0,1).toUpperCase()}</div><div className="user-meta"><strong>{profile?.display_name||user.email}</strong><small>{user.email}</small></div><button className="icon-btn" title="Sign out" onClick={()=>supabase.auth.signOut()}><LogOut size={17}/></button></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><button className="icon-btn menu-toggle" onClick={()=>setMobileMenu(true)}><Menu/></button><div className="breadcrumb">Workspace <span>/</span> <b>{nav.find(n=>n[0]===tab)?.[1]}</b></div><div className="top-actions"><span className="period-pill"><CalendarDays size={14}/> {new Date().toLocaleDateString("en-IN",{month:"long",year:"numeric"})}</span><button className="icon-btn notification-btn" title="Notifications"><Bell size={18}/></button><div className="avatar small">{(profile?.display_name||"U").slice(0,1).toUpperCase()}</div></div></header>
      <div className="page-content">
        {notice&&<div className="toast"><Check size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
        {tab==="overview"&&<><div className="page-heading"><div><div className="eyebrow">YOUR FINANCIAL SNAPSHOT</div><h1>Good {new Date().getHours()<12?"morning":new Date().getHours()<17?"afternoon":"evening"}, {profile?.display_name?.split(" ")[0]||"there"} <span className="wave">✦</span></h1><p>Here’s what’s happening with your money this month.</p></div><button className="primary-btn" onClick={()=>{setForm({...form,type:"expense",amount:""});setModal("expense");}}><Plus size={17}/> Add transaction</button></div>
        <section className="stats-grid overview-stats">
          <Stat title="Monthly income" value={money(income)} icon={<ArrowDownLeft/>} tone="green" note={`${monthIncome>0?money(monthIncome)+" recorded":"Planned monthly income"}`} badge="INCOME"/>
          <Stat title="Total expenses" value={money(monthExpenses)} icon={<ArrowUpRight/>} tone="orange" note={`${currentTxns.filter(t=>t.type==="expense").length} transactions this month`} badge="SPENDING"/>
          <Stat title="Available balance" value={money(saved)} icon={<Wallet/>} tone="blue" note="Income minus recorded expenses" badge="BALANCE"/>
          <Stat title="Total savings" value={money(goalSavings)} icon={<Target/>} tone="purple" note={`${goals.length} savings goals`} badge="SAVINGS"/>
        </section>
        <div className="content-grid overview-insights-grid">
          <section className="panel spending-panel donut-panel">
            <div className="panel-head"><div><h2>Spending breakdown</h2><p>Where your money went this month</p></div><button className="text-btn" onClick={()=>setTab("transactions")}>View all ↗</button></div>
            {chartCategories.length?<SpendingDonut rows={chartCategories} total={monthExpenses}/>:<Empty title="No expenses yet" body="Add your first expense to see your spending breakdown."/>}
            <div className="panel-foot"><span>Total recorded spending</span><strong>{money(monthExpenses)}</strong></div>
          </section>
          <section className="panel budget-panel">
            <div className="panel-head"><div><h2>Budget health</h2><p>Your monthly spending limit</p></div><button className="round-action" onClick={()=>setModal("budget")}><Plus size={17}/></button></div>
            {overallBudget?<><div className="budget-total"><strong>{money(monthExpenses)}</strong><span>of {money(Number(overallBudget.limit_amount))}</span></div><div className="progress-track thick"><div className={`progress-fill ${budgetUsed>=100?"danger":budgetUsed>=75?"warning":""}`} style={{width:`${Math.min(100,budgetUsed)}%`}}/></div><div className="budget-meta"><span>{Math.round(budgetUsed)}% used</span><span>{money(Number(overallBudget.limit_amount)-monthExpenses)} remaining</span></div>{budgetUsed>=75&&<div className="alert-note"><Bell size={15}/>{budgetUsed>=100?"You have crossed your overall budget.":"You have used over 75% of your overall budget."}</div>}</>:<Empty title="Set your first budget" body="Create an overall or category limit to stay on track." action="Create budget" onAction={()=>setModal("budget")}/>}
          </section>
        </div>
        <section className="panel cashflow-panel"><div className="panel-head"><div><h2>Cash flow statistics</h2><p>Income vs expenses across the last six months of transaction history</p></div><span className="period-pill chart-range"><CalendarDays size={14}/> Last 6 months</span></div><CashFlowChart rows={chartMonths}/></section>
        <section className="panel recent-panel"><div className="panel-head"><div><h2>Recent transactions</h2><p>Your latest money movements</p></div><button className="text-btn" onClick={()=>setTab("transactions")}>See all transactions ↗</button></div><TransactionTable rows={recent} onDelete={deleteTransaction}/></section>
        </>}
        {tab==="transactions"&&<><div className="page-heading"><div><div className="eyebrow">MONEY IN, MONEY OUT</div><h1>Transactions</h1><p>Track and understand every rupee.</p></div><div className="heading-actions"><label className="secondary-btn upload-btn"><FileUp size={16}/> Import CSV<input type="file" accept=".csv,text/csv" onChange={e=>e.target.files?.[0]&&importCsv(e.target.files[0])}/></label><button className="primary-btn" onClick={()=>setModal("expense")}><Plus size={17}/> Add transaction</button></div></div>
        <section className="panel"><div className="toolbar"><div className="search-box"><Search size={16}/><input placeholder="Search transactions…" value={search} onChange={e=>setSearch(e.target.value)}/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option><option>Expense</option><option>Income</option></select><button className="secondary-btn" onClick={exportData}><Download size={15}/> Export data</button></div><TransactionTable rows={filtered} onDelete={deleteTransaction}/></section></>}
        {tab==="budgets"&&<><div className="page-heading"><div><div className="eyebrow">PLAN WITH PURPOSE</div><h1>Budgets</h1><p>Give every rupee a plan. Review your monthly limits.</p></div><button className="primary-btn" onClick={()=>setModal("budget")}><Plus size={17}/> Create budget</button></div><div className="budget-cards">{activeBudgets.map(b=>{const spent=currentTxns.filter(t=>t.type==="expense"&&(b.category==="Overall"||t.category===b.category)).reduce((s,t)=>s+Number(t.amount),0);const pct=spent/Number(b.limit_amount)*100;return <div className="panel budget-card" key={b.id}><div className="budget-card-top"><span>{b.category}</span><span className={`status ${pct>=100?"red":pct>=75?"amber":"green"}`}>{pct>=100?"Over budget":pct>=75?"Approaching":"On track"}</span></div><strong>{money(spent)}</strong><small>of {money(Number(b.limit_amount))}</small><div className="progress-track thick"><div className={`progress-fill ${pct>=100?"danger":pct>=75?"warning":""}`} style={{width:`${Math.min(100,pct)}%`}}/></div><div className="budget-meta"><span>{Math.round(pct)}% utilized</span><span>{money(Number(b.limit_amount)-spent)} left</span></div></div>})}{!activeBudgets.length&&<div className="panel"><Empty title="No budgets for this month" body="Start with an overall monthly budget, then add category limits." action="Create a budget" onAction={()=>setModal("budget")}/></div>}</div></>}
        {tab==="goals"&&<><div className="page-heading"><div><div className="eyebrow">SMALL STEPS, BIG MILESTONES</div><h1>Savings goals</h1><p>Turn the things you want into a plan you can follow.</p></div><button className="primary-btn" onClick={()=>setModal("goal")}><Plus size={17}/> Create goal</button></div><div className="goal-grid">{goals.map(g=>{const pct=Math.min(100,Number(g.current_amount)/Number(g.target_amount)*100);const months=Math.max(1,Math.ceil((new Date(g.target_date).getTime()-Date.now())/(30.4375*86400000)));const remaining=Math.max(0,Number(g.target_amount)-Number(g.current_amount));return <div className="panel goal-card" key={g.id}><div className="goal-icon"><Target/></div><div className="goal-top"><div><h3>{g.name}</h3><p>Target date · {new Date(g.target_date).toLocaleDateString("en-IN",{month:"short",year:"numeric"})}</p></div><span className={`status ${g.status==="completed"?"green":"blue"}`}>{g.status}</span></div><div className="goal-amount"><strong>{money(Number(g.current_amount))}</strong><span>of {money(Number(g.target_amount))}</span></div><div className="progress-track thick"><div className="progress-fill" style={{width:`${pct}%`}}/></div><div className="budget-meta"><span>{Math.round(pct)}% saved</span><span>{money(remaining)} to go</span></div><div className="goal-plan"><Sparkles size={15}/><span>Suggested pace: <b>{money(remaining/months)}/month</b> for about {months} month(s)</span></div><button className="secondary-btn full-btn" onClick={()=>{setSelectedGoal(g);setForm({...form,amount:""});setModal("contribute");}}>＋ Add contribution</button></div>})}{!goals.length&&<div className="panel"><Empty title="Your first goal starts here" body="Create a goal for a trip, emergency fund, gadget or anything meaningful." action="Create savings goal" onAction={()=>setModal("goal")}/></div>}</div></>}
        {tab==="challenges"&&<><div className="page-heading"><div><div className="eyebrow">MAKE GOOD HABITS STICK</div><h1>Smart savings challenges</h1><p>Build momentum with small, measurable money habits.</p></div></div><div className="challenge-grid">{challenges.map(c=>{const joinedChallenge=joined.find(j=>j.challenge_id===c.id&&j.status!=="left");return <div className="panel challenge-card" key={c.id}><div className="challenge-emoji">{c.reward_badge||"✦"}</div><span className="status purple">{c.duration_days} days</span><h3>{c.title}</h3><p>{c.description}</p>{joinedChallenge?<div className="challenge-progress"><b>{joinedChallenge.progress}%</b><div className="progress-track"><div className="progress-fill" style={{width:`${joinedChallenge.progress}%`}}/></div><small>Challenge joined · progress can be updated in a future release</small></div>:<button className="primary-btn full-btn" onClick={()=>joinChallenge(c)}>Join challenge <span>→</span></button>}</div>})}{!challenges.length&&<div className="panel"><Empty title="Challenges are being prepared" body="Challenge templates will appear here after the database migration is applied."/></div>}</div></>}
        {tab==="assistant"&&<><div className="page-heading"><div><div className="eyebrow">YOUR MONEY, EXPLAINED</div><h1>Financial assistant <span className="ai-pill">BETA</span></h1><p>Ask questions about your recorded spending, budgets and savings goals.</p></div></div><div className="assistant-layout"><section className="panel assistant-chat"><div className="assistant-welcome"><div className="assistant-orb"><Sparkles/></div><h2>Let’s make sense of your money.</h2><p>I use your FinWise records to answer supported questions. Calculations are performed by the app, not guessed by AI.</p></div><div className="suggestion-list">{["How much did I spend this month?","How is my budget doing?","Compare my spending with last month","How much should I save for my goals?"].map(q=><button key={q} onClick={()=>setAssistantText(q)}>{q}<span>↗</span></button>)}</div>{assistantReply&&<div className="assistant-answer"><div className="assistant-label"><Bot size={16}/> FINWISE ASSISTANT</div><p>{assistantReply}</p><small>Based on your saved FinWise data · Not financial advice</small></div>}<form className="assistant-input" onSubmit={askAssistant}><input value={assistantText} onChange={e=>setAssistantText(e.target.value)} placeholder="Ask about your spending, budget or savings…"/><button className="primary-btn" disabled={assistantBusy||!assistantText.trim()}>{assistantBusy?"Thinking…":"Ask"} <span>↑</span></button></form></section><aside className="panel assistant-side"><h3><CircleHelp size={17}/> What I can help with</h3><ul><li>Monthly expense totals and categories</li><li>Budget utilization and remaining limits</li><li>Month-on-month comparisons</li><li>Goal progress and contribution estimates</li></ul><div className="privacy-note"><Check size={16}/><p>Your questions are processed on the server using your authenticated FinWise records. No bank credentials are collected.</p></div></aside></div></>}
        {tab==="settings"&&<><div className="page-heading"><div><div className="eyebrow">MAKE FINWISE YOURS</div><h1>Profile & settings</h1><p>Manage your personal finance preferences.</p></div></div><div className="settings-grid"><form className="panel settings-form" onSubmit={updateProfile}><h2>Personal profile</h2><p>These settings help FinWise calculate your planning summaries.</p><label>Display name<input value={profile?.display_name||""} onChange={e=>setProfile(profile?{...profile,display_name:e.target.value}:null)} required/></label><label>Monthly income (₹)<input type="number" min="0" value={profile?.monthly_income||0} onChange={e=>setProfile(profile?{...profile,monthly_income:Number(e.target.value)}:null)}/></label><label>Monthly savings target (%)<input type="number" min="0" max="100" value={profile?.savings_target_pct||20} onChange={e=>setProfile(profile?{...profile,savings_target_pct:Number(e.target.value)}:null)}/></label><button className="primary-btn">Save changes</button></form><section className="panel settings-form"><h2>Data & privacy</h2><p>Keep a copy of your financial records or sign out from this device.</p><button className="secondary-btn" onClick={exportData}><Download size={16}/> Export my data</button><button className="secondary-btn" onClick={()=>supabase.auth.signOut()}><LogOut size={16}/> Sign out</button><div className="privacy-note"><Check size={16}/><p>FinWise uses Supabase authentication and row-level database policies. You can request account deletion through your Supabase project owner until a self-service deletion workflow is added.</p></div></section></div></>}
      </div>
      <footer className="app-footer">FinWise <span>·</span> Your money. Your insights. Your control. <span className="footer-right">Private by design · INR</span></footer>
    </main>
    {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(null);}}><div className="modal"><div className="modal-head"><div><div className="eyebrow">FINWISE</div><h2>{modal==="expense"?"Add transaction":modal==="budget"?"Create monthly budget":modal==="goal"?"Create savings goal":"Add goal contribution"}</h2></div><button className="icon-btn" onClick={()=>setModal(null)}><X/></button></div>
      {modal==="expense"&&<form onSubmit={addTransaction} className="modal-form"><label>Transaction type<select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}><option value="expense">Expense</option><option value="income">Income</option></select></label><label>Amount (₹)<input type="number" min="1" step="0.01" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})} required placeholder="e.g. 850"/></label><label>Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label><label>Description<input value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="e.g. Lunch with colleagues"/></label><label>Date<input type="date" value={form.transaction_date} onChange={e=>setForm({...form,transaction_date:e.target.value})} required/></label><button className="primary-btn full-btn">Save transaction</button></form>}
      {modal==="budget"&&<form onSubmit={saveBudget} className="modal-form"><label>Budget category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}><option>Overall</option>{CATEGORIES.filter(c=>c!=="Income").map(c=><option key={c}>{c}</option>)}</select></label><label>Monthly limit (₹)<input type="number" min="1" value={form.limit_amount} onChange={e=>setForm({...form,limit_amount:e.target.value})} required placeholder="e.g. 25000"/></label><p className="form-hint">Budgets apply to the current calendar month. Saving the same category again updates its limit.</p><button className="primary-btn full-btn">Save budget</button></form>}
      {modal==="goal"&&<form onSubmit={saveGoal} className="modal-form"><label>Goal name<input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required placeholder="e.g. Japan trip"/></label><label>Target amount (₹)<input type="number" min="1" value={form.target_amount} onChange={e=>setForm({...form,target_amount:e.target.value})} required/></label><label>Already saved (₹)<input type="number" min="0" value={form.current_amount} onChange={e=>setForm({...form,current_amount:e.target.value})}/></label><label>Target date<input type="date" min={today()} value={form.target_date} onChange={e=>setForm({...form,target_date:e.target.value})} required/></label><label>Priority<select value={form.priority} onChange={e=>setForm({...form,priority:e.target.value})}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label><button className="primary-btn full-btn">Create goal</button></form>}
      {modal==="contribute"&&<form onSubmit={contribute} className="modal-form"><p className="form-hint">Contribution for <b>{selectedGoal?.name}</b>. This records an allocation to the goal; it does not create a second expense transaction.</p><label>Contribution amount (₹)<input type="number" min="1" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})} required/></label><button className="primary-btn full-btn">Record contribution</button></form>}
    </div></div>}
  </div>;
}

function Stat({title,value,icon,tone,note,badge}:{title:string;value:string;icon:React.ReactNode;tone:string;note:string;badge:string}){
  return <div className={`panel stat-card stat-card-${tone}`}><div className="stat-top"><div className={`stat-icon ${tone}`}>{icon}</div><span className="stat-badge">{badge}</span></div><div className="stat-title">{title}</div><strong>{value}</strong><small>{note}</small></div>;
}
const categoryIcon=(category:string)=>{
  const key=category.toLowerCase();
  if(key.includes("food")||key.includes("dining"))return Utensils;
  if(key.includes("grocer"))return ShoppingBag;
  if(key.includes("transport"))return CarFront;
  if(key.includes("shop"))return ShoppingBag;
  if(key.includes("bill")||key.includes("utilit"))return Zap;
  if(key.includes("entertain"))return Film;
  if(key.includes("health"))return HeartPulse;
  if(key.includes("education"))return GraduationCap;
  if(key.includes("travel"))return Plane;
  if(key.includes("home")||key.includes("housing"))return Home;
  return MoreHorizontal;
};
const DONUT_COLORS=["#00d6a0","#f5a65b","#e8c547","#72a9f5","#b69aff","#e879a9"];
function SpendingDonut({rows,total}:{rows:{category:string;total:number}[];total:number}){
  const sum=rows.reduce((s,r)=>s+r.total,0);
  const radius=68,circumference=2*Math.PI*radius;
  let offset=0;
  const segments=rows.map((row,i)=>{const length=sum>0?row.total/sum*circumference:0;const segment={...row,color:DONUT_COLORS[i%DONUT_COLORS.length],length,offset};offset+=length;return segment;});
  return <div className="donut-layout"><div className="donut-visual"><svg viewBox="0 0 180 180" role="img" aria-label={`Spending breakdown totaling ${money(total)}`}><circle cx="90" cy="90" r={radius} fill="none" stroke="#1c3930" strokeWidth="19"/><g transform="rotate(-90 90 90)">{segments.map(s=><circle key={s.category} cx="90" cy="90" r={radius} fill="none" stroke={s.color} strokeWidth="19" strokeDasharray={`${Math.max(0,s.length-3)} ${circumference}`} strokeDashoffset={-s.offset} strokeLinecap="round"><title>{s.category}: {money(s.total)}</title></circle>)}</g><circle cx="90" cy="90" r="53" fill="#0d211b"/><text x="90" y="82" textAnchor="middle" className="donut-center-label">TOTAL SPENT</text><text x="90" y="104" textAnchor="middle" className="donut-center-value">{money(total)}</text></svg></div><div className="donut-legend">{segments.map(s=>{const Icon=categoryIcon(s.category);return <div className="donut-legend-row" key={s.category}><span className="donut-category-icon" style={{color:s.color,background:`${s.color}18`}}><Icon size={14}/></span><span className="donut-category-name">{s.category}</span><span className="donut-category-share">{sum?Math.round(s.total/sum*100):0}%</span><b>{money(s.total)}</b></div>;})}</div></div>;
}
function CashFlowChart({rows}:{rows:{label:string;income:number;expense:number}[]}){
  const width=720,height=250,padX=34,padTop=22,padBottom=34;
  const max=Math.max(1,...rows.flatMap(r=>[r.income,r.expense]));
  const plotH=height-padTop-padBottom,plotW=width-padX*2;
  const point=(value:number,index:number)=>({x:padX+(rows.length<=1?plotW/2:index*plotW/(rows.length-1)),y:padTop+plotH-(value/max)*plotH});
  const path=(key:"income"|"expense")=>rows.map((r,i)=>{const p=point(r[key],i);return `${i?"L":"M"} ${p.x} ${p.y}`;}).join(" ");
  return rows.every(r=>r.income===0&&r.expense===0)?<Empty title="Not enough transaction history" body="Add or import dated transactions to see your six-month cash-flow trend."/>:<div className="cashflow-chart"><div className="chart-legend"><span><i className="legend-dot income-dot"/>Income</span><span><i className="legend-dot expense-dot"/>Expenses</span></div><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Six month income and expense trend"><defs><linearGradient id="income-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#00d6a0" stopOpacity=".22"/><stop offset="100%" stopColor="#00d6a0" stopOpacity="0"/></linearGradient><linearGradient id="expense-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#f5a65b" stopOpacity=".16"/><stop offset="100%" stopColor="#f5a65b" stopOpacity="0"/></linearGradient></defs>{[0,.33,.66,1].map((f,i)=>{const y=padTop+plotH*f;return <line key={i} x1={padX} x2={width-padX} y1={y} y2={y} stroke="#1c3930" strokeDasharray="3 5"/>;})}<path d={`${path("income")} L ${padX+plotW} ${padTop+plotH} L ${padX} ${padTop+plotH} Z`} fill="url(#income-fill)"/><path d={`${path("expense")} L ${padX+plotW} ${padTop+plotH} L ${padX} ${padTop+plotH} Z`} fill="url(#expense-fill)"/><path d={path("income")} fill="none" stroke="#00d6a0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/><path d={path("expense")} fill="none" stroke="#f5a65b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>{rows.map((r,i)=>{const a=point(r.income,i),b=point(r.expense,i);return <g key={r.label}><circle cx={a.x} cy={a.y} r="4" fill="#071511" stroke="#00d6a0" strokeWidth="2"/><circle cx={b.x} cy={b.y} r="4" fill="#071511" stroke="#f5a65b" strokeWidth="2"/><text x={a.x} y={height-10} textAnchor="middle" className="chart-axis-label">{r.label}</text><title>{r.label}: income {money(r.income)}, expenses {money(r.expense)}</title></g>;})}</svg><div className="chart-summary"><span>Income <b>{money(rows.reduce((s,r)=>s+r.income,0))}</b></span><span>Expenses <b>{money(rows.reduce((s,r)=>s+r.expense,0))}</b></span></div></div>;
}
function Empty({title,body,action,onAction}:{title:string;body:string;action?:string;onAction?:()=>void}){
  return <div className="empty-state"><div className="empty-symbol"><Wallet size={20}/></div><strong>{title}</strong><p>{body}</p>{action&&<button className="text-btn" onClick={onAction}>{action} →</button>}</div>;
}
function TransactionTable({rows,onDelete}:{rows:Txn[];onDelete:(id:string)=>void}){
  if(!rows.length)return <Empty title="Nothing to show yet" body="Your transactions will appear here once you add or import them."/>;
  return <div className="table-wrap"><table><thead><tr><th>TRANSACTION</th><th>CATEGORY</th><th>DATE</th><th>AMOUNT</th><th></th></tr></thead><tbody>{rows.map(t=><tr key={t.id}><td><div className="txn-name"><span className={`txn-icon ${t.type}`}>{t.type==="income"?<ArrowDownLeft size={16}/>:<ArrowUpRight size={16}/>}</span><div><b>{t.description||t.category}</b><small>{t.type==="income"?"Money received":"Money spent"}</small></div></div></td><td><span className="category-chip">{t.category}</span></td><td>{new Date(t.transaction_date+"T00:00:00").toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"})}</td><td className={t.type==="income"?"amount-in":"amount-out"}>{t.type==="income"?"+":"−"}{money(Number(t.amount))}</td><td><button className="icon-btn delete-btn" title="Delete transaction" onClick={()=>onDelete(t.id)}><Trash2 size={15}/></button></td></tr>)}</tbody></table></div>;
}
function AuthScreen({supabase}: {supabase:ReturnType<typeof createClient>}){
  const [mode,setMode]=useState<"login"|"signup">("signup");
  const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [name,setName]=useState("");
  const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
  async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setMessage("");
    if(mode==="signup"){
      const {data,error}=await supabase.auth.signUp({email,password,options:{data:{display_name:name},emailRedirectTo:`${window.location.origin}/auth/callback`}});
      if(error)setMessage(error.message);else if(data.session)setMessage("Account created. Welcome to FinWise!");else setMessage("Account created. Check your email to confirm your address, then sign in.");
    }else{const {error}=await supabase.auth.signInWithPassword({email,password});if(error)setMessage(error.message);}
    setBusy(false);
  }
  return <div className="auth-screen"><div className="auth-visual"><div className="brand auth-brand"><div className="brand-mark">F</div><div><strong>finwise</strong><small>PERSONAL FINANCE</small></div></div><div className="auth-copy"><div className="eyebrow">YOUR FINANCIAL CLARITY STARTS HERE</div><h1>Make your money<br/><em>work with purpose.</em></h1><p>Understand your spending. Build better habits. Move closer to the life you want.</p><div className="auth-proof"><div className="proof-icon"><TrendingUp/></div><div><b>Clarity over complexity</b><span>Your finances, made easier to understand.</span></div></div></div><div className="auth-visual-foot">Your money. Your insights. Your control.</div></div><div className="auth-form-side"><div className="auth-form-wrap"><div className="eyebrow">WELCOME TO FINWISE</div><h2>{mode==="signup"?"Create your account":"Welcome back"}</h2><p>{mode==="signup"?"Start building a healthier relationship with your money.":"Sign in to continue to your financial workspace."}</p><form onSubmit={submit}>{mode==="signup"&&<label>Full name<input value={name} onChange={e=>setName(e.target.value)} required placeholder="Your name"/></label>}<label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@example.com"/></label><label>Password<input type="password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} required placeholder="At least 8 characters"/></label><button className="primary-btn full-btn" disabled={busy}>{busy?"Please wait…":mode==="signup"?"Create account":"Sign in"} <span>→</span></button></form>{message&&<div className="auth-message">{message}</div>}<div className="auth-switch">{mode==="signup"?"Already have an account?":"New to FinWise?"} <button onClick={()=>{setMode(mode==="signup"?"login":"signup");setMessage("");}}>{mode==="signup"?"Sign in":"Create account"}</button></div><div className="auth-security"><Check size={15}/> Your financial data is private to your account.</div></div></div></div>;
}
