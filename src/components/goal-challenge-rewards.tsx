"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Goal, Challenge, UserChallenge, money } from "@/lib/types";
import { Award, CalendarCheck, CheckCircle2, Flame, Gift, Goal as GoalIcon, LockKeyhole, Sparkles, Star, Target, Trophy } from "lucide-react";

type Contribution = { id:string; goal_id:string; amount:number; contribution_date:string; note:string };
type Reward = { id:string; title:string; description:string; points_cost:number; reward_type:string; badge:string };
type Ledger = { id:string; points:number; description:string; created_at:string; event_type:string };
const dateLabel=(value:string)=>new Date(value+"T00:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});

export function GoalJourney({userId,goals,onContribute}:{userId:string;goals:Goal[];onContribute:(goal:Goal)=>void}) {
  const supabase=useMemo(()=>createClient(),[]);
  const [history,setHistory]=useState<Contribution[]>([]);
  useEffect(()=>{supabase.from("goal_contributions").select("id,goal_id,amount,contribution_date,note").eq("user_id",userId).order("contribution_date",{ascending:false}).then(({data})=>setHistory((data||[]) as Contribution[]));},[supabase,userId,goals]);
  return <>
    <div className="goal-journey-grid">{goals.map(goal=>{
      const current=Number(goal.current_amount),target=Number(goal.target_amount),pct=Math.min(100,Math.round(current/target*100));
      const remaining=Math.max(0,target-current),days=Math.max(1,Math.ceil((new Date(goal.target_date).getTime()-Date.now())/86400000));
      const monthly=remaining/(days/30.4375),items=history.filter(x=>x.goal_id===goal.id);
      const next=[10,25,50,100].find(x=>x>pct)||100;
      const health=monthly<=Number(goal.target_amount)*.25?"On track":"Needs attention";
      return <article className="panel journey-card" key={goal.id}>
        <div className="journey-top"><span className="journey-icon"><GoalIcon size={20}/></span><span className={`status ${goal.status==="completed"?"green":health==="On track"?"blue":"amber"}`}>{goal.status==="completed"?"Completed":health}</span></div>
        <div className="journey-title"><div><h2>{goal.name}</h2><p>Target date · {dateLabel(goal.target_date)}</p></div><strong>{pct}%</strong></div>
        <div className="journey-amount"><strong>{money(current)}</strong><span>of {money(target)}</span></div>
        <div className="journey-progress"><div className="journey-progress-fill" style={{width:`${pct}%`}}/></div>
        <div className="milestone-row">{[10,25,50,100].map(m=><div className={`milestone ${pct>=m?"reached":""}`} key={m}><span>{pct>=m?<CheckCircle2 size={14}/>:<span className="milestone-dot"/>}</span><small>{m}%</small></div>)}</div>
        <div className="journey-insight"><Sparkles size={16}/><span>{remaining>0?`Add about ${money(monthly)} per month to reach your goal on time.`:"You reached your savings target. Celebrate this milestone!"}</span></div>
        <div className="journey-meta"><span>Next milestone: <b>{pct>=100?"Complete":`${next}% · ${money(Math.max(0,target*next/100-current))} to go`}</b></span><span>{days} days left</span></div>
        <button className="primary-btn full-btn" onClick={()=>onContribute(goal)}>＋ Add contribution</button>
        <div className="contribution-history"><h3>Contribution history</h3>{items.length?items.slice(0,3).map(item=><div className="history-row" key={item.id}><span>{dateLabel(item.contribution_date)}</span><b>+{money(Number(item.amount))}</b></div>):<p>No contributions recorded yet.</p>}</div>
      </article>;
    })}{!goals.length&&<div className="panel"><div className="empty-state"><div className="empty-symbol"><Target/></div><strong>Your first goal starts here</strong><p>Create a goal and FinWise will build a path to your milestone.</p></div></div>}</div>
  </>;
}

export function ChallengeHub({userId,challenges,joined,onRefresh,notify}:{userId:string;challenges:Challenge[];joined:UserChallenge[];onRefresh:()=>void;notify:(message:string)=>void}) {
  const supabase=useMemo(()=>createClient(),[]);
  const [busy,setBusy]=useState<string|null>(null);
  const active=joined.filter(x=>x.status==="active");
  async function join(challenge:Challenge){setBusy(challenge.id);const {error}=await supabase.from("user_challenges").insert({user_id:userId,challenge_id:challenge.id,start_date:new Date().toISOString().slice(0,10),progress:0,status:"active"});setBusy(null);if(error)notify(error.message);else{notify("Challenge joined. Your journey starts today!");onRefresh();}}
  async function checkIn(item:UserChallenge){const progress=Math.min(100,Number(item.progress)+25);const {error}=await supabase.from("user_challenges").update({progress,status:progress>=100?"completed":"active"}).eq("id",item.id).eq("user_id",userId);if(error)notify(error.message);else{notify(progress>=100?"Challenge completed! Reward points have been added to your wallet.":"Check-in saved. Keep your momentum going!");onRefresh();}}
  return <>
    <section className="challenge-summary-grid"><div className="panel challenge-summary"><Flame/><span>Active challenges</span><strong>{active.length}</strong><small>Keep showing up</small></div><div className="panel challenge-summary"><Trophy/><span>Completed</span><strong>{joined.filter(x=>x.status==="completed").length}</strong><small>Wins worth celebrating</small></div><div className="panel challenge-summary"><Star/><span>Challenge momentum</span><strong>{joined.reduce((s,x)=>s+Number(x.progress),0)}%</strong><small>Combined progress</small></div></section>
    <div className="challenge-grid">{challenges.map(challenge=>{const mine=joined.find(x=>x.challenge_id===challenge.id&&x.status!=="left");return <article className="panel challenge-card challenge-expanded" key={challenge.id}><div className="challenge-card-top"><span className="challenge-emoji">{challenge.reward_badge||"✦"}</span><span className="status purple">{challenge.duration_days} days</span></div><h2>{challenge.title}</h2><p>{challenge.description}</p>{mine?<><div className="challenge-progress-head"><b>{mine.status==="completed"?"Challenge completed":"Your progress"}</b><strong>{mine.progress}%</strong></div><div className="progress-track thick"><div className="progress-fill" style={{width:`${mine.progress}%`}}/></div><div className="challenge-checkin"><span><CalendarCheck size={15}/> {mine.status==="completed"?"Completed · points awarded":"Manual check-in · +25%"}</span>{mine.status!=="completed"&&<button className="secondary-btn" onClick={()=>checkIn(mine)}>Check in</button>}</div></>:<button className="primary-btn full-btn" disabled={busy===challenge.id} onClick={()=>join(challenge)}>{busy===challenge.id?"Joining…":"Join challenge →"}</button>}</article>;})}</div>
    <div className="panel streak-panel"><div><div className="eyebrow">YOUR CONSISTENCY</div><h2>Weekly habit rhythm</h2><p>Use challenge check-ins to build consistency. Progress is self-reported and not independently verified.</p></div><div className="streak-days">{["M","T","W","T","F","S","S"].map((d,i)=><span key={i} className="streak-day">{d}</span>)}</div></div>
  </>;
}

export function RewardsWallet({userId,notify}:{userId:string;notify:(message:string)=>void}) {
  const supabase=useMemo(()=>createClient(),[]);
  const [ledger,setLedger]=useState<Ledger[]>([]);const [catalog,setCatalog]=useState<Reward[]>([]);const [busy,setBusy]=useState<string|null>(null);
  const load=useCallback(async()=>{const [l,c]=await Promise.all([supabase.from("reward_ledger").select("id,points,description,created_at,event_type").eq("user_id",userId).order("created_at",{ascending:false}),supabase.from("reward_catalog").select("id,title,description,points_cost,reward_type,badge").eq("active",true).order("sort_order")]);setLedger((l.data||[]) as Ledger[]);setCatalog((c.data||[]) as Reward[]);},[supabase,userId]);
  useEffect(()=>{load();},[load]);
  const balance=ledger.reduce((sum,item)=>sum+Number(item.points),0);const earned=ledger.filter(x=>x.points>0).reduce((s,x)=>s+x.points,0);
  const tier=balance>=1000?"Platinum":balance>=500?"Gold":balance>=200?"Silver":"Starter";const next=balance>=1000?1000:balance>=500?1000:balance>=200?500:200;
  async function redeem(reward:Reward){setBusy(reward.id);const {error}=await supabase.rpc("redeem_finwise_reward",{p_reward_id:reward.id});setBusy(null);if(error)notify(error.message);else{notify(`${reward.title} redeemed successfully.`);load();}}
  return <>
    <section className="wallet-hero"><div className="wallet-hero-copy"><span><Sparkles size={16}/> FINWISE REWARDS</span><h2>{balance.toLocaleString("en-IN")} <small>points</small></h2><p>Your points balance · {earned.toLocaleString("en-IN")} lifetime points earned</p><div className="tier-progress"><div><b>{tier} member</b><span>{Math.max(0,next-balance)} points to next tier</span></div><div className="progress-track"><div className="progress-fill" style={{width:`${Math.min(100,balance/next*100)}%`}}/></div></div></div><div className="wallet-emblem"><Trophy size={54}/><span>{tier.toUpperCase()}</span></div></section>
    <div className="rewards-section-head"><div><div className="eyebrow">UNLOCK SOMETHING SPECIAL</div><h2>Rewards catalogue</h2></div><span className="status purple"><Gift size={13}/> {catalog.length} rewards</span></div>
    <div className="reward-grid">{catalog.map(reward=><article className="panel reward-card" key={reward.id}><div className="reward-badge">{reward.badge}</div><h3>{reward.title}</h3><p>{reward.description}</p><div className="reward-cost"><span><Star size={15}/> {reward.points_cost} points</span><button className="primary-btn" disabled={busy===reward.id||balance<reward.points_cost} onClick={()=>redeem(reward)}>{busy===reward.id?"Redeeming…":balance<reward.points_cost?"Locked":"Redeem"}</button></div>{balance<reward.points_cost&&<small className="locked-note"><LockKeyhole size={12}/> Earn {reward.points_cost-balance} more points</small>}</article>)}</div>
    <section className="panel rewards-history"><div className="panel-head"><div><h2>Points activity</h2><p>Your recent earnings and redemptions</p></div><span className="status green"><Award size={13}/> {ledger.length} activities</span></div>{ledger.length?ledger.slice(0,8).map(item=><div className="history-row" key={item.id}><div><b>{item.description}</b><small>{new Date(item.created_at).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"})}</small></div><strong className={item.points>0?"amount-in":"amount-out"}>{item.points>0?"+":""}{item.points} pts</strong></div>):<div className="empty-state"><div className="empty-symbol"><Gift/></div><strong>Your rewards journey starts here</strong><p>Contribute to a savings goal or complete a challenge to earn your first points.</p></div>}</section>
  </>;
}
